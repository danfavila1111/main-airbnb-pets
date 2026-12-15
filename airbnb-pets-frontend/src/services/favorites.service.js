import api from './api'

// Cuidadores favoritos del dueño. profileId = id del perfil de cuidador
export const getFavoriteIds = () => api.get('/favorites/ids').then(r => r.data)
// Con los datos de la tarjeta de búsqueda y available (false si ya no está publicado)
export const getFavorites = () => api.get('/favorites').then(r => r.data)
export const addFavorite = (profileId) => api.put(`/favorites/${profileId}`)
export const removeFavorite = (profileId) => api.delete(`/favorites/${profileId}`)
