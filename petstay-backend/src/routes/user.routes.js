const express = require('express')
const { getMe, updateMe } = require('../controllers/user.controller')
const { authenticate } = require('../middlewares/auth.middleware')

const { readImage, uploadAvatar, removeAvatar, serveAvatar } = require('../controllers/avatar.controller')

const { getMyStrikes } = require('../controllers/strike.controller')

const router = express.Router()

router.get('/me', authenticate, getMe)
router.put('/me', authenticate, updateMe)
// Faltas de conducta vigentes del usuario (strike.service.js)
router.get('/me/strikes', authenticate, getMyStrikes)
router.put('/me/avatar', authenticate, readImage, uploadAvatar)
router.delete('/me/avatar', authenticate, removeAvatar)
router.get('/:id/avatar', serveAvatar)

module.exports = router