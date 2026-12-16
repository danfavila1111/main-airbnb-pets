import api from './api'

// Un participante reporta al otro: el dueño al cuidador o el cuidador al dueño
export const createReport = (data) => api.post('/reports', data).then(r => r.data)
