const {
  createBooking,
  getMyBookings,
  confirmBooking,
  startBooking,
  completeBooking,
  cancelBooking
} = require('../services/booking.service')
const { createBookingSchema, cancelBookingSchema } = require('../validations/booking.validation')
const { handleError } = require('../utils/errors')

const createBookingController = async (req, res) => {
  try {
    const data = createBookingSchema.parse(req.body)
    const booking = await createBooking({
      ownerId: req.user.id,
      ...data
    })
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

// Acciones del cuidador sobre una reserva (confirmar, iniciar, finalizar)
const caregiverAction = (action) => async (req, res) => {
  try {
    const booking = await action(req.params.id, req.user.id)
    res.json(booking)
  } catch (error) {
    handleError(res, error, 400)
  }
}

const cancelBookingController = async (req, res) => {
  try {
    const { reason } = cancelBookingSchema.parse(req.body || {})
    const booking = await cancelBooking(req.params.id, req.user.id, reason)
    res.json(booking)
  } catch (error) {
    handleError(res, error, 400)
  }
}

module.exports = {
  createBookingController,
  getMyBookingsController,
  confirmBookingController: caregiverAction(confirmBooking),
  startBookingController: caregiverAction(startBooking),
  completeBookingController: caregiverAction(completeBooking),
  cancelBookingController
}
