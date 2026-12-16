const express = require('express')
const { openClaim, withdrawClaim, acceptClaim } = require('../controllers/claim.controller')
const { authenticate, authorize } = require('../middlewares/auth.middleware')

const router = express.Router()

// Reclamos sobre una reserva finalizada: los abre y retira el dueño; el cuidador puede aceptar el reembolso
router.post('/', authenticate, authorize('OWNER'), openClaim)
router.post('/:id/withdraw', authenticate, authorize('OWNER'), withdrawClaim)
router.post('/:id/accept', authenticate, authorize('CAREGIVER'), acceptClaim)

module.exports = router
