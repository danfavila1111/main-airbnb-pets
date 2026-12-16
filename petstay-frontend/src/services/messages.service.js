import api from './api'

export const MAX_MESSAGE_LENGTH = 1000

export const getConversations = () => api.get('/messages').then(r => r.data)
export const getUnreadCount = () => api.get('/messages/unread-count').then(r => r.data.count)
export const getMessages = (bookingId) => api.get(`/messages/${bookingId}`).then(r => r.data)
export const sendMessage = (bookingId, content) => api.post(`/messages/${bookingId}`, { content }).then(r => r.data)
export const markAsRead = (bookingId) => api.patch(`/messages/${bookingId}/read`).then(r => r.data)
