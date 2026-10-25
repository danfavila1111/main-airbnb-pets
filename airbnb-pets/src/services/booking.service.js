const prisma = require('../config/db')
const { earliestStartDate } = require('../validations/booking.validation')
const { SERVICE_CITY } = require('../config/location')

const PLATFORM_FEE_PERCENT = 0.15
const DAY_MS = 1000 * 60 * 60 * 24
const ACTIVE_STATUSES = ['PENDING', 'CONFIRMED', 'ACTIVE']

const speciesLabel = { DOG: 'perros', CAT: 'gatos', BIRD: 'aves', RABBIT: 'conejos', OTHER: 'otras mascotas' }

const bookingInclude = {
  pet: true,
  owner: {
    select: { fullName: true, phone: true }
  },
  caregiver: {
    select: { fullName: true, phone: true, caregiverProfile: { select: { id: true, city: true, locality: true } } }
  },
  review: {
    select: { id: true, rating: true, reviewerId: true }
  }
}

const createBooking = async ({ ownerId, caregiverId, petId, startDate, endDate }) => {
  if (ownerId === caregiverId) {
    throw new Error('No puedes reservar contigo mismo')
  }

  // Verificar que el cuidador existe y está aprobado
  const caregiver = await prisma.caregiverProfile.findUnique({
    where: { userId: caregiverId }
  })

  if (!caregiver || !caregiver.isApproved || caregiver.city !== SERVICE_CITY) {
    throw new Error('Cuidador no disponible')
  }

  // Verificar que la mascota pertenece al owner
  const pet = await prisma.pet.findUnique({
    where: { id: petId }
  })

  if (!pet || pet.ownerId !== ownerId || !pet.isActive) {
    throw new Error('Mascota no encontrada')
  }

  // Verificar que el cuidador acepta ese tipo de mascota
  if (!caregiver.acceptedPetTypes.includes(pet.species)) {
    throw new Error(`Este cuidador no acepta ${speciesLabel[pet.species]}`)
  }

  // La misma mascota no puede tener dos reservas que se crucen
  const petConflict = await prisma.booking.findFirst({
    where: {
      petId,
      status: { in: ACTIVE_STATUSES },
      startDate: { lt: endDate },
      endDate: { gt: startDate }
    }
  })

  if (petConflict) {
    throw new Error(`${pet.name} ya tiene una reserva en esas fechas`)
  }

  // Disponibilidad: el cuidador atiende hasta maxPets mascotas a la vez
  const overlapping = await prisma.booking.count({
    where: {
      caregiverId,
      status: { in: ACTIVE_STATUSES },
      startDate: { lt: endDate },
      endDate: { gt: startDate }
    }
  })

  if (overlapping >= caregiver.maxPets) {
    throw new Error('El cuidador no tiene cupo disponible en esas fechas')
  }

  // Calcular precio con la tarifa del cuidador
  const nights = Math.max(1, Math.ceil((endDate - startDate) / DAY_MS))
  const totalPrice = nights * caregiver.pricePerNight
  const platformFee = Math.round(totalPrice * PLATFORM_FEE_PERCENT)

  return prisma.booking.create({
    data: {
      ownerId,
      caregiverId,
      petId,
      startDate,
      endDate,
      totalPrice,
      platformFee
    },
    include: bookingInclude
  })
}

// Solicitudes que el cuidador no respondió antes de la fecha de inicio
const expireStalePending = (where) => prisma.booking.updateMany({
  where: {
    ...where,
    status: 'PENDING',
    startDate: { lt: new Date(earliestStartDate()) }
  },
  data: {
    status: 'CANCELLED',
    cancellationReason: 'Expirada: el cuidador no respondió antes de la fecha de inicio'
  }
})

const getMyBookings = async (userId, role) => {
  const where = role === 'OWNER'
    ? { ownerId: userId }
    : { caregiverId: userId }

  await expireStalePending(where)

  return prisma.booking.findMany({
    where,
    include: bookingInclude,
    orderBy: { createdAt: 'desc' }
  })
}

const confirmBooking = async (bookingId, caregiverId) => {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId }
  })

  if (!booking) {
    throw new Error('Reserva no encontrada')
  }

  if (booking.caregiverId !== caregiverId) {
    throw new Error('No tienes permiso para confirmar esta reserva')
  }

  if (booking.status !== 'PENDING') {
    throw new Error('Solo se pueden confirmar reservas pendientes')
  }

  if (booking.startDate.getTime() < earliestStartDate()) {
    throw new Error('Esta solicitud ya expiró: la fecha de inicio pasó')
  }

  return prisma.booking.update({
    where: { id: bookingId },
    data: { status: 'CONFIRMED' },
    include: bookingInclude
  })
}

// Busca la reserva y verifica que pertenezca al cuidador
const findCaregiverBooking = async (bookingId, caregiverId) => {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId }
  })

  if (!booking) {
    throw new Error('Reserva no encontrada')
  }

  if (booking.caregiverId !== caregiverId) {
    throw new Error('No tienes permiso para modificar esta reserva')
  }

  return booking
}

// CONFIRMED -> ACTIVE: el cuidador recibe a la mascota (desde el día de inicio)
const startBooking = async (bookingId, caregiverId) => {
  const booking = await findCaregiverBooking(bookingId, caregiverId)

  if (booking.status !== 'CONFIRMED') {
    throw new Error('Solo se pueden iniciar reservas confirmadas')
  }

  if (booking.startDate.getTime() > Date.now()) {
    throw new Error('Podrás iniciar el cuidado a partir de la fecha de llegada')
  }

  return prisma.booking.update({
    where: { id: bookingId },
    data: { status: 'ACTIVE' },
    include: bookingInclude
  })
}

// ACTIVE -> COMPLETED: el cuidador entrega la mascota.
// También se acepta desde CONFIRMED si ya pasó la fecha de inicio (olvidó marcar el inicio).
const completeBooking = async (bookingId, caregiverId) => {
  const booking = await findCaregiverBooking(bookingId, caregiverId)

  const startedConfirmed = booking.status === 'CONFIRMED' && booking.startDate.getTime() <= Date.now()
  if (booking.status !== 'ACTIVE' && !startedConfirmed) {
    throw new Error('Solo se pueden finalizar reservas en curso')
  }

  return prisma.booking.update({
    where: { id: bookingId },
    data: { status: 'COMPLETED' },
    include: bookingInclude
  })
}

const cancelBooking = async (bookingId, userId, reason) => {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId }
  })

  if (!booking) {
    throw new Error('Reserva no encontrada')
  }

  if (booking.ownerId !== userId && booking.caregiverId !== userId) {
    throw new Error('No tienes permiso para cancelar esta reserva')
  }

  if (!['PENDING', 'CONFIRMED'].includes(booking.status)) {
    throw new Error('Esta reserva no se puede cancelar')
  }

  return prisma.booking.update({
    where: { id: bookingId },
    data: {
      status: 'CANCELLED',
      cancellationReason: reason
    },
    include: bookingInclude
  })
}

module.exports = {
  createBooking,
  getMyBookings,
  confirmBooking,
  startBooking,
  completeBooking,
  cancelBooking
}
