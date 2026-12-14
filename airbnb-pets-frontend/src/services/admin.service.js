import api from './api'

export const getAdminStats = () => api.get('/admin/stats').then(r => r.data)
// status: 'pending' | 'approved' | 'rejected'
export const getAdminCaregivers = (status) => api.get('/admin/caregivers', { params: { status } }).then(r => r.data)
export const approveCaregiver = (id) => api.patch(`/admin/caregivers/${id}/approve`).then(r => r.data)
export const rejectCaregiver = (id, reason) => api.patch(`/admin/caregivers/${id}/reject`, { reason }).then(r => r.data)
export const getAdminUsers = (params) => api.get('/admin/users', { params }).then(r => r.data)
export const setUserActive = (id, isActive) => api.patch(`/admin/users/${id}/status`, { isActive }).then(r => r.data)
