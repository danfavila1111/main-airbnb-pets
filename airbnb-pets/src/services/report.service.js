const prisma = require('../config/db')

// Reportes: un dueño avisa al equipo de AirbnPets de un problema con el cuidador de una de sus reservas.
// - Se puede reportar cualquier reserva que no esté pendiente (confirmada, en curso, finalizada o
//   cancelada: p. ej. un cuidador que aceptó y canceló a última hora) hasta REPORT_WINDOW_DAYS días
//   después de su fecha de fin. Uno por reserva.
// - El cuidador no ve los reportes (para evitar represalias); el administrador los resuelve o
//   descarta con una respuesta que el dueño recibe por correo, y puede suspender al cuidador.
const REPORT_WINDOW_DAYS = 30
const DAY_MS = 24 * 60 * 60 * 1000

const withStatus = (message, status) => Object.assign(new Error(message), { status })

// ¿Este dueño puede reportar esta reserva? Mismo criterio en el frontend (MyBookings: canReport)
const reportableReason = (booking, now = Date.now()) => {
  if (booking.status === 'PENDING') return 'Solo puedes reportar reservas que el cuidador aceptó'
  if (now > new Date(booking.endDate).getTime() + REPORT_WINDOW_DAYS * DAY_MS) {
    return `Solo puedes reportar hasta ${REPORT_WINDOW_DAYS} días después de terminar la reserva`
  }
  return null
}

const createReport = async (ownerId, { bookingId, reason, description }) => {
  const booking = await prisma.booking.findUnique({ where: { id: bookingId } })
  if (!booking || booking.ownerId !== ownerId) throw withStatus('Reserva no encontrada', 404)
  const notAllowed = reportableReason(booking)
  if (notAllowed) throw withStatus(notAllowed, 400)

  const existing = await prisma.report.findUnique({ where: { bookingId_reporterId: { bookingId, reporterId: ownerId } } })
  if (existing) throw withStatus('Ya reportaste esta reserva. El equipo de AirbnPets lo está revisando.', 400)

  return prisma.report.create({
    data: { bookingId, reporterId: ownerId, reportedId: booking.caregiverId, reason, description },
    select: { id: true, status: true, reason: true, createdAt: true }
  })
}

// Para el panel: con el dueño, el cuidador (y el estado de su perfil) y la reserva
const reportInclude = {
  reporter: { select: { id: true, fullName: true, email: true, avatarUrl: true } },
  reported: {
    select: {
      id: true, fullName: true, email: true, avatarUrl: true, isActive: true,
      caregiverProfile: { select: { id: true, isApproved: true, rejectedAt: true, submittedAt: true, suspendedAt: true } }
    }
  },
  booking: { select: { id: true, status: true, startDate: true, endDate: true, pet: { select: { name: true, species: true } } } }
}

// status: open (los abiertos, del más antiguo al más nuevo) | closed (resueltos y descartados)
// caregiverId (opcional): solo los de ese cuidador
const listReports = ({ status, caregiverId }) => prisma.report.findMany({
  where: {
    ...(status === 'closed' ? { status: { in: ['RESOLVED', 'DISMISSED'] } } : status === 'open' ? { status: 'OPEN' } : {}),
    ...(caregiverId && { reportedId: String(caregiverId) })
  },
  include: reportInclude,
  orderBy: status === 'open' ? { createdAt: 'asc' } : { createdAt: 'desc' },
  take: 200
})

const resolveReport = async (id, { outcome, resolution }) => {
  const report = await prisma.report.findUnique({ where: { id } })
  if (!report) throw withStatus('Reporte no encontrado', 404)
  if (report.status !== 'OPEN') throw withStatus('Este reporte ya fue cerrado', 400)
  return prisma.report.update({
    where: { id },
    data: { status: outcome, resolution, resolvedAt: new Date() },
    include: reportInclude
  })
}

// Cuántos reportes tiene cada cuidador: { [userId]: { total, open } }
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
