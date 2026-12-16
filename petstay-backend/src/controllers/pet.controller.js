const prisma = require('../config/db')
const { createPetSchema, updatePetSchema } = require('../validations/pet.validation')
const { handleError } = require('../utils/errors')

const createPet = async (req, res) => {
  try {
    const data = createPetSchema.parse(req.body)

    const pet = await prisma.pet.create({
      data: {
        ...data,
        ownerId: req.user.id
      }
    })

    res.status(201).json(pet)
  } catch (error) {
    handleError(res, error)
  }
}

const getMyPets = async (req, res) => {
  try {
    const pets = await prisma.pet.findMany({
      where: {
        ownerId: req.user.id,
        isActive: true
      },
      orderBy: { createdAt: 'asc' }
    })

    res.json(pets)
  } catch (error) {
    handleError(res, error)
  }
}

const updatePet = async (req, res) => {
  try {
    const { id } = req.params
    const data = updatePetSchema.parse(req.body)

    const pet = await prisma.pet.findUnique({
      where: { id }
    })

    if (!pet || pet.ownerId !== req.user.id || !pet.isActive) {
      return res.status(404).json({ error: 'Mascota no encontrada' })
    }

    const updated = await prisma.pet.update({
      where: { id },
      data
    })

    res.json(updated)
  } catch (error) {
    handleError(res, error)
  }
}

const deletePet = async (req, res) => {
  try {
    const { id } = req.params

    const pet = await prisma.pet.findUnique({
      where: { id }
    })

    if (!pet || pet.ownerId !== req.user.id || !pet.isActive) {
      return res.status(404).json({ error: 'Mascota no encontrada' })
    }

    // No se puede eliminar una mascota con reservas en curso
    const activeBooking = await prisma.booking.findFirst({
      where: { petId: id, status: { in: ['PENDING', 'CONFIRMED', 'ACTIVE'] } }
    })

    if (activeBooking) {
      return res.status(400).json({ error: 'No puedes eliminar una mascota con reservas pendientes o activas' })
    }

    await prisma.pet.update({
      where: { id },
      data: { isActive: false }
    })

    res.json({ message: 'Mascota eliminada correctamente' })
  } catch (error) {
    handleError(res, error)
  }
}

module.exports = {
  createPet,
  getMyPets,
  updatePet,
  deletePet
}
