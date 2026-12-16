const prisma = require('../config/db')
const { SERVICE_CITY } = require('../config/location')

// Favoritos: cuidadores de confianza que guarda un dueño. Solo se puede guardar un cuidador publicado;
// si después lo suspenden o desactivan su cuenta, sigue en la lista marcado como no disponible.
const MAX_FAVORITES = 100

const withStatus = (message, status = 400) => Object.assign(new Error(message), { status })
const isAvailable = (p) => p.isApproved && p.city === SERVICE_CITY && p.user.isActive

const listIds = async (userId) =>
  (await prisma.favorite.findMany({ where: { userId }, select: { profileId: true } })).map(f => f.profileId)

// Con los datos de la tarjeta de búsqueda (CaregiverCard en el frontend)
const list = async (userId) => {
  const favorites = await prisma.favorite.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    include: {
      profile: {
        include: {
          user: { select: { fullName: true, avatarUrl: true, isActive: true } },
          _count: { select: { photos: true } }
        }
      }
    }
  })
  return favorites.map(({ profile, createdAt }) => {
    const { user: { isActive, ...user }, ...rest } = profile
    return { ...rest, user, savedAt: createdAt, available: isAvailable(profile) }
  })
}

const add = async (userId, profileId) => {
  const profile = await prisma.caregiverProfile.findUnique({ where: { id: profileId }, include: { user: { select: { isActive: true } } } })
  if (!profile || !isAvailable(profile)) throw withStatus('Cuidador no encontrado', 404)
  if (profile.userId === userId) throw withStatus('No puedes guardarte a ti mismo')
  if (await prisma.favorite.count({ where: { userId } }) >= MAX_FAVORITES) throw withStatus(`Puedes guardar hasta ${MAX_FAVORITES} favoritos`)
  await prisma.favorite.upsert({
    where: { userId_profileId: { userId, profileId } },
    update: {},
    create: { userId, profileId }
  })
}

const remove = (userId, profileId) => prisma.favorite.deleteMany({ where: { userId, profileId } })

module.exports = { listIds, list, add, remove }
