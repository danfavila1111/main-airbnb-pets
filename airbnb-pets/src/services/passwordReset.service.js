const crypto = require('crypto')
const prisma = require('../config/db')
const { hashPassword, comparePassword } = require('../utils/hash')
const { findUserByEmail } = require('./auth.service')
const { revokeAllSessions } = require('./session.service')
const { sendEmailInBackground } = require('./email.service')

// Recuperación de contraseña:
// 1. requestReset: si el correo es de una cuenta activa, se crea un enlace de un solo uso (30 min)
//    y se envía por correo. La respuesta al cliente es siempre la misma (no revela si la cuenta existe).
// 2. resetPassword: con el enlace se fija la contraseña nueva, se invalidan los demás enlaces
//    y se cierran todas las sesiones abiertas.
const TOKEN_TTL_MIN = 30
const RESEND_COOLDOWN_MS = 60 * 1000

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex')
const frontendUrl = () => (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, '')

const invalidLink = () => {
  const error = new Error('El enlace no es válido o ya expiró. Solicita uno nuevo.')
  error.status = 400
  return error
}

// Crea un enlace de un solo uso (solo vale el más reciente) y devuelve su URL.
// También lo usa scripts/create-admin.js para que el administrador fije su contraseña.
const createResetLink = async (userId) => {
  const token = crypto.randomBytes(32).toString('base64url')
  await prisma.$transaction([
    prisma.passwordResetToken.deleteMany({ where: { userId, usedAt: null } }),
    prisma.passwordResetToken.create({
      data: { userId, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + TOKEN_TTL_MIN * 60 * 1000) }
    })
  ])
  return `${frontendUrl()}/reset-password?token=${token}`
}

const requestReset = async (email) => {
  const user = await findUserByEmail(email)
  if (!user || !user.isActive) return

  // Evita llenar el buzón si piden el enlace varias veces seguidas
  const recent = await prisma.passwordResetToken.findFirst({
    where: { userId: user.id, usedAt: null, createdAt: { gt: new Date(Date.now() - RESEND_COOLDOWN_MS) } }
  })
  if (recent) return

  const url = await createResetLink(user.id)

  sendEmailInBackground({
    to: user.email,
    subject: 'Restablece tu contraseña de AirbnPets',
    title: 'Restablece tu contraseña',
    paragraphs: [
      `Hola ${user.fullName.split(' ')[0]}, recibimos una solicitud para cambiar la contraseña de tu cuenta.`,
      `El enlace funciona una sola vez y vence en ${TOKEN_TTL_MIN} minutos.`
    ],
    action: { label: 'Crear contraseña nueva', url },
    footnote: 'Si no fuiste tú, ignora este correo: tu contraseña no cambiará.'
  })
}

// Devuelve el registro del token si sirve (no usado, vigente y de una cuenta activa)
const findValidToken = async (token, db = prisma) => {
  if (typeof token !== 'string' || !token) throw invalidLink()
  const record = await db.passwordResetToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true }
  })
  if (!record || record.usedAt || record.expiresAt < new Date() || !record.user.isActive) throw invalidLink()
  return record
}

const checkToken = async (token) => {
  const { user } = await findValidToken(token)
  return { email: user.email }
}

const resetPassword = async (token, password) => {
  const user = await prisma.$transaction(async (tx) => {
    const record = await findValidToken(token, tx)
    // Marcar como usado de forma atómica: dos envíos simultáneos no pueden usar el mismo enlace
    const { count } = await tx.passwordResetToken.updateMany({
      where: { id: record.id, usedAt: null },
      data: { usedAt: new Date() }
    })
    if (count === 0) throw invalidLink()

    if (await comparePassword(password, record.user.passwordHash)) {
      const error = new Error('La nueva contraseña debe ser diferente a la anterior')
      error.status = 400
      throw error
    }

    await tx.user.update({ where: { id: record.userId }, data: { passwordHash: await hashPassword(password), isVerified: true } })
    await tx.passwordResetToken.deleteMany({ where: { userId: record.userId, usedAt: null } })
    return record.user
  })

  await revokeAllSessions(user.id)

  sendEmailInBackground({
    to: user.email,
    subject: 'Tu contraseña de AirbnPets fue cambiada',
    title: 'Tu contraseña fue cambiada',
    paragraphs: [
      `Hola ${user.fullName.split(' ')[0]}, la contraseña de tu cuenta se cambió correctamente.`,
      'Por seguridad cerramos la sesión en todos tus dispositivos.'
    ],
    action: { label: 'Iniciar sesión', url: `${frontendUrl()}/login` },
    footnote: 'Si no fuiste tú, restablece tu contraseña de inmediato y contáctanos.'
  })
}

module.exports = { requestReset, checkToken, resetPassword, createResetLink, TOKEN_TTL_MIN }
