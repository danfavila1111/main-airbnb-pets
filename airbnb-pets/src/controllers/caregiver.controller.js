const prisma = require('../config/db')
const { createCaregiverProfileSchema, updateCaregiverProfileSchema } = require('../validations/caregiver.validation')
const { handleError } = require('../utils/errors')

const normalize = (text) => String(text).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

const createProfile = async (req, res) => {
  try {
    const data = createCaregiverProfileSchema.parse(req.body)

    const existing = await prisma.caregiverProfile.findUnique({
      where: { userId: req.user.id }
    })

    if (existing) {
      return res.status(400).json({ error: 'Ya tienes un perfil de cuidador' })
    }

    // TODO: cuando exista el panel de administración, crear con isApproved: false
    const profile = await prisma.caregiverProfile.create({
      data: {
        ...data,
        userId: req.user.id,
        isApproved: true
      }
    })

    res.status(201).json(profile)
  } catch (error) {
    handleError(res, error)
  }
}

const updateProfile = async (req, res) => {
  try {
    const data = updateCaregiverProfileSchema.parse(req.body)

    const existing = await prisma.caregiverProfile.findUnique({
      where: { userId: req.user.id }
    })

    if (!existing) {
      return res.status(404).json({ error: 'Aún no tienes un perfil de cuidador' })
    }

    const profile = await prisma.caregiverProfile.update({
      where: { userId: req.user.id },
      data
    })

    res.json(profile)
  } catch (error) {
    handleError(res, error)
  }
}

const getCaregivers = async (req, res) => {
  try {
    const { city, petType, minRating, maxPrice } = req.query

    const where = {
      isApproved: true,
      user: { isActive: true }
    }

    if (petType) {
      where.acceptedPetTypes = {
        has: String(petType).toUpperCase()
      }
    }

    if (minRating && !Number.isNaN(parseFloat(minRating))) {
      where.ratingAvg = {
        gte: parseFloat(minRating)
      }
    }

    if (maxPrice && !Number.isNaN(parseFloat(maxPrice))) {
      where.pricePerNight = {
        lte: parseFloat(maxPrice)
      }
    }

    const caregivers = await prisma.caregiverProfile.findMany({
      where,
      include: {
        user: {
          select: {
            fullName: true
          }
        }
      },
      orderBy: [
        { ratingAvg: 'desc' },
        { createdAt: 'desc' }
      ]
    })

    // Filtro de ciudad sin distinguir tildes ni mayúsculas ("Bogota" = "Bogotá")
    const wanted = city ? normalize(city) : null
    res.json(wanted ? caregivers.filter(c => normalize(c.city).includes(wanted)) : caregivers)
  } catch (error) {
    handleError(res, error)
  }
}

const getCaregiverById = async (req, res) => {
  try {
    const { id } = req.params

    const caregiver = await prisma.caregiverProfile.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            fullName: true,
            createdAt: true
          }
        }
      }
    })

    if (!caregiver || !caregiver.isApproved) {
      return res.status(404).json({ error: 'Cuidador no encontrado' })
    }

    res.json(caregiver)
  } catch (error) {
    handleError(res, error)
  }
}

module.exports = {
  createProfile,
  updateProfile,
  getCaregivers,
  getCaregiverById
}
