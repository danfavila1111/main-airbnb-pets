const prisma = require('../config/db')
const { createCaregiverProfileSchema, updateCaregiverProfileSchema } = require('../validations/caregiver.validation')
const { SERVICE_CITY } = require('../config/location')
const { handleError } = require('../utils/errors')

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
        city: SERVICE_CITY,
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
      data: { ...data, city: SERVICE_CITY }
    })

    res.json(profile)
  } catch (error) {
    handleError(res, error)
  }
}

const getCaregivers = async (req, res) => {
  try {
    const { locality, petType, minRating, maxPrice } = req.query

    // Solo cuidadores de Bogotá, aprobados y con cuenta activa
    const where = {
      city: SERVICE_CITY,
      isApproved: true,
      user: { isActive: true }
    }

    if (locality) {
      where.locality = String(locality)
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

    res.json(caregivers)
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

    if (!caregiver || !caregiver.isApproved || caregiver.city !== SERVICE_CITY) {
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
