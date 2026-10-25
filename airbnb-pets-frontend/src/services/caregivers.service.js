import api from './api'

export const getCaregivers = (filters = {}) => {
  const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== '' && v != null))
  return api.get('/caregivers', { params }).then(r => r.data)
}
export const getCaregiver = (id) => api.get(`/caregivers/${id}`).then(r => r.data)
export const createCaregiverProfile = (data) => api.post('/caregivers/profile', data).then(r => r.data)
export const updateCaregiverProfile = (data) => api.put('/caregivers/profile', data).then(r => r.data)
export const getCaregiverReviews = (caregiverUserId) => api.get(`/reviews/caregiver/${caregiverUserId}`).then(r => r.data)
export const createReview = (data) => api.post('/reviews', data).then(r => r.data)
export const getStats = () => api.get('/stats').then(r => r.data)
