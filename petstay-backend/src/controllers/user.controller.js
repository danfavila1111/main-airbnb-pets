const prisma = require('../config/db')
const { hashPassword, comparePassword } = require('../utils/hash')
const { updateMeSchema } = require('../validations/auth.validation')
const { findUserByEmail, publicUser } = require('../services/auth.service')
const { handleError } = require('../utils/errors')
const { photosInclude, withPhotos } = require('./caregiverPhoto.controller')
const { SHOW_PRIVATE_PROFILE } = require('../config/privateFields')
const { documentsInclude } = require('../services/caregiverRequirements.service')
const { withRetention } = require('../services/documentRetention.service')
const { createSession, revokeAllSessions } = require('../services/session.service')
const { setRefreshCookie } = require('../utils/sessionCookie')
const { sendVerificationEmail } = require('../services/emailVerification.service')

const getMe = async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        fullName: true, avatarUrl: true,
        email: true,
        phone: true,
        role: true,
        isVerified: true,
        createdAt: true,
        // El propio cuidador ve sus datos privados y sus documentos (sin los bytes)
        caregiverProfile: { omit: SHOW_PRIVATE_PROFILE, include: { ...photosInclude, ...documentsInclude } }
      }
    })

    if (!user) return res.status(404).json({ error: 'Usuario no encontrado' })
    res.json({ ...user, caregiverProfile: withRetention(withPhotos(user.caregiverProfile)) })
  } catch (error) {
    handleError(res, error)
  }
}

const updateMe = async (req, res) => {
  try {
    const { fullName, phone, email, currentPassword, newPassword } = updateMeSchema.parse(req.body)

    const current = await prisma.user.findUnique({ where: { id: req.user.id } })
    if (!current) return res.status(404).json({ error: 'Usuario no encontrado' })

    const changesEmail = email !== undefined && email !== current.email.toLowerCase()

    // Cambiar correo o contraseña exige la contraseña actual
    if (changesEmail || newPassword) {
      if (!currentPassword) {
        return res.status(400).json({ error: 'Debes ingresar tu contraseña actual para hacer este cambio' })
      }

      const valid = await comparePassword(currentPassword, current.passwordHash)
      if (!valid) return res.status(400).json({ error: 'La contraseña actual es incorrecta' })
    }

    if (changesEmail) {
      const taken = await findUserByEmail(email)
      if (taken && taken.id !== current.id) {
        return res.status(400).json({ error: 'Ese correo ya está en uso' })
      }
    }

    if (newPassword && await comparePassword(newPassword, current.passwordHash)) {
      return res.status(400).json({ error: 'La nueva contraseña debe ser diferente a la actual' })
    }

    const updateData = {}
    if (fullName) updateData.fullName = fullName
    if (phone !== undefined) updateData.phone = phone || null
    // El correo nuevo hay que confirmarlo de nuevo
    if (changesEmail) {
      updateData.email = email
      updateData.isVerified = false
    }
    if (newPassword) updateData.passwordHash = await hashPassword(newPassword)

    const user = await prisma.user.update({
      where: { id: req.user.id },
      data: updateData
    })

    if (changesEmail) await sendVerificationEmail(user)

    // Al cambiar la contraseña se cierran todas las sesiones y esta recibe una nueva
    // (su access token actual sigue vigente hasta vencer; luego se renueva con la cookie nueva)
    if (newPassword) {
      await revokeAllSessions(user.id)
      setRefreshCookie(res, await createSession(user))
    }

    res.json(publicUser(user))
  } catch (error) {
    handleError(res, error)
  }
}

module.exports = { getMe, updateMe }
