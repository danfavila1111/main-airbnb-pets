const {
  createBooking,
  getMyBookings,
  confirmBooking,
  startBooking,
  completeBooking,
  cancelBooking,
  payBooking
} = require('../services/booking.service')
const { createBookingSchema, cancelBookingSchema } = require('../validations/booking.validation')
const { payBookingSchema } = require('../validations/payment.validation')
const { handleError } = require('../utils/errors')
const { emitToParticipants } = require('../socket')
const { notifyBooking } = require('../services/notification.service')

const createBookingController = async (req, res) => {
  try {
    const data = createBookingSchema.parse(req.body)
    const booking = await createBooking({
      ownerId: req.user.id,
      ...data
    })
    notifyUpdate(booking)
    notifyBooking('created', booking.id)
    res.status(201).json(booking)
  } catch (error) {
    handleError(res, error, 400)
  }
}

const getMyBookingsController = async (req, res) => {
  try {
    const bookings = await getMyBookings(req.user.id, req.user.role)
    res.json(bookings)
  } catch (error) {
    handleError(res, error)
  }
}

// Avisa en tiempo real a ambos participantes que la reserva cambió de estado
const notifyUpdate = (booking) =>
  emitToParticipants(booking, 'booking_updated', { id: booking.id, status: booking.status })

// Acciones del cuidador sobre una reserva (confirmar, iniciar, finalizar); event: aviso por correo al dueño
const caregiverAction = (action, event) => async (req, res) => {
  try {
    const booking = await action(req.params.id, req.user.id)
    notifyUpdate(booking)
    notifyBooking(event, booking.id)
    res.json(booking)
  } catch (error) {
    handleError(res, error, 400)
  }
}

const cancelBookingController = async (req, res) => {
  try {
    const { reason } = cancelBookingSchema.parse(req.body || {})
    const { booking, previousStatus, refunded } = await cancelBooking(req.params.id, req.user.id, reason)
    notifyUpdate(booking)
    // Un cuidador que cancela una solicitud pendiente la está rechazando
    const rejected = previousStatus === 'PENDING' && req.user.id === booking.caregiverId
    notifyBooking(rejected ? 'rejected' : 'cancelled', booking.id, { cancelledBy: req.user.id, refunded })
    res.json(booking)
  } catch (error) {
    handleError(res, error, 400)
  }
}

// Pago simulado: un rechazo responde 402 con la reserva actualizada (queda registrado el intento)
const payBookingController = async (req, res) => {
  try {
    const card = payBookingSchema.parse(req.body || {})
    const { approved, booking } = await payBooking(req.params.id, req.user.id, card)
    if (!approved) {
      return res.status(402).json({
        error: 'El banco rechazó la tarjeta (fondos insuficientes). Prueba con otra tarjeta.',
        booking
      })
    }
    notifyUpdate(booking)
    notifyBooking('paid', booking.id)
    res.json(booking)
  } catch (error) {
    handleError(res, error, 400)
  }
}

module.exports = {
  createBookingController,
  getMyBookingsController,
  confirmBookingController: caregiverAction(confirmBooking, 'confirmed'),
  startBookingController: caregiverAction(startBooking, 'started'),
  completeBookingController: caregiverAction(completeBooking, 'completed'),
  cancelBookingController,
  payBookingController
}
