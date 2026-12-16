const express = require('express')
const wallet = require('../controllers/wallet.controller')
const { authenticate, authorize } = require('../middlewares/auth.middleware')
const { requireVerifiedEmail } = require('../services/emailVerification.service')

// Billetera del cuidador: saldo, cuenta para retiros y retiros (services/wallet.service.js)
const router = express.Router()
router.use(authenticate, authorize('CAREGIVER'))
router.get('/', wallet.getWallet)
router.put('/account', requireVerifiedEmail('registrar tu cuenta para retiros'), wallet.saveAccount)
router.post('/payouts', requireVerifiedEmail('retirar tu dinero'), wallet.requestPayout)
router.post('/payouts/:id/confirm', requireVerifiedEmail('retirar tu dinero'), wallet.confirmPayout)

module.exports = router
