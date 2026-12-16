const prisma = require('../config/db')
const { verifyAccessToken } = require('../utils/jwt')

// Verifica el token y que la cuenta siga existiendo y activa.
// Así un usuario eliminado o desactivado no conserva acceso con un token aún vigente.
const resolveUser = async (token) => {
  const payload = verifyAccessToken(token)
  const user = await prisma.user.findUnique({
    where: { id: payload.id },
    select: { id: true, role: true, isActive: true, isVerified: true }
  })
  if (!user || !user.isActive) return null
  // El rol se toma de la BD por si cambió después de emitir el token
  return { id: user.id, role: user.role, isVerified: user.isVerified }
}

const authenticate = async (req, res, next) => {
  const authHeader = req.headers.authorization

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Token requerido' })
  }

  let user
  try {
    user = await resolveUser(authHeader.split(' ')[1])
  } catch {
    return res.status(401).json({ error: 'Token invalido o expirado' })
  }

  if (!user) {
    return res.status(401).json({ error: 'La cuenta ya no existe o está desactivada' })
  }

  req.user = user
  next()
}

const authorize = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'No tienes permiso para esto' })
    }
    next()
  }
}

module.exports = {
  authenticate,
  authorize,
  resolveUser
}
