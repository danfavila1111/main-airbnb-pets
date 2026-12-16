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

// Requisitos: enviar a revisión (consent = autorización de tratamiento de datos) y documentos privados.
// Los documentos no se pueden mostrar con <img src>: piden sesión, así que se descargan como blob.
export const submitCaregiverProfile = (consent) => api.post('/caregivers/profile/submit', { consent }).then(r => r.data)
export const uploadCaregiverDocument = (type, blob) =>
  api.put(`/caregivers/profile/documents/${type}`, blob, { headers: { 'Content-Type': blob.type } }).then(r => r.data)
export const deleteCaregiverDocument = (type) => api.delete(`/caregivers/profile/documents/${type}`)
export const fetchCaregiverDocument = (type) => api.get(`/caregivers/profile/documents/${type}`, { responseType: 'blob' }).then(r => r.data)

// Días que el cuidador bloquea en su calendario (from/to: YYYY-MM-DD, el último incluido)
export const getUnavailability = () => api.get('/caregivers/profile/unavailability').then(r => r.data)
export const addUnavailability = (data) => api.post('/caregivers/profile/unavailability', data).then(r => r.data)
export const removeUnavailability = (id) => api.delete(`/caregivers/profile/unavailability/${id}`)

export const getCaregiverReviews = (caregiverUserId) => api.get(`/reviews/caregiver/${caregiverUserId}`).then(r => r.data)
export const createReview = (data) => api.post('/reviews', data).then(r => r.data)
export const getStats = () => api.get('/stats').then(r => r.data)
