const reportService = require('../services/report.service')
const { createReportSchema, resolveReportSchema } = require('../validations/report.validation')
const { notifyAdminsNewReport, notifyReportResolved } = require('../services/notification.service')
const { emitToAdmins } = require('../socket')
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

const resolveReport = async (req, res) => {
  try {
    const data = resolveReportSchema.parse(req.body || {})
    const report = await reportService.resolveReport(req.params.id, data)
    res.json(report)
    notifyReportResolved(report.id)
  } catch (error) {
    handleError(res, error, error.status || 400)
  }
}

module.exports = { createReport, listReports, resolveReport }
