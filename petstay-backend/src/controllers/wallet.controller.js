const wallet = require('../services/wallet.service')
const { payoutAccountSchema, payoutRequestSchema, payoutConfirmSchema } = require('../validations/wallet.validation')
const { handleError } = require('../utils/errors')

const run = (fn) => async (req, res) => {
  try {
    await fn(req, res)
  } catch (error) {
    handleError(res, error, error.status || 500)
  }
}

module.exports = {
  getWallet: run(async (req, res) => res.json(await wallet.getWallet(req.user.id))),
  saveAccount: run(async (req, res) => {
    const data = payoutAccountSchema.parse(req.body)
    res.json(await wallet.saveAccount(req.user.id, data))
  }),
  requestPayout: run(async (req, res) => {
    const data = payoutRequestSchema.parse(req.body)
    res.status(201).json(await wallet.requestPayout(req.user.id, data))
  }),
  confirmPayout: run(async (req, res) => {
    const { code } = payoutConfirmSchema.parse(req.body)
    const payout = await wallet.confirmPayout(req.user.id, req.params.id, code)
    res.json({ id: payout.id, status: payout.status, amount: payout.amount })
  })
}
