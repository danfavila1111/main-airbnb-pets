const adminService = require('../services/admin.service')
const walletService = require('../services/wallet.service')
const { rejectCaregiverSchema, suspendCaregiverSchema, userStatusSchema, CAREGIVER_STATUSES } = require('../validations/admin.validation')
const { emitToUser, emitToParticipants, disconnectUser } = require('../socket')
const { notifyBooking, notifyCaregiverReview } = require('../services/notification.service')
const { handleError } = require('../utils/errors')
const { withPhotos } = require('./caregiverPhoto.controller')
const { withRetention } = require('../services/documentRetention.service')
const { getHistory } = require('../services/caregiverHistory.service')
const prisma = require('../config/db')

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
    res.json((await adminService.listCaregivers(status)).map(p => withRetention(withPhotos(p))))
  } catch (error) {
    handleError(res, error)
  }
}

// El cuidador recibe el resultado en tiempo real (evento caregiver_review)
const approveCaregiver = async (req, res) => {
  try {
    const profile = await adminService.approveCaregiver(req.params.id, req.user.id)
    emitToUser(profile.userId, 'caregiver_review', { status: 'approved' })
    notifyCaregiverReview(profile.userId, { status: 'approved' })
    res.json(profile)
  } catch (error) {
    fail(res, error)
  }
}

const rejectCaregiver = async (req, res) => {
  try {
    const { reason, issues } = rejectCaregiverSchema.parse(req.body || {})
    const profile = await adminService.rejectCaregiver(req.params.id, { reason, issues }, req.user.id)
    emitToUser(profile.userId, 'caregiver_review', { status: 'rejected', reason })
    notifyCaregiverReview(profile.userId, { status: 'rejected', reason, issues })
    res.json(profile)
  } catch (error) {
    fail(res, error)
  }
}

const getSuspensionImpact = async (req, res) => {
  try {
    res.json(await adminService.suspensionImpact(req.params.id))
  } catch (error) {
    fail(res, error)
  }
}

// Las reservas canceladas se avisan a los dos participantes en tiempo real y al dueño por correo
const suspendCaregiver = async (req, res) => {
  try {
    const { reason } = suspendCaregiverSchema.parse(req.body || {})
    const { profile, cancelled } = await adminService.suspendCaregiver(req.params.id, reason, req.user.id)
    res.json({ ...profile, cancelledBookings: cancelled.length })
    emitToUser(profile.userId, 'caregiver_review', { status: 'suspended', reason })
    for (const { booking, refunded } of cancelled) {
      emitToParticipants(booking, 'booking_updated', { id: booking.id, status: booking.status })
      notifyBooking('cancelledByPlatform', booking.id, { refunded })
    }
    notifyCaregiverReview(profile.userId, { status: 'suspended', reason, cancelledCount: cancelled.length })
  } catch (error) {
    fail(res, error)
  }
}

const reactivateCaregiver = async (req, res) => {
  try {
    const profile = await adminService.reactivateCaregiver(req.params.id, req.user.id)
    res.json(profile)
    emitToUser(profile.userId, 'caregiver_review', { status: 'approved' })
    notifyCaregiverReview(profile.userId, { status: 'reactivated' })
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

// Historial de la solicitud: envíos, decisiones (con el admin que las tomó) y borrado de documentos
const getCaregiverHistory = async (req, res) => {
  try {
    const profile = await prisma.caregiverProfile.findUnique({ where: { id: req.params.id }, select: { id: true } })
    if (!profile) return res.status(404).json({ error: 'Perfil de cuidador no encontrado' })
    res.json(await getHistory(profile.id))
  } catch (error) {
    handleError(res, error)
  }
}

// Retiros de los cuidadores (se procesan solos; el admin solo los consulta)
const listPayouts = async (req, res) => {
  try {
    res.json(await walletService.listPayouts())
  } catch (error) {
    handleError(res, error)
  }
}

module.exports = { listPayouts, getCaregiverHistory, getStats, listCaregivers, approveCaregiver, rejectCaregiver, getSuspensionImpact, suspendCaregiver, reactivateCaregiver, listUsers, setUserStatus }
