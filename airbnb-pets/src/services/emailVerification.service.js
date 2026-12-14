const crypto = require('crypto')
const prisma = require('../config/db')
const { sendEmailInBackground } = require('./email.service')

// Verificación del correo:
// - Al registrarse (o al cambiar el correo) se envía un enlace de un solo uso que vence en 24 h.
// - Mientras no lo confirme, la cuenta no puede reservar ni crear su perfil de cuidador
//   (middleware requireVerifiedEmail) y no recibe avisos por correo.
// - El enlace guarda el correo que verifica: si la persona lo cambia, los enlaces viejos no sirven.
const TOKEN_TTL_HOURS = 24
const RESEND_COOLDOWN_MS = 60 * 1000

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex')
const frontendUrl = () => (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, '')
const firstName = (fullName = '') => fullName.trim().split(/\s+/)[0]

const withStatus = (message, status) => {
  const error = new Error(message)
  error.status = status
  return error
}

// user: registro de la BD (id, email, fullName). Reemplaza los enlaces anteriores.
const sendVerificationEmail = async (user) => {
  const token = crypto.randomBytes(32).toString('base64url')
  await prisma.$transaction([
    prisma.emailVerificationToken.deleteMany({ where: { userId: user.id, usedAt: null } }),
    prisma.emailVerificationToken.create({
      data: {
        userId: user.id,
        email: user.email,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + TOKEN_TTL_HOURS * 60 * 60 * 1000)
      }
    })
  ])

  sendEmailInBackground({
    to: user.email,
    subject: 'Confirma tu correo en AirbnPets',
    title: 'Confirma tu correo',
    paragraphs: [
      `Hola ${firstName(user.fullName)}, confirma que este es tu correo para empezar a usar AirbnPets.`,
      'Así podrás hacer reservas o publicar tu perfil de cuidador, y recibir los avisos de tus reservas.'
    ],
    action: { label: 'Confirmar mi correo', url: `${frontendUrl()}/verify-email?token=${token}` },
    footnote: `El enlace vence en ${TOKEN_TTL_HOURS} horas. Si no creaste una cuenta, ignora este correo.`
  })
}

// Reenvío pedido por el usuario (con un minuto de espera entre envíos)
const resendVerification = async (userId) => {
  const user = await prisma.user.findUnique({ where: { id: userId } })
  if (!user) throw withStatus('Usuario no encontrado', 404)
  if (user.isVerified) throw withStatus('Tu correo ya está confirmado', 400)

  const recent = await prisma.emailVerificationToken.findFirst({
    where: { userId, usedAt: null, createdAt: { gt: new Date(Date.now() - RESEND_COOLDOWN_MS) } }
  })
  if (recent) throw withStatus('Ya te enviamos un correo hace un momento. Espera un minuto para pedir otro.', 429)

  await sendVerificationEmail(user)
  return { email: user.email }
}

const verifyEmail = async (token) => {
  const invalid = () => withStatus('El enlace no es válido o ya venció. Entra a tu cuenta y pide uno nuevo.', 400)
  if (typeof token !== 'string' || !token) throw invalid()

  return prisma.$transaction(async (tx) => {
    const record = await tx.emailVerificationToken.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: true }
    })
    if (!record || record.expiresAt < new Date()) throw invalid()
    // El correo cambió después de enviar el enlace
    if (record.email.toLowerCase() !== record.user.email.toLowerCase()) throw invalid()
    // Abrir el enlace dos veces (p. ej. el visor de correo lo precarga) no es un error
    if (record.usedAt) {
      if (record.user.isVerified) return record.user
      throw invalid()
    }

    await tx.emailVerificationToken.update({ where: { id: record.id }, data: { usedAt: new Date() } })
    return tx.user.update({ where: { id: record.userId }, data: { isVerified: true } })
  })
}

// Para rutas que exigen el correo confirmado (va después de authenticate)
const requireVerifiedEmail = (action) => (req, res, next) => {
  if (req.user.isVerified || req.user.role === 'ADMIN') return next()
  res.status(403).json({ error: `Confirma tu correo antes de ${action}. Revisa tu bandeja o pide un correo nuevo.`, code: 'EMAIL_NOT_VERIFIED' })
}

module.exports = { sendVerificationEmail, resendVerification, verifyEmail, requireVerifiedEmail }
