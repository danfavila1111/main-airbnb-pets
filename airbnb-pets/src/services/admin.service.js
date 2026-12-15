const prisma = require('../config/db')
const { SHOW_PRIVATE_PROFILE } = require('../config/privateFields')
const { revokeAllSessions } = require('./session.service')
const { documentsInclude } = require('./caregiverRequirements.service')

// Estado de revisión de un perfil de cuidador (no se guarda: se deriva de submittedAt/isApproved/rejectedAt;
// ver services/caregiverRequirements.service.js)
const caregiverWhere = {
  draft: { isApproved: false, rejectedAt: null, submittedAt: null },
  pending: { isApproved: false, rejectedAt: null, submittedAt: { not: null } },
  approved: { isApproved: true },
  rejected: { isApproved: false, rejectedAt: { not: null } }
}

const notFound = (message) => {
  const error = new Error(message)
  error.status = 404
  return error
}

const getStats = async () => {
  const [usersByRole, inactiveUsers, drafts, pending, approved, rejected, bookingsByStatus, paid, refunded, fees] = await Promise.all([
    prisma.user.groupBy({ by: ['role'], _count: true }),
    prisma.user.count({ where: { isActive: false } }),
    prisma.caregiverProfile.count({ where: caregiverWhere.draft }),
    prisma.caregiverProfile.count({ where: caregiverWhere.pending }),
    prisma.caregiverProfile.count({ where: caregiverWhere.approved }),
    prisma.caregiverProfile.count({ where: caregiverWhere.rejected }),
    prisma.booking.groupBy({ by: ['status'], _count: true }),
    prisma.payment.aggregate({ where: { status: 'APPROVED' }, _sum: { amount: true }, _count: true }),
    prisma.payment.aggregate({ where: { status: 'VOIDED' }, _sum: { amount: true }, _count: true }),
    // Comisión de la plataforma: reservas con pago aprobado (las reembolsadas no cuentan)
    prisma.booking.aggregate({ where: { payment: { status: 'APPROVED' } }, _sum: { platformFee: true } })
  ])

  const byRole = Object.fromEntries(usersByRole.map(r => [r.role, r._count]))
  const byStatus = Object.fromEntries(bookingsByStatus.map(b => [b.status, b._count]))

  return {
    users: { owners: byRole.OWNER || 0, caregivers: byRole.CAREGIVER || 0, admins: byRole.ADMIN || 0, inactive: inactiveUsers },
    caregivers: { drafts, pending, approved, rejected },
    bookings: {
      PENDING: byStatus.PENDING || 0,
      CONFIRMED: byStatus.CONFIRMED || 0,
      ACTIVE: byStatus.ACTIVE || 0,
      COMPLETED: byStatus.COMPLETED || 0,
      CANCELLED: byStatus.CANCELLED || 0
    },
    payments: {
      approvedCount: paid._count,
      approvedAmount: paid._sum.amount || 0,
      refundedCount: refunded._count,
      refundedAmount: refunded._sum.amount || 0,
      platformFees: fees._sum.platformFee || 0
    }
  }
}

const listCaregivers = (status) => prisma.caregiverProfile.findMany({
  where: caregiverWhere[status],
  // El administrador sí ve los datos privados y los documentos (sin sus bytes)
  omit: SHOW_PRIVATE_PROFILE,
  include: {
    user: { select: { id: true, fullName: true, avatarUrl: true, email: true, phone: true, isActive: true, createdAt: true } },
    photos: { select: { id: true, caption: true }, orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] },
    ...documentsInclude
  },
  // En revisión: los que llevan más tiempo esperando primero
  orderBy: status === 'pending' ? { submittedAt: 'asc' } : { createdAt: 'desc' }
})

const findProfile = async (id) => {
  const profile = await prisma.caregiverProfile.findUnique({ where: { id } })
  if (!profile) throw notFound('Perfil de cuidador no encontrado')
  return profile
}

const approveCaregiver = async (id) => {
  const profile = await findProfile(id)
  if (profile.isApproved) throw new Error('Este cuidador ya está aprobado')
  if (!profile.submittedAt) throw new Error('Este perfil aún no se ha enviado a revisión')
  return prisma.caregiverProfile.update({
    where: { id },
    data: { isApproved: true, rejectedAt: null, rejectionReason: null }
  })
}

// Solo se rechazan perfiles en revisión (retirar a uno aprobado afectaría sus reservas)
const rejectCaregiver = async (id, reason) => {
  const profile = await findProfile(id)
  if (profile.isApproved) throw new Error('No se puede rechazar un cuidador ya aprobado')
  if (profile.rejectedAt) throw new Error('Este perfil ya fue rechazado')
  if (!profile.submittedAt) throw new Error('Este perfil aún no se ha enviado a revisión')
  return prisma.caregiverProfile.update({
    where: { id },
    data: { rejectedAt: new Date(), rejectionReason: reason }
  })
}

const listUsers = ({ search, role }) => {
  const q = typeof search === 'string' ? search.trim() : ''
  return prisma.user.findMany({
    where: {
      ...(['OWNER', 'CAREGIVER', 'ADMIN'].includes(role) && { role }),
      ...(q && {
        OR: [
          { fullName: { contains: q, mode: 'insensitive' } },
          { email: { contains: q, mode: 'insensitive' } }
        ]
      })
    },
    select: {
      id: true, fullName: true, avatarUrl: true, email: true, phone: true, role: true, isActive: true, createdAt: true,
      caregiverProfile: { select: { id: true, isApproved: true, rejectedAt: true, submittedAt: true } },
      _count: { select: { pets: { where: { isActive: true } }, bookingsAsOwner: true, bookingsAsCaregiver: true } }
    },
    orderBy: { createdAt: 'desc' },
    take: 200
  })
}

// Desactivar: la cuenta no puede iniciar sesión y se cierran sus sesiones abiertas.
// Sus reservas no se modifican.
const setUserActive = async (adminId, userId, isActive) => {
  if (adminId === userId) throw new Error('No puedes desactivar tu propia cuenta')
  const user = await prisma.user.findUnique({ where: { id: userId } })
  if (!user) throw notFound('Usuario no encontrado')
  if (user.role === 'ADMIN') throw new Error('No se puede modificar a otro administrador')

  const updated = await prisma.user.update({ where: { id: userId }, data: { isActive } })
  if (!isActive) await revokeAllSessions(userId)
  return updated
}

module.exports = { getStats, listCaregivers, approveCaregiver, rejectCaregiver, listUsers, setUserActive }
