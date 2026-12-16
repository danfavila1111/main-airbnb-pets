const prisma = require('../config/db')
const { hashPassword, comparePassword } = require('../utils/hash')
const { createSession } = require('./session.service')
const { sendVerificationEmail } = require('./emailVerification.service')

// Los correos se guardan en minúscula, pero cuentas antiguas pueden tener mayúsculas
const findUserByEmail = (email) => prisma.user.findFirst({
  where: { email: { equals: email, mode: 'insensitive' } }
})

const publicUser = (user) => ({
  id: user.id,
  fullName: user.fullName,
  email: user.email,
  phone: user.phone,
  avatarUrl: user.avatarUrl,
  role: user.role,
  isVerified: user.isVerified
})

// Ver services/session.service.js (el controlador pone el refresh token en una cookie)
const issueSession = createSession

const register = async ({ fullName, email, password, phone, role }) => {
  const existingUser = await findUserByEmail(email)

  if (existingUser) {
    throw new Error('Ya existe una cuenta con ese correo')
  }

  const passwordHash = await hashPassword(password)

  const user = await prisma.user.create({
    data: {
      fullName,
      email,
      passwordHash,
      phone,
      role
    }
  })

  // La cuenta queda sin verificar hasta que abra el enlace del correo
  await sendVerificationEmail(user)
  return issueSession(user)
}

const login = async ({ email, password }) => {
  const user = await findUserByEmail(email)

  if (!user || !user.isActive) {
    throw new Error('Correo o contraseña incorrectos')
  }

  const isValid = await comparePassword(password, user.passwordHash)

  if (!isValid) {
    throw new Error('Correo o contraseña incorrectos')
  }

  return issueSession(user)
}

module.exports = {
  register,
  login,
  findUserByEmail,
  publicUser
}
