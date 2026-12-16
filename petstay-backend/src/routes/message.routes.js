const express = require('express')
const {
  getConversations,
  getUnreadCount,
  getMessages,
  sendMessage,
  markAsRead
} = require('../controllers/message.controller')
const { authenticate } = require('../middlewares/auth.middleware')

const router = express.Router()

router.use(authenticate)

router.get('/', getConversations)
router.get('/unread-count', getUnreadCount)
router.get('/:bookingId', getMessages)
router.post('/:bookingId', sendMessage)
router.patch('/:bookingId/read', markAsRead)

module.exports = router
