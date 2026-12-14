const { register, login, publicUser } = require('../services/auth.service')
const { refreshSession, revokeSession } = require('../services/session.service')
const { registerSchema, loginSchema } = require('../validations/auth.validation')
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

module.exports = {
  registerController,
  loginController,
  refreshController,
  logoutController
}
