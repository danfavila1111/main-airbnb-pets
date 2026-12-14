const express = require('express')
const admin = require('../controllers/admin.controller')
const { authenticate, authorize } = require('../middlewares/auth.middleware')

const router = express.Router()

// Todo el panel es solo para administradores (las cuentas ADMIN se crean con el seed, no al registrarse)
router.use(authenticate, authorize('ADMIN'))

router.get('/stats', admin.getStats)
router.get('/caregivers', admin.listCaregivers)
router.patch('/caregivers/:id/approve', admin.approveCaregiver)
router.patch('/caregivers/:id/reject', admin.rejectCaregiver)
router.get('/users', admin.listUsers)
router.patch('/users/:id/status', admin.setUserStatus)

module.exports = router
