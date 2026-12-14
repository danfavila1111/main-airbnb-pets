const { register, login, publicUser } = require('../services/auth.service')
const { refreshSession, revokeSession } = require('../services/session.service')
const { registerSchema, loginSchema, forgotPasswordSchema, resetTokenSchema, resetPasswordSchema } = require('../validations/auth.validation')
const passwordReset = require('../services/passwordReset.service')
const emailVerification = require('../services/emailVerification.service')
const { handleError } = require('../utils/errors')
const { setRefreshCookie, clearRefreshCookie, readRefreshCookie } = require('../utils/sessionCookie')

// El refresh token va solo en la cookie httpOnly; el cuerpo lleva el usuario y el access token
const sendSession = (res, session, status = 200) => {
  setRefreshCookie(res, session)
  res.status(status).json({ user: publicUser(session.user), accessToken: session.accessToken })
}

const registerController = async (req, res) => {
  try {
    const data = registerSchema.parse(req.body)
    sendSession(res, await register(data), 201)
  } catch (error) {
    handleError(res, error, 400)
  }
}

const loginController = async (req, res) => {
  try {
    const data = loginSchema.parse(req.body)
    sendSession(res, await login(data))
  } catch (error) {
    handleError(res, error, 400)
  }
}

// Renueva el access token con la cookie (y rota el refresh token)
const refreshController = async (req, res) => {
  try {
    sendSession(res, await refreshSession(readRefreshCookie(req)))
  } catch (error) {
    if (error.status === 401) {
      clearRefreshCookie(res)
      return res.status(401).json({ error: error.message })
    }
    handleError(res, error)
  }
}

// No exige access token: debe funcionar aunque ya haya vencido
const logoutController = async (req, res) => {
  try {
    await revokeSession(readRefreshCookie(req))
    clearRefreshCookie(res)
    res.status(204).end()
  } catch (error) {
    handleError(res, error)
  }
}

// Siempre la misma respuesta y al mismo ritmo, exista o no la cuenta: el trabajo
// (buscar la cuenta, crear el enlace, enviar el correo) sigue después de responder
const forgotPasswordController = async (req, res) => {
  try {
    const { email } = forgotPasswordSchema.parse(req.body || {})
    passwordReset.requestReset(email).catch(err => console.error('[recuperar contraseña]', err.message))
    res.json({ message: 'Si existe una cuenta con ese correo, te enviamos un enlace para restablecer la contraseña.' })
  } catch (error) {
    handleError(res, error)
  }
}

// La página del enlace lo verifica al abrirse (para avisar si ya venció antes de escribir)
const checkResetTokenController = async (req, res) => {
  try {
    const { token } = resetTokenSchema.parse(req.body || {})
    res.json(await passwordReset.checkToken(token))
  } catch (error) {
    handleError(res, error, error.status || 500)
  }
}

const resetPasswordController = async (req, res) => {
  try {
    const { token, password } = resetPasswordSchema.parse(req.body || {})
    await passwordReset.resetPassword(token, password)
    clearRefreshCookie(res)
    res.json({ message: 'Tu contraseña fue actualizada. Ya puedes iniciar sesión.' })
  } catch (error) {
    handleError(res, error, error.status || 500)
  }
}

// Abre el enlace del correo (no exige sesión: puede abrirse en otro navegador)
const verifyEmailController = async (req, res) => {
  try {
    const { token } = resetTokenSchema.parse(req.body || {})
    const user = await emailVerification.verifyEmail(token)
    res.json({ message: '¡Tu correo quedó confirmado!', email: user.email })
  } catch (error) {
    handleError(res, error, error.status || 500)
  }
}

const resendVerificationController = async (req, res) => {
  try {
    const { email } = await emailVerification.resendVerification(req.user.id)
    res.json({ message: `Te enviamos un correo nuevo a ${email}.` })
  } catch (error) {
    handleError(res, error, error.status || 500)
  }
}

module.exports = {
  verifyEmailController,
  resendVerificationController,
  forgotPasswordController,
  checkResetTokenController,
  resetPasswordController,
  registerController,
  loginController,
  refreshController,
  logoutController
}
