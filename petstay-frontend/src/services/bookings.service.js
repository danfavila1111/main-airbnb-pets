import api from './api'

export const getMyBookings = () => api.get('/bookings').then(r => r.data)
export const confirmBooking = (id) => api.patch(`/bookings/${id}/confirm`).then(r => r.data)
export const startBooking = (id) => api.patch(`/bookings/${id}/start`).then(r => r.data)
export const completeBooking = (id) => api.patch(`/bookings/${id}/complete`).then(r => r.data)
export const cancelBooking = (id, reason) => api.patch(`/bookings/${id}/cancel`, { reason }).then(r => r.data)
export const payBooking = (id, card) => api.post(`/bookings/${id}/pay`, card).then(r => r.data)
export const createBooking = (data) => api.post('/bookings', data).then(r => r.data)
