const prisma = require('../config/db')
const { handleError } = require('../utils/errors')
const { validateImage, sendImage } = require('../utils/image')

// Fotos de mascotas: solo el dueño puede cambiarlas; verlas es público (la URL lleva el id de la
// mascota, que no se puede adivinar) para mostrarlas al cuidador en reservas y mensajes.

// La mascota debe ser del usuario y estar activa
const findOwnPet = async (petId, userId) => {
  const pet = await prisma.pet.findUnique({ where: { id: String(petId) } })
  if (!pet || pet.ownerId !== userId || !pet.isActive) {
    const error = new Error('Mascota no encontrada')
    error.status = 404
    throw error
  }
  return pet
}

const uploadPetPhoto = async (req, res) => {
  try {
    const pet = await findOwnPet(req.params.id, req.user.id)
    const mimeType = validateImage(req.body)
    const [, updated] = await prisma.$transaction([
      prisma.petPhoto.upsert({
        where: { petId: pet.id },
        create: { petId: pet.id, data: req.body, mimeType },
        update: { data: req.body, mimeType }
      }),
      prisma.pet.update({ where: { id: pet.id }, data: { photoUrl: `/api/pets/${pet.id}/photo?v=${Date.now()}` } })
    ])
    res.json(updated)
  } catch (error) {
    handleError(res, error, error.status || 500)
  }
}

const removePetPhoto = async (req, res) => {
  try {
    const pet = await findOwnPet(req.params.id, req.user.id)
    const [, updated] = await prisma.$transaction([
      prisma.petPhoto.deleteMany({ where: { petId: pet.id } }),
      prisma.pet.update({ where: { id: pet.id }, data: { photoUrl: null } })
    ])
    res.json(updated)
  } catch (error) {
    handleError(res, error, error.status || 500)
  }
}

const servePetPhoto = async (req, res) => {
  try {
    const photo = await prisma.petPhoto.findUnique({ where: { petId: String(req.params.id) } })
    if (!photo) return res.status(404).json({ error: 'Sin foto' })
    sendImage(res, photo)
  } catch (error) {
    handleError(res, error)
  }
}

module.exports = { uploadPetPhoto, removePetPhoto, servePetPhoto }
