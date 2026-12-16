const express = require('express')
const { createReport } = require('../controllers/report.controller')
const { authenticate, authorize } = require('../middlewares/auth.middleware')

const router = express.Router()

// Reportan los participantes de una reserva: el dueño al cuidador y el cuidador al dueño
router.post('/', authenticate, authorize('OWNER', 'CAREGIVER'), createReport)

module.exports = router
