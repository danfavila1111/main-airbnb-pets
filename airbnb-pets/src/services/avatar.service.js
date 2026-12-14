const prisma = require('../config/db')

// El frontend reduce la foto a 256 px antes de subirla; este límite es solo una protección
const MAX_AVATAR_BYTES = 1024 * 1024

// El tipo se deduce del contenido (bytes iniciales), no de lo que declare el cliente
const detectImageType = (buf) => {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg'
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  if (buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp'
  return null
}

const badRequest = (message) => {
  const error = new Error(message)
  error.status = 400
  return error
}

// Devuelve el usuario actualizado (con avatarUrl nueva)
const saveAvatar = async (userId, data) => {
  if (!Buffer.isBuffer(data) || data.length === 0) throw badRequest('Envía una imagen JPG, PNG o WEBP')
  const mimeType = detectImageType(data)
  if (!mimeType) throw badRequest('El archivo no es una imagen JPG, PNG o WEBP válida')

  const [, user] = await prisma.$transaction([
    prisma.userAvatar.upsert({
      where: { userId },
      create: { userId, data, mimeType },
      update: { data, mimeType }
    }),
    // ?v= cambia en cada subida: la URL es inmutable y el navegador puede guardarla en caché
    prisma.user.update({ where: { id: userId }, data: { avatarUrl: `/api/users/${userId}/avatar?v=${Date.now()}` } })
  ])
  return user
}

const deleteAvatar = async (userId) => {
  const [, user] = await prisma.$transaction([
    prisma.userAvatar.deleteMany({ where: { userId } }),
    prisma.user.update({ where: { id: userId }, data: { avatarUrl: null } })
  ])
  return user
}

const getAvatar = (userId) => prisma.userAvatar.findUnique({ where: { userId } })

module.exports = { MAX_AVATAR_BYTES, saveAvatar, deleteAvatar, getAvatar }
