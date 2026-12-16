const prisma = require('../config/db')
const { autoCompleteOverdue, refundNotStarted, dueStartReminders, AUTO_COMPLETE_DAYS } = require('./booking.service')
const { expireClaims } = require('./claim.service')
const { notifyBooking } = require('./notification.service')
const { emitToParticipants } = require('../socket')

const DAY_MS = 24 * 60 * 60 * 1000

// Plazos de las reservas (booking.service.js), con avisos por correo + campana y actualización por socket:
// - en curso sin finalizar → se finalizan solas (autoCompleteOverdue)
// - reclamos abiertos que vencieron sin escalarse → se cierran (expireClaims)
// - pagadas sin iniciar → recordatorio al cuidador (dueStartReminders) y luego reembolso al dueño (refundNotStarted)
// Devuelve cuántas reservas finalizó.
const runAutoComplete = async () => {
  for (const b of await dueStartReminders()) {
    notifyBooking('notStartedReminder', b.id, { deadline: new Date(b.endDate.getTime() + AUTO_COMPLETE_DAYS * DAY_MS) })
  }
  for (const booking of await refundNotStarted()) {
    emitToParticipants(booking, 'booking_updated', { id: booking.id, status: booking.status })
    notifyBooking('notStartedRefundOwner', booking.id)
    notifyBooking('notStartedRefundCaregiver', booking.id)
  }

  // Reclamos que nadie llevó a PetStay a tiempo: se cierran a favor del cuidador (claim.service.js)
  for (const claim of await expireClaims()) {
    emitToParticipants(claim, 'booking_updated', { id: claim.bookingId, claim: claim.status })
    notifyBooking('claimExpiredOwner', claim.bookingId)
    notifyBooking('claimExpiredCaregiver', claim.bookingId)
  }

  const closed = await autoCompleteOverdue()
  for (const booking of closed) {
    emitToParticipants(booking, 'booking_updated', { id: booking.id, status: booking.status })
    const earning = await prisma.caregiverEarning.findUnique({ where: { bookingId: booking.id }, select: { availableAt: true } })
    notifyBooking('completed', booking.id, { auto: true })
    notifyBooking('autoCompleted', booking.id, { availableAt: earning?.availableAt })
  }
  return closed.length
}

// Al arrancar el servidor y cada hora
const scheduleAutoComplete = () => {
  const run = () => runAutoComplete()
    .then(n => n && console.log(`[reservas] ${n} finalizada${n === 1 ? '' : 's'} automáticamente`))
    .catch(err => console.error('[reservas] no se pudo hacer el cierre automático:', err.message))
  run()
  setInterval(run, 60 * 60 * 1000).unref()
}

module.exports = { runAutoComplete, scheduleAutoComplete }
