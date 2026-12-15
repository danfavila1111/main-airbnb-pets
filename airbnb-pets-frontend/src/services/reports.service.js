import api from './api'

// El dueño reporta un problema con el cuidador de una de sus reservas
export const createReport = (data) => api.post('/reports', data).then(r => r.data)
