import api from './api'

export const getMyPets = () => api.get('/pets').then(r => r.data)
export const createPet = (data) => api.post('/pets', data).then(r => r.data)
export const updatePet = (id, data) => api.put(`/pets/${id}`, data).then(r => r.data)
export const deletePet = (id) => api.delete(`/pets/${id}`).then(r => r.data)

// Foto: se envía la imagen tal cual (Blob), con su tipo como Content-Type
export const uploadPetPhoto = (id, blob) =>
  api.put(`/pets/${id}/photo`, blob, { headers: { 'Content-Type': blob.type } }).then(r => r.data)
export const deletePetPhoto = (id) => api.delete(`/pets/${id}/photo`).then(r => r.data)
