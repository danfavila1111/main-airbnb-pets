const strikeService = require('../services/strike.service')
const { revokeStrikeSchema } = require('../validations/admin.validation')
const { handleError } = require('../utils/errors')

// El propio usuario: sus faltas vigentes ("1 de 3")
const getMyStrikes = async (req, res) => {
  try {
    res.json(await strikeService.getMyStrikes(req.user.id))
  } catch (error) {
    handleError(res, error)
  }
}

// Panel del admin: historial de faltas de un usuario y anulación
const listUserStrikes = async (req, res) => {
  try {
    res.json(await strikeService.listUserStrikes(String(req.params.id)))
  } catch (error) {
    handleError(res, error)
  }
}

const revokeStrike = async (req, res) => {
  try {
    const { reason } = revokeStrikeSchema.parse(req.body || {})
    res.json(await strikeService.revokeStrike(req.user.id, req.params.id, reason))
  } catch (error) {
    handleError(res, error, error.status || 400)
  }
}

module.exports = { getMyStrikes, listUserStrikes, revokeStrike }
