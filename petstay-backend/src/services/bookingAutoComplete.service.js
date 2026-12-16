const prisma = require('../config/db')
const { autoCompleteOverdue } = require('./booking.service')
const { notifyBooking } = require('./notification.service')
const { emitToParticipants } = require('../socket')

// Cierra las reservas en curso que el cuidador no finalizó (booking.service.js: autoCompleteOverdue),
// avisa a los dos (correo + campana) y actualiza sus pantallas por socket.
const runAutoComplete = async () => {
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
