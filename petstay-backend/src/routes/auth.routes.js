const express = require('express')
const rateLimit = require('express-rate-limit')
const {
  registerController, loginController, refreshController, logoutController,
  forgotPasswordController, checkResetTokenController, resetPasswordController,
  verifyEmailController, resendVerificationController
} = require('../controllers/auth.controller')
const { authenticate } = require('../middlewares/auth.middleware')

// Pedir enlaces de recuperación: pocos por IP (envía correos)
const forgotLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  skip: () => process.env.NODE_ENV === 'test',
  message: { error: 'Demasiadas solicitudes. Intenta de nuevo en 15 minutos.' }
})

const router = express.Router()

router.post('/register', registerController)
router.post('/login', loginController)
router.post('/refresh', refreshController)
router.post('/logout', logoutController)
router.post('/forgot-password', forgotLimiter, forgotPasswordController)
router.post('/reset-password/check', checkResetTokenController)
router.post('/reset-password', resetPasswordController)
router.post('/verify-email', verifyEmailController)
router.post('/resend-verification', authenticate, resendVerificationController)

module.exports = router