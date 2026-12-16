const prisma = require('../config/db')

// Reportes: un participante de una reserva avisa al equipo de PetStay de un problema con el otro
// (el dueño reporta al cuidador; el cuidador, al dueño).
// - Se puede reportar cualquier reserva que no esté pendiente (confirmada, en curso, finalizada o
//   cancelada: p. ej. un cuidador que aceptó y canceló a última hora) hasta REPORT_WINDOW_DAYS días
//   después de su fecha de fin. Uno por reserva.
// - El reportado no ve los reportes (para evitar represalias); el administrador los resuelve o
//   descarta con una respuesta que quien reportó recibe por correo, y puede suspender al cuidador
//   o desactivar la cuenta del dueño.
const REPORT_WINDOW_DAYS = 30
const DAY_MS = 24 * 60 * 60 * 1000

const withStatus = (message, status) => Object.assign(new Error(message), { status })

// ¿Se puede reportar esta reserva? Mismo criterio en el frontend (MyBookings: canReportBooking)
const reportableReason = (booking, now = Date.now()) => {
  if (booking.status === 'PENDING') return 'Solo puedes reportar reservas que el cuidador aceptó'
  if (now > new Date(booking.endDate).getTime() + REPORT_WINDOW_DAYS * DAY_MS) {
    return `Solo puedes reportar hasta ${REPORT_WINDOW_DAYS} días después de terminar la reserva`
  }
  return null
}

// role: OWNER (reporta al cuidador) o CAREGIVER (reporta al dueño)
const createReport = async (userId, role, { bookingId, reason, description }) => {
  const booking = await prisma.booking.findUnique({ where: { id: bookingId } })
  const mine = booking && (role === 'OWNER' ? booking.ownerId : booking.caregiverId) === userId
  if (!mine) throw withStatus('Reserva no encontrada', 404)
  const notAllowed = reportableReason(booking)
  if (notAllowed) throw withStatus(notAllowed, 400)

  const existing = await prisma.report.findUnique({ where: { bookingId_reporterId: { bookingId, reporterId: userId } } })
  if (existing) throw withStatus('Ya reportaste esta reserva. El equipo de PetStay lo está revisando.', 400)

  return prisma.report.create({
    data: { bookingId, reporterId: userId, reportedId: role === 'OWNER' ? booking.caregiverId : booking.ownerId, reason, description },
    select: { id: true, status: true, reason: true, createdAt: true }
  })
}

// Para el panel: quién reporta, a quién (con su rol y, si es cuidador, el estado de su perfil) y la reserva
const reportInclude = {
  reporter: { select: { id: true, fullName: true, email: true, avatarUrl: true, role: true } },
  reported: {
    select: {
      id: true, fullName: true, email: true, avatarUrl: true, isActive: true, role: true,
      caregiverProfile: { select: { id: true, isApproved: true, rejectedAt: true, submittedAt: true, suspendedAt: true } }
    }
  },
  booking: { select: { id: true, status: true, startDate: true, endDate: true, pet: { select: { name: true, species: true } } } },
  strike: { select: { id: true, note: true, revokedAt: true } }
}

// status: open (los abiertos, del más antiguo al más nuevo) | closed (resueltos y descartados)
// reportedId (opcional): solo los reportes sobre ese usuario
const listReports = async ({ status, reportedId }) => {
  const reports = await findReports({ status, reportedId })
  const { countActiveByUser } = require('./strike.service')
  const strikes = await countActiveByUser([...new Set(reports.map(r => r.reportedId))])
  return reports.map(r => ({ ...r, reported: { ...r.reported, activeStrikes: strikes[r.reportedId] || 0 } }))
}

const findReports = ({ status, reportedId }) => prisma.report.findMany({
  where: {
    ...(status === 'closed' ? { status: { in: ['RESOLVED', 'DISMISSED'] } } : status === 'open' ? { status: 'OPEN' } : {}),
    ...(reportedId && { reportedId: String(reportedId) })
  },
  include: reportInclude,
  orderBy: status === 'open' ? { createdAt: 'asc' } : { createdAt: 'desc' },
  take: 200
})

// strike: el admin confirma una falta de conducta del reportado (strike.service.js). Los efectos (bloqueo al
// llegar al límite y avisos) los aplica el controlador después de responder.
const resolveReport = async (id, { outcome, resolution, strike, strikeNote }, adminId) => {
  const report = await prisma.report.findUnique({ where: { id } })
  if (!report) throw withStatus('Reporte no encontrado', 404)
  if (report.status !== 'OPEN') throw withStatus('Este reporte ya fue cerrado', 400)
  const { createStrike } = require('./strike.service')
  return prisma.$transaction(async (tx) => {
    const closed = await tx.report.updateMany({ where: { id, status: 'OPEN' }, data: { status: outcome, resolution, resolvedAt: new Date() } })
    if (!closed.count) throw withStatus('Este reporte ya fue cerrado', 400)
    if (strike && outcome === 'RESOLVED') await createStrike(tx, { userId: report.reportedId, reportId: id, note: strikeNote, adminId })
    return tx.report.findUnique({ where: { id }, include: reportInclude })
  })
}

// Cuántos reportes ha recibido cada usuario: { [userId]: { total, open } }
const countByCaregiver = async (userIds) => {
  if (!userIds.length) return {}
  const rows = await prisma.report.groupBy({ by: ['reportedId', 'status'], where: { reportedId: { in: userIds } }, _count: true })
  const counts = {}
  for (const r of rows) {
    const c = counts[r.reportedId] ||= { total: 0, open: 0 }
    c.total += r._count
    if (r.status === 'OPEN') c.open += r._count
  }
  return counts
}

module.exports = { REPORT_WINDOW_DAYS, reportableReason, createReport, listReports, resolveReport, countByCaregiver }
