import api from './api'

// Centro de notificaciones (campana). before: createdAt de la última recibida, para la página siguiente
export const getNotifications = (before) =>
  api.get('/notifications', { params: before ? { before } : {} }).then(r => r.data)
export const markNotificationRead = (id) => api.patch(`/notifications/${id}/read`)
export const markAllNotificationsRead = () => api.patch('/notifications/read-all')
