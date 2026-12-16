const crypto = require('crypto')
const prisma = require('../config/db')
const { generateAccessToken, generateRefreshToken, verifyRefreshToken } = require('../utils/jwt')

// Sesiones: access token corto (JWT_EXPIRES_IN, va en el header Authorization) y refresh token
// largo (JWT_REFRESH_EXPIRES_IN, va en una cookie httpOnly; en la BD solo se guarda su hash).
//
// Rotación: cada /auth/refresh marca el token usado como revocado (revokedAt) y emite uno nuevo.
// Si un token rotado se vuelve a usar pasada la ventana de gracia, se asume robo y se cierran
// todas las sesiones del usuario. La gracia cubre dos pestañas que renuevan casi a la vez.
// Cerrar sesión o cambiar la contraseña borra los tokens (no hay gracia para esos).
const REUSE_GRACE_MS = 30 * 1000

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex')

const sessionError = (message) => {
  const error = new Error(message)
  error.status = 401
  return error
}

// Devuelve { user, accessToken, refreshToken, refreshExpiresAt } (user es el registro de la BD)
const createSession = async (user) => {
  const payload = { id: user.id, role: user.role }
  const accessToken = generateAccessToken(payload)
  const refreshToken = generateRefreshToken(payload)
  const refreshExpiresAt = new Date(verifyRefreshToken(refreshToken).exp * 1000)

  await prisma.refreshToken.create({
    data: { userId: user.id, tokenHash: hashToken(refreshToken), expiresAt: refreshExpiresAt }
  })
  // Limpieza: los vencidos ya no sirven ni para detectar reutilización
  await prisma.refreshToken.deleteMany({ where: { userId: user.id, expiresAt: { lt: new Date() } } })

  return { user, accessToken, refreshToken, refreshExpiresAt }
}

const revokeAllSessions = (userId) => prisma.refreshToken.deleteMany({ where: { userId } })

const refreshSession = async (refreshToken) => {
  if (!refreshToken) throw sessionError('Tu sesión expiró. Inicia sesión de nuevo.')

  let payload
  try {
    payload = verifyRefreshToken(refreshToken)
  } catch {
    throw sessionError('Tu sesión expiró. Inicia sesión de nuevo.')
  }

  const stored = await prisma.refreshToken.findUnique({ where: { tokenHash: hashToken(refreshToken) } })
  if (!stored || stored.userId !== payload.id) {
    throw sessionError('Tu sesión ya no es válida. Inicia sesión de nuevo.')
  }

  if (stored.revokedAt) {
    if (Date.now() - stored.revokedAt.getTime() > REUSE_GRACE_MS) {
      await revokeAllSessions(stored.userId)
      throw sessionError('Tu sesión ya no es válida. Inicia sesión de nuevo.')
    }
  } else {
    // Atómico: si otra petición lo rotó primero, esta cae dentro de la gracia
    await prisma.refreshToken.updateMany({
      where: { id: stored.id, revokedAt: null },
      data: { revokedAt: new Date() }
    })
  }

  const user = await prisma.user.findUnique({ where: { id: stored.userId } })
  if (!user || !user.isActive) {
    await revokeAllSessions(stored.userId)
    throw sessionError('La cuenta ya no existe o está desactivada')
  }

  return createSession(user)
}

const revokeSession = (refreshToken) => refreshToken
  ? prisma.refreshToken.deleteMany({ where: { tokenHash: hashToken(refreshToken) } })
  : Promise.resolve()

module.exports = { createSession, refreshSession, revokeSession, revokeAllSessions }
