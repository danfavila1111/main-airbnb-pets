import api from './api'

// Recuperación de contraseña (no requiere sesión)
export const requestPasswordReset = (email) => api.post('/auth/forgot-password', { email }).then(r => r.data)
export const checkResetToken = (token) => api.post('/auth/reset-password/check', { token }).then(r => r.data)
export const resetPassword = (token, password) => api.post('/auth/reset-password', { token, password }).then(r => r.data)

// Buzón de correos de desarrollo (backend sin SMTP)
export const getDevEmails = () => api.get('/dev/emails').then(r => r.data)
export const clearDevEmails = () => api.delete('/dev/emails')
