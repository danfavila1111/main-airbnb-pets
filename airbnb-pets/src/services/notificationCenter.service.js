const prisma = require('../config/db')
const { emitToUser } = require('../socket')

// Centro de notificaciones (la campana del frontend). notification.service crea una por cada aviso,
// aunque el usuario no tenga el correo verificado, y la envía al momento por el socket ('notification').
const PAGE_SIZE = 20
// Las leídas se borran pasado este tiempo (lo hace el trabajo periódico de documentRetention)
const KEEP_READ_DAYS = 90

const select = { id: true, type: true, title: true, body: true, link: true, readAt: true, createdAt: true }

const frontendPath = (url) => {
  if (!url) return null
  try {
    const { pathname, search } = new URL(url)
    return pathname + search
  } catch {
    return url.startsWith('/') ? url : null
  }
}

// mail: { title, paragraphs, action } como en notification.service; type: p. ej. 'booking.created'
const pushNotification = async (userId, type, { title, paragraphs = [], action }) => {
  // El resumen: los dos primeros párrafos sin el saludo ("Hola Ana, ...")
  const text = paragraphs.slice(0, 2).join(' ').replace(/^Hola [^,]+, /, '')
  const body = text.charAt(0).toUpperCase() + text.slice(1)
  const notification = await prisma.notification.create({
    data: { userId, type, title, body: body.length > 300 ? `${body.slice(0, 297)}…` : body, link: frontendPath(action?.url) },
    select
  })
  emitToUser(userId, 'notification', notification)
  return notification
}

const listNotifications = async (userId, { before } = {}) => {
  const [items, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { userId, ...(before && { createdAt: { lt: before } }) },
      orderBy: { createdAt: 'desc' },
      take: PAGE_SIZE + 1,
      select
    }),
    prisma.notification.count({ where: { userId, readAt: null } })
  ])
  return { items: items.slice(0, PAGE_SIZE), hasMore: items.length > PAGE_SIZE, unreadCount }
}

const markRead = async (userId, id) => {
  const { count } = await prisma.notification.updateMany({ where: { id, userId, readAt: null }, data: { readAt: new Date() } })
  if (!count && !await prisma.notification.findFirst({ where: { id, userId }, select: { id: true } })) {
    throw Object.assign(new Error('Notificación no encontrada'), { status: 404 })
  }
}

const markAllRead = (userId) =>
  prisma.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } })

const purgeOldNotifications = () =>
  prisma.notification.deleteMany({
    where: { readAt: { not: null }, createdAt: { lt: new Date(Date.now() - KEEP_READ_DAYS * 86400000) } }
  })

module.exports = { pushNotification, listNotifications, markRead, markAllRead, purgeOldNotifications }
