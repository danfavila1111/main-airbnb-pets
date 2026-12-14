import api from './api'

// Verificación del correo
export const verifyEmail = (token) => api.post('/auth/verify-email', { token }).then(r => r.data)
export const resendVerification = () => api.post('/auth/resend-verification').then(r => r.data)
