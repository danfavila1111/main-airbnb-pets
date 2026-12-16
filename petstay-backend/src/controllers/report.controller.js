const reportService = require('../services/report.service')
const { createReportSchema, resolveReportSchema } = require('../validations/report.validation')
const { notifyAdminsNewReport, notifyReportResolved } = require('../services/notification.service')
const { emitToAdmins, emitToUser, emitToParticipants, disconnectUser } = require('../socket')
const { enforceLimit, STRIKE_LIMIT } = require('../services/strike.service')
const { notifyStrike, notifyBooking } = require('../services/notification.service')
const { handleError } = require('../utils/errors')

// Un participante reporta un problema con el otro (dueño → cuidador o cuidador → dueño)
const createReport = async (req, res) => {
  try {
    const data = createReportSchema(req.user.role).parse(req.body || {})
    const report = await reportService.createReport(req.user.id, req.user.role, data)
    res.status(201).json(report)
    emitToAdmins('report_created', { id: report.id })
    notifyAdminsNewReport(report.id)
  } catch (error) {
    handleError(res, error, error.status || 500)
  }
}

// Panel de administración (rutas en admin.routes.js)
const listReports = async (req, res) => {
  try {
    const status = ['open', 'closed'].includes(req.query.status) ? req.query.status : 'open'
    res.json(await reportService.listReports({ status, reportedId: req.query.reportedId }))
  } catch (error) {
    handleError(res, error)
  }
}

// Tras confirmar una falta: bloquea la cuenta si llegó al límite y avisa al sancionado
const applyStrike = (userId, adminId, note) => {
  (async () => {
    const result = await enforceLimit(userId, adminId)
    notifyStrike(userId, { count: result.count, limit: STRIKE_LIMIT, note, blocked: result.blocked })
    if (result.blocked === 'suspended') {
      emitToUser(userId, 'caregiver_review', { status: 'suspended', reason: result.profile.suspensionReason })
      for (const { booking, refunded } of result.cancelled) {
        emitToParticipants(booking, 'booking_updated', { id: booking.id, status: booking.status })
        notifyBooking('cancelledByPlatform', booking.id, { refunded })
      }
    }
    if (result.blocked === 'deactivated') disconnectUser(userId)
  })().catch(err => console.error('[falta de conducta] no se pudo aplicar:', err.message))
}

const resolveReport = async (req, res) => {
  try {
    const data = resolveReportSchema.parse(req.body || {})
    const report = await reportService.resolveReport(req.params.id, data, req.user.id)
    res.json(report)
    notifyReportResolved(report.id)
    if (report.strike) applyStrike(report.reportedId, req.user.id, report.strike.note)
  } catch (error) {
    handleError(res, error, error.status || 400)
  }
}

module.exports = { createReport, listReports, resolveReport }
