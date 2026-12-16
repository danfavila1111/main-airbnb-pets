import api from './api'

// Billetera del cuidador (backend: services/wallet.service.js)
export const getWallet = () => api.get('/wallet').then(r => r.data)
export const savePayoutAccount = (data) => api.put('/wallet/account', data).then(r => r.data)
// Paso 1: monto + contraseña → llega un código por correo. Devuelve { id, amount, expiresAt, destination }
export const requestPayout = (data) => api.post('/wallet/payouts', data).then(r => r.data)
// Paso 2: el código de 6 dígitos
export const confirmPayout = (id, code) => api.post(`/wallet/payouts/${id}/confirm`, { code }).then(r => r.data)
