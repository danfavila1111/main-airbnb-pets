const prisma = require('../config/db')
const { hashPassword, comparePassword } = require('../utils/hash')
const { generateAccessToken, generateRefreshToken } = require('../utils/jwt')

// Los correos se guardan en minúscula, pero cuentas antiguas pueden tener mayúsculas
const findUserByEmail = (email) => prisma.user.findFirst({
  where: { email: { equals: email, mode: 'insensitive' } }
})

const publicUser = (user) => ({
  id: user.id,
  fullName: user.fullName,
  email: user.email,
  phone: user.phone,
  role: user.role
})

// Genera tokens y guarda el refresh token en BD
const issueSession = async (user) => {
  const payload = { id: user.id, role: user.role }
  const accessToken = generateAccessToken(payload)
  const refreshToken = generateRefreshToken(payload)

  const expiresAt = new Date()
  expiresAt.setDate(expiresAt.getDate() + 7)

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      token: refreshToken,
      expiresAt
    }
  })

  return { user: publicUser(user), accessToken, refreshToken }
}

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
