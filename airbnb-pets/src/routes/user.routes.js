const express = require('express')
const { getMe, updateMe } = require('../controllers/user.controller')
const { authenticate } = require('../middlewares/auth.middleware')

const { readImage, uploadAvatar, removeAvatar, serveAvatar } = require('../controllers/avatar.controller')

const router = express.Router()

router.get('/me', authenticate, getMe)
router.put('/me', authenticate, updateMe)
router.put('/me/avatar', authenticate, readImage, uploadAvatar)
router.delete('/me/avatar', authenticate, removeAvatar)
router.get('/:id/avatar', serveAvatar)

module.exports = router