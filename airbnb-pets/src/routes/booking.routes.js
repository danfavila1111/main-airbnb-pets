const express = require('express')
const {
  createBookingController,
  getMyBookingsController,
  confirmBookingController,
  startBookingController,
  completeBookingController,
  cancelBookingController
} = require('../controllers/booking.controller')
const { authenticate, authorize } = require('../middlewares/auth.middleware')

const router = express.Router()

// Ciclo de vida: PENDING -> CONFIRMED -> ACTIVE -> COMPLETED
// (PENDING o CONFIRMED -> CANCELLED)
router.post('/', authenticate, authorize('OWNER'), createBookingController)
router.get('/', authenticate, getMyBookingsController)
router.patch('/:id/confirm', authenticate, authorize('CAREGIVER'), confirmBookingController)
router.patch('/:id/start', authenticate, authorize('CAREGIVER'), startBookingController)
router.patch('/:id/complete', authenticate, authorize('CAREGIVER'), completeBookingController)
router.patch('/:id/cancel', authenticate, cancelBookingController)

module.exports = router
