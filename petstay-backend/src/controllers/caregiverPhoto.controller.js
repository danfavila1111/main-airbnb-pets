const { z } = require('zod')
const prisma = require('../config/db')
const { handleError } = require('../utils/errors')
const { validateImage, sendImage } = require('../utils/image')

// Galería del espacio del cuidador: hasta MAX_PHOTOS fotos con una descripción corta opcional.
// Solo el cuidador cambia las suyas; verlas es público (también las revisa el administrador).
const MAX_PHOTOS = 8

const captionSchema = z.string().trim().max(80, 'La descripción no puede superar 80 caracteres').nullish()
  .transform(v => (v ? v : null))

// Lo que se envía al frontend (sin los bytes)
const photoSelect = { id: true, caption: true }
// Orden elegido por el cuidador (position 0 = foto principal)
const photoOrder = [{ position: 'asc' }, { createdAt: 'asc' }]
const toPhoto = (p) => ({ id: p.id, caption: p.caption, url: `/api/caregivers/photos/${p.id}` })

// Agrega `photos` con su URL a un perfil que incluyó photos: { select: photoSelect }
const withPhotos = (profile) => profile && ({ ...profile, photos: (profile.photos || []).map(toPhoto) })
const photosInclude = { photos: { select: photoSelect, orderBy: photoOrder } }

const notFound = (message) => {
  const error = new Error(message)
  error.status = 404
  return error
}

const findOwnProfile = async (userId) => {
  const profile = await prisma.caregiverProfile.findUnique({ where: { userId } })
  if (!profile) throw notFound('Primero crea tu perfil de cuidador')
  return profile
}

// La foto debe ser del perfil del usuario
const findOwnPhoto = async (photoId, userId) => {
  const photo = await prisma.caregiverPhoto.findUnique({
    where: { id: String(photoId) },
    select: { id: true, profile: { select: { userId: true } } }
  })
  if (!photo || photo.profile.userId !== userId) throw notFound('Foto no encontrada')
  return photo
}

// Cuerpo: la imagen tal cual. La descripción va en ?caption=
const uploadPhoto = async (req, res) => {
  try {
    const profile = await findOwnProfile(req.user.id)
    const caption = captionSchema.parse(req.query.caption)
    const mimeType = validateImage(req.body)
    const { _count: count, _max: max } = await prisma.caregiverPhoto.aggregate({ where: { profileId: profile.id }, _count: true, _max: { position: true } })
    if (count >= MAX_PHOTOS) {
      return res.status(400).json({ error: `Puedes tener hasta ${MAX_PHOTOS} fotos. Elimina alguna para subir otra.` })
    }
    const photo = await prisma.caregiverPhoto.create({
      // Las nuevas van al final
      data: { profileId: profile.id, data: req.body, mimeType, caption, position: (max.position ?? -1) + 1 },
      select: photoSelect
    })
    res.status(201).json(toPhoto(photo))
  } catch (error) {
    handleError(res, error, error.status || 500)
  }
}

const updateCaption = async (req, res) => {
  try {
    await findOwnPhoto(req.params.photoId, req.user.id)
    const caption = captionSchema.parse(req.body?.caption)
    const photo = await prisma.caregiverPhoto.update({ where: { id: req.params.photoId }, data: { caption }, select: photoSelect })
    res.json(toPhoto(photo))
  } catch (error) {
    handleError(res, error, error.status || 500)
  }
}

const deletePhoto = async (req, res) => {
  try {
    await findOwnPhoto(req.params.photoId, req.user.id)
    await prisma.caregiverPhoto.delete({ where: { id: req.params.photoId } })
    res.status(204).end()
  } catch (error) {
    handleError(res, error, error.status || 500)
  }
}

// Cuerpo: { ids: [...] } con TODAS las fotos del cuidador, en el orden deseado
const reorderSchema = z.object({
  ids: z.array(z.string().uuid('Foto inválida'), { error: 'Envía el orden de las fotos' }).max(MAX_PHOTOS)
})

const reorderPhotos = async (req, res) => {
  try {
    const profile = await findOwnProfile(req.user.id)
    const { ids } = reorderSchema.parse(req.body || {})
    const current = await prisma.caregiverPhoto.findMany({ where: { profileId: profile.id }, select: { id: true } })
    const sameSet = ids.length === current.length && new Set(ids).size === ids.length && current.every(p => ids.includes(p.id))
    if (!sameSet) return res.status(400).json({ error: 'El orden no coincide con tus fotos. Recarga la página e inténtalo de nuevo.' })

    await prisma.$transaction(ids.map((id, position) => prisma.caregiverPhoto.update({ where: { id }, data: { position } })))
    const photos = await prisma.caregiverPhoto.findMany({ where: { profileId: profile.id }, select: photoSelect, orderBy: photoOrder })
    res.json(photos.map(toPhoto))
  } catch (error) {
    handleError(res, error, error.status || 500)
  }
}

const servePhoto = async (req, res) => {
  try {
    const photo = await prisma.caregiverPhoto.findUnique({
      where: { id: String(req.params.photoId) },
      select: { data: true, mimeType: true }
    })
    if (!photo) return res.status(404).json({ error: 'Foto no encontrada' })
    sendImage(res, photo)
  } catch (error) {
    handleError(res, error)
  }
}

module.exports = { MAX_PHOTOS, photoOrder, photosInclude, withPhotos, uploadPhoto, updateCaption, deletePhoto, reorderPhotos, servePhoto }
