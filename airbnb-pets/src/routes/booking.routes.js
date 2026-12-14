const express = require('express')
const {
  createBookingController,
  getMyBookingsController,
  confirmBookingController,
  startBookingController,
  completeBookingController,
  cancelBookingController,
  payBookingController
} = require('../controllers/booking.controller')
const { authenticate, authorize } = require('../middlewares/auth.middleware')
const { requireVerifiedEmail } = require('../services/emailVerification.service')

const router = express.Router()

// Ciclo de vida: PENDING -> CONFIRMED -> (pago del dueño) -> ACTIVE -> COMPLETED
// (PENDING o CONFIRMED -> CANCELLED; si estaba pagada, el pago se anula)
router.post('/', authenticate, authorize('OWNER'), requireVerifiedEmail('hacer una reserva'), createBookingController)
router.get('/', authenticate, getMyBookingsController)
router.patch('/:id/confirm', authenticate, authorize('CAREGIVER'), confirmBookingController)
router.patch('/:id/start', authenticate, authorize('CAREGIVER'), startBookingController)
router.patch('/:id/complete', authenticate, authorize('CAREGIVER'), completeBookingController)
router.patch('/:id/cancel', authenticate, cancelBookingController)
router.post('/:id/pay', authenticate, authorize('OWNER'), payBookingController)

module.exports = router
