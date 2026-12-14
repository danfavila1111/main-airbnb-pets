const prisma = require('../config/db')
const { validateImage } = require('../utils/image')

// Devuelve el usuario actualizado (con avatarUrl nueva)
const saveAvatar = async (userId, data) => {
  const mimeType = validateImage(data)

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

module.exports = { saveAvatar, deleteAvatar, getAvatar }
