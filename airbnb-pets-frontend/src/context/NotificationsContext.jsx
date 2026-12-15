import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { useAuth } from './AuthContext'
import { useSocket, useSocketEvent } from './SocketContext'
import { useToast } from './ToastContext'
import { getNotifications, markAllNotificationsRead, markNotificationRead } from '../services/notifications.service'

// Estado de la campana, compartido por las dos campanas del layout (barra lateral y barra móvil)
const NotificationsContext = createContext(null)

export const NotificationsProvider = ({ children }) => {
  const { user, isAuthenticated } = useAuth()
  const { connected } = useSocket()
  const toast = useToast()
  const [items, setItems] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [status, setStatus] = useState('idle') // idle | loading | ready | error
  const [loadingMore, setLoadingMore] = useState(false)

  const reload = useCallback(() => {
    setStatus(s => (s === 'ready' ? s : 'loading'))
    return getNotifications()
      .then(data => {
        setItems(data.items)
        setHasMore(data.hasMore)
        setUnreadCount(data.unreadCount)
        setStatus('ready')
      })
      .catch(() => setStatus('error'))
  }, [])

  // Al iniciar sesión y en cada (re)conexión del socket, por si llegó algo mientras tanto
  useEffect(() => {
    if (!isAuthenticated) {
      setItems([]); setUnreadCount(0); setHasMore(false); setStatus('idle')
      return
    }
    reload()
  }, [isAuthenticated, user?.id, connected, reload])

  useSocketEvent('notification', (notification) => {
    setItems(list => (list.some(n => n.id === notification.id) ? list : [notification, ...list]))
    setUnreadCount(c => c + 1)
    toast.info(`🔔 ${notification.title}`)
  })

  const loadMore = async () => {
    if (!items.length) return
    setLoadingMore(true)
    try {
      const data = await getNotifications(items.at(-1).createdAt)
      setItems(list => [...list, ...data.items])
      setHasMore(data.hasMore)
    } catch {
      toast.error('No se pudieron cargar más notificaciones')
    } finally {
      setLoadingMore(false)
    }
  }

  const markRead = (id) => {
    const target = items.find(n => n.id === id)
    if (!target || target.readAt) return
    setItems(list => list.map(n => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n)))
    setUnreadCount(c => Math.max(0, c - 1))
    markNotificationRead(id).catch(() => reload())
  }

  const markAllRead = () => {
    const now = new Date().toISOString()
    setItems(list => list.map(n => n.readAt ? n : { ...n, readAt: now }))
    setUnreadCount(0)
    markAllNotificationsRead().catch(() => {
      toast.error('No se pudieron marcar como leídas')
      reload()
    })
  }

  return (
    <NotificationsContext.Provider value={{ items, unreadCount, hasMore, status, loadingMore, reload, loadMore, markRead, markAllRead }}>
      {children}
    </NotificationsContext.Provider>
  )
}

export const useNotifications = () => useContext(NotificationsContext)
