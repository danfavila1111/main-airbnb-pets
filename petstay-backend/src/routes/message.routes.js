const express = require('express')
const {
  getConversations,
  getUnreadCount,
  getMessages,
  sendMessage,
  sendPhoto,
  servePhoto,
  markAsRead
} = require('../controllers/message.controller')
const { authenticate } = require('../middlewares/auth.middleware')
const { readImage } = require('../utils/image')

const router = express.Router()

router.use(authenticate)

router.get('/', getConversations)
router.get('/unread-count', getUnreadCount)
router.get('/photos/:photoId', servePhoto)
router.get('/:bookingId', getMessages)
router.post('/:bookingId', sendMessage)
router.post('/:bookingId/photo', readImage, sendPhoto)
router.patch('/:bookingId/read', markAsRead)

module.exports = router
