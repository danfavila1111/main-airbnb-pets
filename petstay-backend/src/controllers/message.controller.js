const messageService = require('../services/message.service')
const { emitToParticipants } = require('../socket')
const { handleError } = require('../utils/errors')
const { validateImage } = require('../utils/image')

// Los errores de "no encontrada" llevan status 404; el resto son de validación
const fail = (res, error) => handleError(res, error, error.status || 400)

const getConversations = async (req, res) => {
  try {
    res.json(await messageService.listConversations(req.user.id))
  } catch (error) {
    handleError(res, error)
  }
}

const getUnreadCount = async (req, res) => {
  try {
    res.json({ count: await messageService.getUnreadCount(req.user.id) })
  } catch (error) {
    handleError(res, error)
  }
}

const getMessages = async (req, res) => {
  try {
    res.json(await messageService.getMessages(req.params.bookingId, req.user.id))
  } catch (error) {
    fail(res, error)
  }
}

const sendMessage = async (req, res) => {
  try {
    const { booking, message } = await messageService.sendMessage(req.params.bookingId, req.user.id, req.body?.content)
    emitToParticipants(booking, 'new_message', message)
    res.status(201).json(message)
  } catch (error) {
    fail(res, error)
  }
}

// Cuerpo = la imagen (sin multipart, como las demás fotos); el tipo se valida por contenido
const sendPhoto = async (req, res) => {
  try {
    const mimeType = validateImage(req.body)
    const { booking, message } = await messageService.sendPhotoMessage(req.params.bookingId, req.user.id, req.body, mimeType)
    emitToParticipants(booking, 'new_message', message)
    res.status(201).json(message)
  } catch (error) {
    fail(res, error)
  }
}

// Privada: nunca en cachés compartidas (el navegador la guarda solo para este usuario)
const servePhoto = async (req, res) => {
  try {
    const photo = await messageService.getMessagePhoto(req.params.photoId, req.user.id)
    res.set({ 'Content-Type': photo.mimeType, 'Cache-Control': 'private, max-age=86400' })
    res.send(photo.data)
  } catch (error) {
    fail(res, error)
  }
}

const markAsRead = async (req, res) => {
  try {
    const { booking, count } = await messageService.markAsRead(req.params.bookingId, req.user.id)
    if (count > 0) {
      emitToParticipants(booking, 'messages_read', { bookingId: booking.id, readerId: req.user.id })
    }
    res.json({ count })
  } catch (error) {
    fail(res, error)
  }
}

module.exports = { getConversations, getUnreadCount, getMessages, sendMessage, sendPhoto, servePhoto, markAsRead }
