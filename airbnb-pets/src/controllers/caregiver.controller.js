const prisma = require('../config/db')
const { createCaregiverProfileSchema, updateCaregiverProfileSchema, submitProfileSchema } = require('../validations/caregiver.validation')
const { SERVICE_CITY } = require('../config/location')
const { handleError } = require('../utils/errors')
const { photosInclude, withPhotos } = require('./caregiverPhoto.controller')
const { SHOW_PRIVATE_PROFILE } = require('../config/privateFields')
const { notifyAdminsNewApplication } = require('../services/notification.service')
const { emitToAdmins } = require('../socket')
const { assertEditable, canEditIdentity, getOwnProfile, missingRequirements } = require('../services/caregiverRequirements.service')
const { recordDecision } = require('../services/caregiverHistory.service')
const { unavailableDays } = require('../services/availability.service')

const badRequest = (message, fields) => Object.assign(new Error(message), { status: 400, fields })

// El teléfono se guarda en la cuenta; el resto, en el perfil
const splitPhone = ({ phone, ...data }) => [phone, data]

// Crea el perfil como borrador: no se revisa hasta que el cuidador lo envíe (submitProfile)
const createProfile = async (req, res) => {
  try {
    const [phone, data] = splitPhone(createCaregiverProfileSchema.parse(req.body))

    const existing = await prisma.caregiverProfile.findUnique({
      where: { userId: req.user.id }
    })

    if (existing) {
      return res.status(400).json({ error: 'Ya tienes un perfil de cuidador' })
    }

    const profile = await prisma.$transaction(async (tx) => {
      if (phone) await tx.user.update({ where: { id: req.user.id }, data: { phone } })
      await tx.caregiverProfile.create({
        data: { ...data, city: SERVICE_CITY, userId: req.user.id, isApproved: false }
      })
      return getOwnProfile(req.user.id, tx)
    })

    res.status(201).json(profile)
  } catch (error) {
    handleError(res, error, error.status || 500)
  }
}

const updateProfile = async (req, res) => {
  try {
    const [phone, data] = splitPhone(updateCaregiverProfileSchema.parse(req.body))

    const existing = await prisma.caregiverProfile.findUnique({
      where: { userId: req.user.id },
      omit: SHOW_PRIVATE_PROFILE
    })

    if (!existing) {
      return res.status(404).json({ error: 'Aún no tienes un perfil de cuidador' })
    }

    // Los datos de identidad ya enviados no cambian mientras está en revisión o aprobado
    const identityChanged = ['documentType', 'documentNumber'].some(f => data[f] !== undefined && data[f] !== existing[f])
    if (identityChanged && !canEditIdentity(existing)) {
      throw badRequest('Tu documento de identidad ya fue enviado y no se puede cambiar.')
    }
    const documentType = data.documentType ?? existing.documentType
    const documentNumber = data.documentNumber ?? existing.documentNumber
    if (documentType === 'CC' && documentNumber && !/^\d{6,10}$/.test(documentNumber)) {
      throw badRequest('La cédula de ciudadanía debe tener entre 6 y 10 dígitos', { documentNumber: 'La cédula de ciudadanía debe tener entre 6 y 10 dígitos' })
    }

    // Editar no cambia el estado: un perfil rechazado se reenvía con submitProfile
    const profile = await prisma.$transaction(async (tx) => {
      if (phone) await tx.user.update({ where: { id: req.user.id }, data: { phone } })
      await tx.caregiverProfile.update({
        where: { userId: req.user.id },
        data: { ...data, city: SERVICE_CITY }
      })
      return getOwnProfile(req.user.id, tx)
    })

    res.json(profile)
  } catch (error) {
    handleError(res, error, error.status || 500)
  }
}

// Envía el perfil a revisión (desde borrador o rechazado) si cumple todos los requisitos
const submitProfile = async (req, res) => {
  try {
    submitProfileSchema.parse(req.body || {})

    const [profile, user] = await Promise.all([
      getOwnProfile(req.user.id),
      prisma.user.findUnique({ where: { id: req.user.id }, select: { phone: true } })
    ])
    if (!profile) return res.status(404).json({ error: 'Primero crea tu perfil de cuidador' })
    assertEditable(profile)

    const missing = missingRequirements(profile, user)
    if (missing.length) {
      return res.status(400).json({ error: `Antes de enviar tu solicitud te falta: ${missing.join(', ').toLowerCase()}.`, missing })
    }

    const now = new Date()
    await prisma.$transaction([
      prisma.caregiverProfile.update({
        where: { id: profile.id },
        data: { submittedAt: now, dataConsentAt: now, rejectedAt: null, rejectionReason: null, rejectionIssues: [], documentsPurgedAt: null }
      }),
      recordDecision(prisma, { profileId: profile.id, action: profile.rejectedAt ? 'RESUBMITTED' : 'SUBMITTED', actorId: req.user.id })
    ])

    res.json(await getOwnProfile(req.user.id))
    // Avisar a los administradores (en tiempo real y por correo)
    emitToAdmins('caregiver_submitted', { profileId: profile.id })
    notifyAdminsNewApplication(profile.id, { resubmitted: !!profile.rejectedAt })
  } catch (error) {
    handleError(res, error, error.status || 500)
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
            fullName: true, avatarUrl: true
          }
        },
        // Para mostrar cuántas fotos tiene en la tarjeta
        _count: { select: { photos: true } }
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
            fullName: true, avatarUrl: true,
            createdAt: true
          }
        },
        ...photosInclude
      }
    })

    if (!caregiver || !caregiver.isApproved || caregiver.city !== SERVICE_CITY) {
      return res.status(404).json({ error: 'Cuidador no encontrado' })
    }

    // Días no disponibles para el calendario de la reserva
    res.json({ ...withPhotos(caregiver), unavailableDays: await unavailableDays(caregiver) })
  } catch (error) {
    handleError(res, error)
  }
}

module.exports = {
  createProfile,
  updateProfile,
  submitProfile,
  getCaregivers,
  getCaregiverById
}
