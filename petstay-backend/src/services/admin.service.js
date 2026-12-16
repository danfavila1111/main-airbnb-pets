const prisma = require('../config/db')
const { getPlatformWallet } = require('./wallet.service')
const { SHOW_PRIVATE_PROFILE } = require('../config/privateFields')
const { revokeAllSessions } = require('./session.service')
const { documentsInclude } = require('./caregiverRequirements.service')
const { cancelCaregiverBookings } = require('./booking.service')
const { countByCaregiver } = require('./report.service')
const { recordDecision } = require('./caregiverHistory.service')

// Estado de revisión de un perfil de cuidador (no se guarda: se deriva de submittedAt/isApproved/rejectedAt;
// ver services/caregiverRequirements.service.js)
const caregiverWhere = {
  draft: { isApproved: false, rejectedAt: null, submittedAt: null, suspendedAt: null },
  pending: { isApproved: false, rejectedAt: null, submittedAt: { not: null }, suspendedAt: null },
  approved: { isApproved: true },
  rejected: { isApproved: false, rejectedAt: { not: null }, suspendedAt: null },
  suspended: { suspendedAt: { not: null } }
}

// Las reservas canceladas al suspender: el dueño ve este motivo
const SUSPENSION_CANCEL_REASON = 'Cancelada por PetStay: el cuidador ya no está disponible en la plataforma'

const notFound = (message) => {
  const error = new Error(message)
  error.status = 404
  return error
}

const getStats = async () => {
  const [usersByRole, inactiveUsers, drafts, pending, approved, rejected, suspended, openReports, bookingsByStatus, paid, refunded, fees, escalatedClaims] = await Promise.all([
    prisma.user.groupBy({ by: ['role'], _count: true }),
    prisma.user.count({ where: { isActive: false } }),
    prisma.caregiverProfile.count({ where: caregiverWhere.draft }),
    prisma.caregiverProfile.count({ where: caregiverWhere.pending }),
    prisma.caregiverProfile.count({ where: caregiverWhere.approved }),
    prisma.caregiverProfile.count({ where: caregiverWhere.rejected }),
    prisma.caregiverProfile.count({ where: caregiverWhere.suspended }),
    prisma.report.count({ where: { status: 'OPEN' } }),
    prisma.booking.groupBy({ by: ['status'], _count: true }),
    prisma.payment.aggregate({ where: { status: 'APPROVED' }, _sum: { amount: true, refundedAmount: true }, _count: true }),
    // Reembolsos completos (anulados) y parciales (reclamos)
    prisma.payment.aggregate({ where: { refundedAmount: { gt: 0 } }, _sum: { refundedAmount: true }, _count: true }),
    // Comisión de la plataforma: reservas con pago aprobado (las reembolsadas no cuentan)
    prisma.booking.aggregate({ where: { payment: { status: 'APPROVED' } }, _sum: { platformFee: true } }),
    prisma.claim.count({ where: { status: 'ESCALATED' } }),
  ])

  const byRole = Object.fromEntries(usersByRole.map(r => [r.role, r._count]))
  const byStatus = Object.fromEntries(bookingsByStatus.map(b => [b.status, b._count]))

  return {
    users: { owners: byRole.OWNER || 0, caregivers: byRole.CAREGIVER || 0, admins: byRole.ADMIN || 0, inactive: inactiveUsers },
    caregivers: { drafts, pending, approved, rejected, suspended },
    reports: { open: openReports },
    claims: { escalated: escalatedClaims },
    bookings: {
      PENDING: byStatus.PENDING || 0,
      CONFIRMED: byStatus.CONFIRMED || 0,
      ACTIVE: byStatus.ACTIVE || 0,
      COMPLETED: byStatus.COMPLETED || 0,
      CANCELLED: byStatus.CANCELLED || 0
    },
    payments: {
      approvedCount: paid._count,
      approvedAmount: (paid._sum.amount || 0) - (paid._sum.refundedAmount || 0),
      refundedCount: refunded._count,
      refundedAmount: refunded._sum.refundedAmount || 0,
      platformFees: fees._sum.platformFee || 0
    },
    wallet: await getPlatformWallet()
  }
}

// Con cuántos reportes tiene cada uno: reports: { total, open }
const listCaregivers = async (status) => {
  const profiles = await findCaregivers(status)
  const counts = await countByCaregiver(profiles.map(p => p.userId))
  return profiles.map(p => ({ ...p, reports: counts[p.userId] || { total: 0, open: 0 } }))
}

const findCaregivers = (status) => prisma.caregiverProfile.findMany({
  where: caregiverWhere[status],
  // El administrador sí ve los datos privados y los documentos (sin sus bytes)
  omit: SHOW_PRIVATE_PROFILE,
  include: {
    user: { select: { id: true, fullName: true, avatarUrl: true, email: true, phone: true, isActive: true, createdAt: true } },
    photos: { select: { id: true, caption: true }, orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] },
    ...documentsInclude
  },
  // En revisión: los que llevan más tiempo esperando primero
  orderBy: status === 'pending' ? { submittedAt: 'asc' } : status === 'suspended' ? { suspendedAt: 'desc' } : { createdAt: 'desc' }
})

