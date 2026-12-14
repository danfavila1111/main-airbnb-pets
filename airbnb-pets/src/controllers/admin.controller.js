const adminService = require('../services/admin.service')
const { rejectCaregiverSchema, userStatusSchema, CAREGIVER_STATUSES } = require('../validations/admin.validation')
const { emitToUser, disconnectUser } = require('../socket')
const { notifyCaregiverReview } = require('../services/notification.service')
const { handleError } = require('../utils/errors')
const { withPhotos } = require('./caregiverPhoto.controller')

// Errores con status (404) o de validación de reglas (400)
const fail = (res, error) => handleError(res, error, error.status || 400)

const getStats = async (req, res) => {
  try {
    res.json(await adminService.getStats())
  } catch (error) {
    handleError(res, error)
  }
}

const listCaregivers = async (req, res) => {
  try {
    const status = CAREGIVER_STATUSES.includes(req.query.status) ? req.query.status : 'pending'
    res.json((await adminService.listCaregivers(status)).map(withPhotos))
  } catch (error) {
    handleError(res, error)
  }
}

// El cuidador recibe el resultado en tiempo real (evento caregiver_review)
const approveCaregiver = async (req, res) => {
  try {
    const profile = await adminService.approveCaregiver(req.params.id)
    emitToUser(profile.userId, 'caregiver_review', { status: 'approved' })
    notifyCaregiverReview(profile.userId, { approved: true })
    res.json(profile)
  } catch (error) {
    fail(res, error)
  }
}

const rejectCaregiver = async (req, res) => {
  try {
    const { reason } = rejectCaregiverSchema.parse(req.body || {})
    const profile = await adminService.rejectCaregiver(req.params.id, reason)
    emitToUser(profile.userId, 'caregiver_review', { status: 'rejected', reason })
    notifyCaregiverReview(profile.userId, { approved: false, reason })
    res.json(profile)
  } catch (error) {
    fail(res, error)
  }
}

const listUsers = async (req, res) => {
  try {
    res.json(await adminService.listUsers(req.query))
  } catch (error) {
    handleError(res, error)
  }
}

const setUserStatus = async (req, res) => {
  try {
    const { isActive } = userStatusSchema.parse(req.body || {})
    const user = await adminService.setUserActive(req.user.id, req.params.id, isActive)
    if (!isActive) disconnectUser(user.id)
    res.json({ id: user.id, isActive: user.isActive })
  } catch (error) {
    fail(res, error)
  }
}

module.exports = { getStats, listCaregivers, approveCaregiver, rejectCaregiver, listUsers, setUserStatus }
