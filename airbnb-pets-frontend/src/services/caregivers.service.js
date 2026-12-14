import api from './api'

export const getCaregivers = (filters = {}) => {
  const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== '' && v != null))
  return api.get('/caregivers', { params }).then(r => r.data)
}
export const getCaregiver = (id) => api.get(`/caregivers/${id}`).then(r => r.data)
export const createCaregiverProfile = (data) => api.post('/caregivers/profile', data).then(r => r.data)
export const updateCaregiverProfile = (data) => api.put('/caregivers/profile', data).then(r => r.data)
// Galería del espacio del cuidador (la imagen va tal cual en el cuerpo; la descripción en ?caption=)
export const uploadCaregiverPhoto = (blob, caption) =>
  api.post('/caregivers/profile/photos', blob, { headers: { 'Content-Type': blob.type }, params: caption ? { caption } : {} }).then(r => r.data)
export const updateCaregiverPhotoCaption = (id, caption) => api.patch(`/caregivers/profile/photos/${id}`, { caption }).then(r => r.data)
export const deleteCaregiverPhoto = (id) => api.delete(`/caregivers/profile/photos/${id}`)
// ids: todas las fotos del cuidador en el orden deseado (la primera es la principal)
export const reorderCaregiverPhotos = (ids) => api.put('/caregivers/profile/photos/order', { ids }).then(r => r.data)
export const MAX_CAREGIVER_PHOTOS = 8

export const getCaregiverReviews = (caregiverUserId) => api.get(`/reviews/caregiver/${caregiverUserId}`).then(r => r.data)
export const createReview = (data) => api.post('/reviews', data).then(r => r.data)
export const getStats = () => api.get('/stats').then(r => r.data)
