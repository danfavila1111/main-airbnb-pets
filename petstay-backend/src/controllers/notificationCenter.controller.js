const center = require('../services/notificationCenter.service')
const { handleError } = require('../utils/errors')

const run = (fn) => async (req, res) => {
  try {
    await fn(req, res)
  } catch (error) {
    handleError(res, error, error.status || 500)
  }
}

module.exports = {
  // ?before=<fecha ISO> trae la página siguiente
  list: run(async (req, res) => {
    const before = req.query.before ? new Date(req.query.before) : undefined
    if (before && Number.isNaN(before.getTime())) return res.status(400).json({ error: 'Fecha inválida' })
    res.json(await center.listNotifications(req.user.id, { before }))
  }),
  markRead: run(async (req, res) => {
    await center.markRead(req.user.id, req.params.id)
    res.status(204).end()
  }),
  markAllRead: run(async (req, res) => {
    await center.markAllRead(req.user.id)
    res.status(204).end()
  })
}
