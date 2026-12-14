import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { io } from 'socket.io-client'
import { useAuth } from './AuthContext'
import { useToast } from './ToastContext'
import { TOKEN_KEY, getValidAccessToken, refreshAccessToken } from '../services/api'
import { getUnreadCount } from '../services/messages.service'
import { firstName } from '../utils/format'

const SocketContext = createContext(null)

// Mantiene una única conexión de Socket.io mientras haya sesión
// y el contador global de mensajes sin leer.
export const SocketProvider = ({ children }) => {
  const { user, isAuthenticated } = useAuth()
  const toast = useToast()
  const location = useLocation()
  const [socket, setSocket] = useState(null)
  const [connected, setConnected] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)
  // Conversación abierta en pantalla (sus mensajes no cuentan como no leídos)
  const activeBookingRef = useRef(null)
  const pathRef = useRef(location.pathname)
  pathRef.current = location.pathname

  const refreshUnread = useCallback(() => {
    getUnreadCount().then(setUnreadCount).catch(() => {})
  }, [])

  useEffect(() => {
    if (!isAuthenticated) return
    // auth como función: cada (re)conexión usa el access token vigente, renovándolo si venció
    const s = io({
      path: '/socket.io',
      auth: (cb) => getValidAccessToken()
        .then(token => cb({ token }))
        .catch(() => cb({ token: localStorage.getItem(TOKEN_KEY) })),
      transports: ['websocket', 'polling'],
    })
    // Si el servidor rechaza el token, Socket.io no reintenta solo: renovar y reconectar una vez
    let retriedAuth = false
    s.on('connect_error', () => {
      if (s.active || retriedAuth) return
      retriedAuth = true
      refreshAccessToken().then(() => s.connect()).catch(() => {})
    })
    s.on('connect', () => { retriedAuth = false; setConnected(true); refreshUnread() })
    s.on('disconnect', () => setConnected(false))
    setSocket(s)
    return () => {
      s.disconnect()
      setSocket(null)
      setConnected(false)
      setUnreadCount(0)
    }
  }, [isAuthenticated, user?.id, refreshUnread])

  // Avisos globales de mensajes nuevos
  useEffect(() => {
    if (!socket || !user) return
    const onNewMessage = (message) => {
      if (message.senderId === user.id) return
      if (activeBookingRef.current === message.bookingId) return
      setUnreadCount(c => c + 1)
      if (!pathRef.current.startsWith('/messages')) {
        toast.info(`💬 ${firstName(message.sender?.fullName)}: ${message.content.slice(0, 60)}${message.content.length > 60 ? '…' : ''}`)
      }
    }
    // Resultado de la revisión del perfil de cuidador (panel de administración)
    const onCaregiverReview = ({ status }) => {
      if (status === 'approved') toast.success('¡Tu perfil de cuidador fue aprobado! Ya apareces en las búsquedas.')
      else toast.error('Tu perfil de cuidador fue rechazado. Revisa el motivo en "Mi perfil de cuidador".')
    }
    socket.on('new_message', onNewMessage)
    socket.on('messages_read', refreshUnread)
    socket.on('caregiver_review', onCaregiverReview)
    return () => {
      socket.off('new_message', onNewMessage)
      socket.off('messages_read', refreshUnread)
      socket.off('caregiver_review', onCaregiverReview)
    }
  }, [socket, user, toast, refreshUnread])

  const setActiveBooking = useCallback((bookingId) => {
    activeBookingRef.current = bookingId
  }, [])

  return (
    <SocketContext.Provider value={{ socket, connected, unreadCount, refreshUnread, setActiveBooking }}>
      {children}
    </SocketContext.Provider>
  )
}

export const useSocket = () => {
  const ctx = useContext(SocketContext)
  if (!ctx) throw new Error('useSocket must be used within SocketProvider')
  return ctx
}

// Suscribe un handler a un evento del socket mientras el componente esté montado
export const useSocketEvent = (event, handler) => {
  const { socket } = useSocket()
  const handlerRef = useRef(handler)
  handlerRef.current = handler
  useEffect(() => {
    if (!socket) return
    const fn = (...args) => handlerRef.current(...args)
    socket.on(event, fn)
    return () => socket.off(event, fn)
  }, [socket, event])
}