const findProfile = async (id) => {
  const profile = await prisma.caregiverProfile.findUnique({ where: { id } })
  if (!profile) throw notFound('Perfil de cuidador no encontrado')
  return profile
}

// actorId: el admin que decide (queda en el historial, caregiverHistory.service.js)
const approveCaregiver = async (id, actorId) => {
  const profile = await findProfile(id)
  if (profile.isApproved) throw new Error('Este cuidador ya está aprobado')
  if (!profile.submittedAt) throw new Error('Este perfil aún no se ha enviado a revisión')
  return prisma.$transaction(async (tx) => {
    await recordDecision(tx, { profileId: id, action: 'APPROVED', actorId })
    return tx.caregiverProfile.update({
      where: { id },
      // Desde aquí corre el plazo para borrar sus documentos (documentRetention.service.js)
      data: { isApproved: true, approvedAt: new Date(), rejectedAt: null, rejectionReason: null, rejectionIssues: [] }
    })
  })
}

// Solo se rechazan perfiles en revisión (retirar a uno aprobado afectaría sus reservas)
const rejectCaregiver = async (id, { reason, issues = [] }, actorId) => {
  const profile = await findProfile(id)
  if (profile.isApproved) throw new Error('No se puede rechazar un cuidador ya aprobado')
  if (profile.rejectedAt) throw new Error('Este perfil ya fue rechazado')
  if (!profile.submittedAt) throw new Error('Este perfil aún no se ha enviado a revisión')
  return prisma.$transaction(async (tx) => {
    await recordDecision(tx, { profileId: id, action: 'REJECTED', reason, issues, actorId })
    return tx.caregiverProfile.update({
      where: { id },
      data: { rejectedAt: new Date(), rejectionReason: reason, rejectionIssues: issues }
    })
  })
}

// Qué pasaría al suspender: reservas que se cancelan (y cuántas pagadas se reembolsan) y en curso que siguen
const suspensionImpact = async (id) => {
  const profile = await findProfile(id)
  const [pending, confirmed, paid, active] = await Promise.all([
    prisma.booking.count({ where: { caregiverId: profile.userId, status: 'PENDING' } }),
    prisma.booking.count({ where: { caregiverId: profile.userId, status: 'CONFIRMED' } }),
    prisma.booking.count({ where: { caregiverId: profile.userId, status: 'CONFIRMED', payment: { status: 'APPROVED' } } }),
    prisma.booking.count({ where: { caregiverId: profile.userId, status: 'ACTIVE' } })
  ])
  return { pending, confirmed, paid, active }
}

// Retira a un cuidador aprobado: deja de aparecer y no recibe reservas. Sus reservas pendientes y
// confirmadas se cancelan (las pagadas se reembolsan); las que están en curso siguen hasta la entrega.
const suspendCaregiver = (id, reason, actorId) => prisma.$transaction(async (tx) => {
  const profile = await tx.caregiverProfile.findUnique({ where: { id } })
  if (!profile) throw notFound('Perfil de cuidador no encontrado')
  if (profile.suspendedAt) throw new Error('Este cuidador ya está suspendido')
  if (!profile.isApproved) throw new Error('Solo se puede suspender a un cuidador aprobado')

  await recordDecision(tx, { profileId: id, action: 'SUSPENDED', reason, actorId })
  const updated = await tx.caregiverProfile.update({
    where: { id },
    data: { isApproved: false, suspendedAt: new Date(), suspensionReason: reason }
  })
  const cancelled = await cancelCaregiverBookings(tx, profile.userId, SUSPENSION_CANCEL_REASON)
  return { profile: updated, cancelled }
})

// Vuelve a publicarlo tal como estaba (no pasa por revisión otra vez)
const reactivateCaregiver = async (id, actorId) => {
  const profile = await findProfile(id)
  if (!profile.suspendedAt) throw new Error('Este cuidador no está suspendido')
  return prisma.$transaction(async (tx) => {
    await recordDecision(tx, { profileId: id, action: 'REACTIVATED', actorId })
    return tx.caregiverProfile.update({
      where: { id },
      data: { isApproved: true, suspendedAt: null, suspensionReason: null }
    })
  })
}

const listUsers = async ({ search, role }) => {
  const users = await findUsers({ search, role })
  const { countActiveByUser } = require('./strike.service')
  const strikes = await countActiveByUser(users.map(u => u.id))
  return users.map(u => ({ ...u, activeStrikes: strikes[u.id] || 0 }))
}

const findUsers = ({ search, role }) => {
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
      caregiverProfile: { select: { id: true, isApproved: true, rejectedAt: true, submittedAt: true, suspendedAt: true } },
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

module.exports = { getStats, listCaregivers, approveCaregiver, rejectCaregiver, suspensionImpact, suspendCaregiver, reactivateCaregiver, listUsers, setUserActive }
