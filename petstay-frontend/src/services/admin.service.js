import api from './api'

export const getAdminStats = () => api.get('/admin/stats').then(r => r.data)
// Últimos retiros de los cuidadores (se procesan solos)
export const getAdminPayouts = () => api.get('/admin/payouts').then(r => r.data)
// status: 'pending' | 'approved' | 'rejected' | 'draft'
export const getAdminCaregivers = (status) => api.get('/admin/caregivers', { params: { status } }).then(r => r.data)
export const approveCaregiver = (id) => api.patch(`/admin/caregivers/${id}/approve`).then(r => r.data)
// Documento privado de un cuidador (blob)
export const fetchAdminCaregiverDocument = (profileId, type) =>
  api.get(`/admin/caregivers/${profileId}/documents/${type}`, { responseType: 'blob' }).then(r => r.data)
// issues: requisitos concretos a corregir (REJECTION_ISSUES), opcional
export const rejectCaregiver = (id, reason, issues = []) => api.patch(`/admin/caregivers/${id}/reject`, { reason, issues }).then(r => r.data)
// Suspender a un cuidador aprobado: primero se consulta qué reservas se cancelarían
export const getSuspensionImpact = (id) => api.get(`/admin/caregivers/${id}/suspension-impact`).then(r => r.data)
export const suspendCaregiver = (id, reason) => api.patch(`/admin/caregivers/${id}/suspend`, { reason }).then(r => r.data)
export const reactivateCaregiver = (id) => api.patch(`/admin/caregivers/${id}/reactivate`).then(r => r.data)
// Línea de tiempo de la solicitud: [{ id, action, reason, createdAt, actor: { id, fullName, role } | null }]
export const getCaregiverHistory = (profileId) => api.get(`/admin/caregivers/${profileId}/history`).then(r => r.data)

// Reportes entre dueños y cuidadores. status: 'open' | 'closed'; reportedId (opcional): solo los recibidos por ese usuario
export const getAdminReports = (status, reportedId) =>
  api.get('/admin/reports', { params: { status, ...(reportedId && { reportedId }) } }).then(r => r.data)
// outcome: 'RESOLVED' | 'DISMISSED'; resolution: respuesta que el dueño recibe por correo
// strike + strikeNote: confirmar una falta de conducta del reportado (solo al resolver)
export const resolveReport = (id, outcome, resolution, strike = {}) => api.patch(`/admin/reports/${id}/resolve`, { outcome, resolution, ...strike }).then(r => r.data)
export const getAdminUsers = (params) => api.get('/admin/users', { params }).then(r => r.data)
export const setUserActive = (id, isActive) => api.patch(`/admin/users/${id}/status`, { isActive }).then(r => r.data)

// Reclamos escalados. status: 'escalated' | 'decided'
export const getAdminClaims = (status) => api.get('/admin/claims', { params: { status } }).then(r => r.data)
// Con la conversación de la reserva (solo se puede leer en reclamos escalados)
export const getAdminClaim = (id) => api.get(`/admin/claims/${id}`).then(r => r.data)
export const fetchAdminClaimPhoto = (claimId, photoId) =>
  api.get(`/admin/claims/${claimId}/photos/${photoId}`, { responseType: 'blob' }).then(r => r.data)
// ownerPercent: % de lo pagado que vuelve al dueño (0 = todo al cuidador)
export const decideClaim = (id, ownerPercent, resolution) => api.patch(`/admin/claims/${id}/decide`, { ownerPercent, resolution }).then(r => r.data)

// Faltas de conducta de un usuario (vigentes, vencidas y anuladas) y anulación con motivo
export const getUserStrikes = (userId) => api.get(`/admin/users/${userId}/strikes`).then(r => r.data)
export const revokeStrike = (id, reason) => api.patch(`/admin/strikes/${id}/revoke`, { reason }).then(r => r.data)
