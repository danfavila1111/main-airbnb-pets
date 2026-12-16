const { Server } = require('socket.io')
const prisma = require('./config/db')
const { resolveUser } = require('./middlewares/auth.middleware')

let io = null

// Cada usuario escucha su sala personal; así recibe mensajes de todas sus reservas
const userRoom = (userId) => `user:${userId}`
// Todos los administradores conectados (p. ej. para avisar de una solicitud de cuidador nueva)
const ADMINS_ROOM = 'admins'

const setupSocket = (httpServer) => {
  io = new Server(httpServer, {
    // En desarrollo el frontend se conecta directo al puerto 3000 (sin el proxy de Vite), desde
    // localhost:5173 o 127.0.0.1:5173 (dos sesiones a la vez)
    cors: {
      origin: [...new Set([process.env.FRONTEND_URL || 'http://localhost:5173', 'http://localhost:5173', 'http://127.0.0.1:5173'])],
      credentials: true
    }
  })

  // Autenticación: token válido y cuenta activa
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token
      if (!token) return next(new Error('Token requerido'))
      const user = await resolveUser(token)
      if (!user) return next(new Error('La cuenta ya no existe o está desactivada'))
      socket.user = user
      next()
    } catch {
      next(new Error('Token invalido'))
    }
  })

  io.on('connection', (socket) => {
    socket.join(userRoom(socket.user.id))
    if (socket.user.role === 'ADMIN') socket.join(ADMINS_ROOM)

    // Indicador "escribiendo...": se reenvía solo al otro participante de la reserva
    socket.on('typing', async ({ bookingId, isTyping } = {}) => {
      try {
        if (!bookingId) return
        const booking = await prisma.booking.findUnique({
          where: { id: String(bookingId) },
          select: { ownerId: true, caregiverId: true }
        })
        if (!booking) return
        const me = socket.user.id
        if (booking.ownerId !== me && booking.caregiverId !== me) return
        const other = booking.ownerId === me ? booking.caregiverId : booking.ownerId
        io.to(userRoom(other)).emit('typing', { bookingId: String(bookingId), userId: me, isTyping: !!isTyping })
      } catch {
        // Un indicador perdido no es crítico
      }
    })
  })

  return io
}

// Envía un evento a los dos participantes de una reserva
const emitToParticipants = (booking, event, payload) => {
  if (!io) return
  io.to(userRoom(booking.ownerId)).to(userRoom(booking.caregiverId)).emit(event, payload)
}

// Evento para un solo usuario (p. ej. el resultado de la revisión de su perfil)
const emitToUser = (userId, event, payload) => {
  if (!io) return
  io.to(userRoom(userId)).emit(event, payload)
}

const emitToAdmins = (event, payload) => {
  if (!io) return
  io.to(ADMINS_ROOM).emit(event, payload)
}

// Corta las conexiones en tiempo real de un usuario (cuenta desactivada)
const disconnectUser = (userId) => {
  if (!io) return
  io.in(userRoom(userId)).disconnectSockets(true)
}

module.exports = { setupSocket, emitToParticipants, emitToUser, emitToAdmins, disconnectUser }
