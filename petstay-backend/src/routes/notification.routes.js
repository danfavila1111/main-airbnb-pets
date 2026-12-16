const express = require('express')
const center = require('../controllers/notificationCenter.controller')
const { authenticate } = require('../middlewares/auth.middleware')

// Centro de notificaciones de cualquier usuario con sesión (services/notificationCenter.service.js)
const router = express.Router()
router.use(authenticate)
router.get('/', center.list)
router.patch('/read-all', center.markAllRead)
router.patch('/:id/read', center.markRead)

module.exports = router
