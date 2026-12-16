import api from './api'

// Reclamos sobre una reserva finalizada: los abre y retira el dueño; el cuidador puede aceptar el reembolso
export const openClaim = (data) => api.post('/claims', data).then(r => r.data)
export const withdrawClaim = (id) => api.post(`/claims/${id}/withdraw`).then(r => r.data)
export const acceptClaim = (id) => api.post(`/claims/${id}/accept`).then(r => r.data)
