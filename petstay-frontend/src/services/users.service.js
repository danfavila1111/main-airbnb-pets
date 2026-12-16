import api from './api'

export const getMe = () => api.get('/users/me').then(r => r.data)
// Faltas de conducta vigentes: { limit, months, count, strikes: [{ note, createdAt, expiresAt }] }
export const getMyStrikes = () => api.get('/users/me/strikes').then(r => r.data)
export const updateMe = (data) => api.put('/users/me', data).then(r => r.data)

// Foto de perfil: se envía la imagen tal cual (Blob), con su tipo como Content-Type
export const uploadAvatar = (blob) =>
  api.put('/users/me/avatar', blob, { headers: { 'Content-Type': blob.type } }).then(r => r.data)
export const deleteAvatar = () => api.delete('/users/me/avatar').then(r => r.data)
