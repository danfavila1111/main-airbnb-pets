const express = require('express')
const { createReport } = require('../controllers/report.controller')
const { authenticate, authorize } = require('../middlewares/auth.middleware')

const router = express.Router()

// Solo los dueños reportan (al cuidador de una de sus reservas)
router.post('/', authenticate, authorize('OWNER'), createReport)

module.exports = router
