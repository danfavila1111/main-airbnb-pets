const prisma = require('../config/db')

// El chat está abierto mientras la reserva esté en curso; después queda de solo lectura,
// salvo que haya un reclamo activo (claim.service.js): se reabre para que se arreglen y anexen pruebas
const CHAT_OPEN_STATUSES = ['PENDING', 'CONFIRMED', 'ACTIVE']
const isChatOpen = (booking) =>
  CHAT_OPEN_STATUSES.includes(booking.status) || ['OPEN', 'ESCALATED'].includes(booking.claim?.status)
const CLOSED_CHAT = 'Esta conversación está cerrada porque la reserva finalizó o fue cancelada'
const MAX_MESSAGE_LENGTH = 1000

// photo: { id } si el mensaje trae foto (la imagen se pide aparte: GET /api/messages/photos/:id)
const messageInclude = {
  sender: { select: { id: true, fullName: true, avatarUrl: true } },
  photo: { select: { id: true } }
}

const isParticipant = (booking, userId) =>
  booking.ownerId === userId || booking.caregiverId === userId

// Devuelve la reserva si el usuario participa en ella
const getParticipantBooking = async (bookingId, userId) => {
  const booking = await prisma.booking.findUnique({ where: { id: String(bookingId) }, include: { claim: { select: { status: true } } } })
  if (!booking || !isParticipant(booking, userId)) {
    const error = new Error('Conversación no encontrada')
    error.status = 404
    throw error
  }
  return booking
}

const listConversations = async (userId) => {
  const bookings = await prisma.booking.findMany({
    where: { OR: [{ ownerId: userId }, { caregiverId: userId }] },
    include: {
      pet: { select: { name: true, species: true, photoUrl: true } },
      owner: { select: { id: true, fullName: true, avatarUrl: true } },
      caregiver: { select: { id: true, fullName: true, avatarUrl: true } },
      messages: { orderBy: { sentAt: 'desc' }, take: 1, include: messageInclude },
      claim: { select: { status: true } }
    }
  })

  const unread = await prisma.message.groupBy({
    by: ['bookingId'],
    where: {
      bookingId: { in: bookings.map(b => b.id) },
      senderId: { not: userId },
      isRead: false
    },
    _count: { _all: true }
  })
  const unreadMap = Object.fromEntries(unread.map(u => [u.bookingId, u._count._all]))

  return bookings
    .map(b => ({
      bookingId: b.id,
      status: b.status,
      startDate: b.startDate,
      endDate: b.endDate,
      pet: b.pet,
      otherUser: b.ownerId === userId ? b.caregiver : b.owner,
      lastMessage: b.messages[0] || null,
      unreadCount: unreadMap[b.id] || 0,
      isOpen: isChatOpen(b),
      claimStatus: b.claim?.status || null,
      lastActivity: b.messages[0]?.sentAt || b.createdAt
    }))
    // Primero las que tienen mensajes recientes, luego por fecha de la reserva
    .sort((a, b) => new Date(b.lastActivity) - new Date(a.lastActivity))
}

const getMessages = async (bookingId, userId) => {
  await getParticipantBooking(bookingId, userId)
  return prisma.message.findMany({
    where: { bookingId: String(bookingId) },
    include: messageInclude,
    orderBy: { sentAt: 'asc' }
  })
}

const sendMessage = async (bookingId, userId, rawContent) => {
  const content = typeof rawContent === 'string' ? rawContent.trim() : ''
  if (!content) throw new Error('El mensaje no puede estar vacío')
  if (content.length > MAX_MESSAGE_LENGTH) {
    throw new Error(`El mensaje no puede superar ${MAX_MESSAGE_LENGTH} caracteres`)
  }

  const booking = await getParticipantBooking(bookingId, userId)
  if (!isChatOpen(booking)) throw new Error(CLOSED_CHAT)

  const message = await prisma.message.create({
    data: { bookingId: booking.id, senderId: userId, content },
    include: messageInclude
  })

  return { booking, message }
}

// Mensaje con foto (cuerpo ya validado con validateImage): mismas reglas que un mensaje de texto
const sendPhotoMessage = async (bookingId, userId, data, mimeType) => {
  const booking = await getParticipantBooking(bookingId, userId)
  if (!isChatOpen(booking)) throw new Error(CLOSED_CHAT)
  const message = await prisma.message.create({
    data: { bookingId: booking.id, senderId: userId, content: '', photo: { create: { data, mimeType } } },
    include: messageInclude
  })
  return { booking, message }
}

// La foto solo la ven los participantes de la reserva
const getMessagePhoto = async (photoId, userId) => {
  const photo = await prisma.messagePhoto.findUnique({
    where: { id: String(photoId) },
    include: { message: { select: { booking: { select: { ownerId: true, caregiverId: true } } } } }
  })
  if (!photo || !isParticipant(photo.message.booking, userId)) {
    const error = new Error('Foto no encontrada')
    error.status = 404
    throw error
  }
  return photo
}

// Marca como leídos los mensajes que el otro participante envió
const markAsRead = async (bookingId, userId) => {
  const booking = await getParticipantBooking(bookingId, userId)
  const { count } = await prisma.message.updateMany({
    where: { bookingId: booking.id, senderId: { not: userId }, isRead: false },
    data: { isRead: true }
  })
  return { booking, count }
}

const getUnreadCount = (userId) => prisma.message.count({
  where: {
    isRead: false,
    senderId: { not: userId },
    booking: { OR: [{ ownerId: userId }, { caregiverId: userId }] }
  }
})

module.exports = {
  CHAT_OPEN_STATUSES,
  MAX_MESSAGE_LENGTH,
  listConversations,
  getMessages,
  sendMessage,
  sendPhotoMessage,
  getMessagePhoto,
  markAsRead,
  getUnreadCount
}
