const crypto = require('crypto')
const prisma = require('../config/db')
const { earliestStartDate } = require('../validations/booking.validation')
const { SERVICE_CITY } = require('../config/location')
const { TEST_CARDS, cardBrand } = require('../validations/payment.validation')
const { findBlockConflict } = require('./availability.service')
const { createEarning } = require('./wallet.service')

const PLATFORM_FEE_PERCENT = 0.15
const DAY_MS = 1000 * 60 * 60 * 24
const ACTIVE_STATUSES = ['PENDING', 'CONFIRMED', 'ACTIVE']

const speciesLabel = { DOG: 'perros', CAT: 'gatos', BIRD: 'aves', RABBIT: 'conejos', OTHER: 'otras mascotas' }

const bookingInclude = {
  pet: true,
  owner: {
    select: { fullName: true, avatarUrl: true, phone: true }
  },
  caregiver: {
    select: { fullName: true, avatarUrl: true, phone: true, caregiverProfile: { select: { id: true, city: true, locality: true } } }
  },
  review: {
    select: { id: true, rating: true, reviewerId: true }
  },
  payment: {
    select: { status: true, amount: true, refundedAmount: true, cardBrand: true, cardLast4: true, gatewayRef: true, paidAt: true, voidedAt: true }
  }
}

const isPaid = (booking) => booking.payment?.status === 'APPROVED'

// Reclamo del dueño (services/claim.service.js): lo que ven los dos participantes
const claimSelect = {
  id: true, bookingId: true, ownerId: true, caregiverId: true, reason: true, description: true, requestedAmount: true, status: true,
  negotiationEndsAt: true, escalationEndsAt: true, refundAmount: true, resolvedAt: true, createdAt: true,
  escalatedAt: true, ownerPercent: true, resolution: true
}

// Hasta cuándo puede reclamar el dueño (null = ya no puede): reserva finalizada y pagada, sin reclamo,
// con la ganancia del cuidador aún retenida. booking trae payment, earning y claim.
const claimDeadline = (booking) => {
  const { payment, earning, claim } = booking
  if (booking.status !== 'COMPLETED' || claim || !earning || earning.releasedAt) return null
  if (payment?.status !== 'APPROVED' || payment.refundedAmount >= payment.amount) return null
  return earning.availableAt > new Date() ? earning.availableAt : null
}

// Bloquea la fila de la reserva hasta el fin de la transacción: pagar y cancelar
// no pueden cruzarse (p. ej. cobrar una reserva que se está cancelando)
const lockBooking = (tx, bookingId) =>
  tx.$queryRaw`SELECT id FROM bookings WHERE id = ${bookingId} FOR UPDATE`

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

  // Días que el cuidador bloqueó en su calendario
  if (await findBlockConflict(caregiver.id, startDate, endDate)) {
    throw new Error('El cuidador no está disponible en algunas de esas fechas')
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

// Reservas que vencieron sin avanzar al pasar la fecha de inicio:
// solicitudes que el cuidador no respondió y reservas confirmadas que el dueño no pagó
const expireStale = async (where) => {
  const stale = { ...where, startDate: { lt: new Date(earliestStartDate()) } }
  await prisma.booking.updateMany({
    where: { ...stale, status: 'PENDING' },
    data: {
      status: 'CANCELLED',
      cancellationReason: 'Expirada: el cuidador no respondió antes de la fecha de inicio'
    }
  })
  await prisma.booking.updateMany({
    where: {
      ...stale,
      status: 'CONFIRMED',
      OR: [{ payment: { is: null } }, { payment: { status: { not: 'APPROVED' } } }]
    },
    data: {
      status: 'CANCELLED',
      cancellationReason: 'Expirada: el pago no se realizó antes de la fecha de inicio'
    }
  })
}

const getMyBookings = async (userId, role) => {
  const where = role === 'OWNER'
    ? { ownerId: userId }
    : { caregiverId: userId }

  await expireStale(where)

  const bookings = await prisma.booking.findMany({
    where,
    include: {
      ...bookingInclude,
      // Cada uno ve solo el estado de su propio reporte, nunca los que hicieron sobre él (report.service.js)
      reports: { where: { reporterId: userId }, select: { id: true, status: true, createdAt: true } },
      // El reclamo sí lo ven los dos
      claim: { select: claimSelect },
      // Solo para calcular claimDeadline (no se devuelve: es la ganancia del cuidador)
      earning: { select: { availableAt: true, releasedAt: true } }
    },
    orderBy: { createdAt: 'desc' }
  })
  return bookings.map(({ earning, ...b }) => ({ ...b, claimDeadline: role === 'OWNER' ? claimDeadline({ ...b, earning }) : null }))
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
    where: { id: bookingId },
    include: { payment: true }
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

  if (!isPaid(booking)) {
    throw new Error('El dueño aún no ha pagado esta reserva')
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

  if (!isPaid(booking)) {
    throw new Error('El dueño aún no ha pagado esta reserva')
  }

  // La ganancia del cuidador nace al finalizar (services/wallet.service.js). Con la reserva bloqueada:
  // dos clics seguidos no crean dos ganancias.
  return prisma.$transaction(async (tx) => {
    await lockBooking(tx, bookingId)
    const current = await tx.booking.findUnique({ where: { id: bookingId }, select: { status: true } })
    if (current.status === 'COMPLETED') throw new Error('Esta reserva ya está finalizada')
    const completedAt = new Date()
    const updated = await tx.booking.update({
      where: { id: bookingId },
      data: { status: 'COMPLETED', completedAt },
      include: bookingInclude
    })
    await createEarning(tx, updated, completedAt)
    return updated
  })
}

// Cierre automático: una reserva en curso cuyo cuidador no pulsó "Finalizar cuidado" se finaliza sola
// AUTO_COMPLETE_DAYS días después de la fecha de entrega, para que su ganancia nazca (wallet.service.js)
// y el dueño pueda dejar su reseña. Queda autoCompleted = true. Devuelve las reservas cerradas.
// Lo llama services/bookingAutoComplete.service.js (al arrancar y cada hora), que además avisa.
const AUTO_COMPLETE_DAYS = 2
// Las fechas de reserva son medianoche UTC del día elegido; en Bogotá (UTC-5) ese día empieza 5 h después.
// Los plazos se cumplen a la medianoche de Bogotá, la que se le anuncia al usuario ("se finalizará sola el 17").
const BOGOTA_OFFSET_MS = 5 * 60 * 60 * 1000
const deadlineCutoff = () => new Date(Date.now() - AUTO_COMPLETE_DAYS * DAY_MS - BOGOTA_OFFSET_MS)
const autoCompleteOverdue = async () => {
  const due = await prisma.booking.findMany({
    where: { status: 'ACTIVE', endDate: { lte: deadlineCutoff() } },
    select: { id: true }
  })
  const closed = []
  for (const { id } of due) {
    const booking = await prisma.$transaction(async (tx) => {
      await lockBooking(tx, id)
      const current = await tx.booking.findUnique({ where: { id }, include: { payment: true } })
      // Pudo finalizarla el cuidador mientras tanto
      if (current.status !== 'ACTIVE' || !isPaid(current)) return null
      const completedAt = new Date()
      const updated = await tx.booking.update({
        where: { id },
        data: { status: 'COMPLETED', completedAt, autoCompleted: true },
        include: bookingInclude
      })
      await createEarning(tx, updated, completedAt)
      return updated
    })
    if (booking) closed.push(booking)
  }
  return closed
}

// Reembolso automático: si el dueño pagó y el cuidador nunca pulsó "Iniciar cuidado", para PetStay el
// cuidado no consta. AUTO_COMPLETE_DAYS días después de la entrega se cancela con reembolso completo al
// dueño y el cuidador no recibe nada (regla definitiva: registrar el inicio es responsabilidad del cuidador).
// Antes, un día después de la fecha de llegada, se le recuerda una vez (dueStartReminders).
const NOT_STARTED_REASON = 'Reembolsada automáticamente: el cuidador no inició el cuidado en la app'
const paidConfirmed = { status: 'CONFIRMED', payment: { is: { status: 'APPROVED' } } }

const refundNotStarted = async () => {
  const due = await prisma.booking.findMany({
    where: { ...paidConfirmed, endDate: { lte: deadlineCutoff() } },
    select: { id: true }
  })
  const refunded = []
  for (const { id } of due) {
    const booking = await prisma.$transaction(async (tx) => {
      await lockBooking(tx, id)
      const current = await tx.booking.findUnique({ where: { id }, include: { payment: true } })
      // Pudo iniciarlo el cuidador (o cancelarla alguien) mientras tanto
      if (current.status !== 'CONFIRMED' || !isPaid(current)) return null
      return (await cancelLockedBooking(tx, current, NOT_STARTED_REASON)).booking
    })
    if (booking) refunded.push(booking)
  }
  return refunded
}

// Reservas pagadas cuya llegada fue hace más de un día y siguen sin iniciar: se marca el recordatorio
// (una sola vez, con updateMany condicionado) y se devuelven para avisar al cuidador
const dueStartReminders = async () => {
  const due = await prisma.booking.findMany({
    where: {
      ...paidConfirmed,
      startReminderSentAt: null,
      startDate: { lte: new Date(Date.now() - DAY_MS - BOGOTA_OFFSET_MS) },
      endDate: { gt: deadlineCutoff() }
    },
    select: { id: true, endDate: true }
  })
  const marked = []
  for (const b of due) {
    const { count } = await prisma.booking.updateMany({ where: { id: b.id, startReminderSentAt: null }, data: { startReminderSentAt: new Date() } })
    if (count) marked.push(b)
  }
  return marked
}

// Cancela dentro de una transacción una reserva pendiente o confirmada (ya bloqueada y leída con su pago).
// Si estaba pagada, el pago se anula (reembolso simulado).
const cancelLockedBooking = async (tx, booking, reason) => {
  if (isPaid(booking)) {
    await tx.payment.update({
      where: { bookingId: booking.id },
      data: { status: 'VOIDED', voidedAt: new Date(), refundedAmount: booking.payment.amount }
    })
  }

  const cancelled = await tx.booking.update({
    where: { id: booking.id },
    data: {
      status: 'CANCELLED',
      cancellationReason: reason
    },
    include: bookingInclude
  })
  // Para los avisos: rechazo (pendiente) vs. cancelación, y si hubo reembolso
  return { booking: cancelled, previousStatus: booking.status, refunded: isPaid(booking) }
}

const cancelBooking = (bookingId, userId, reason) => prisma.$transaction(async (tx) => {
  await lockBooking(tx, bookingId)
  const booking = await tx.booking.findUnique({
    where: { id: bookingId },
    include: { payment: true }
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

  return cancelLockedBooking(tx, booking, reason)
})

// Al suspender a un cuidador: cancela sus reservas pendientes y confirmadas (con reembolso si estaban pagadas).
// Las que están en curso siguen: la mascota ya está con él y debe entregarla.
const cancelCaregiverBookings = async (tx, caregiverId, reason) => {
  const ids = await tx.booking.findMany({
    where: { caregiverId, status: { in: ['PENDING', 'CONFIRMED'] } },
    select: { id: true }
  })
  const results = []
  for (const { id } of ids) {
    await lockBooking(tx, id)
    const booking = await tx.booking.findUnique({ where: { id }, include: { payment: true } })
    // Pudo cambiar de estado mientras tanto (p. ej. el dueño la canceló)
    if (['PENDING', 'CONFIRMED'].includes(booking.status)) results.push(await cancelLockedBooking(tx, booking, reason))
  }
  return results
}

// Pago de prueba (pasarela simulada): el dueño paga una reserva confirmada antes de la fecha de inicio.
// TEST_CARDS.DECLINED simula un rechazo; cualquier otra tarjeta válida se aprueba.
// Un rechazo también se guarda (el dueño puede reintentar). Devuelve { booking, approved }.
const payBooking = (bookingId, ownerId, card) => prisma.$transaction(async (tx) => {
  await lockBooking(tx, bookingId)
  const booking = await tx.booking.findUnique({
    where: { id: bookingId },
    include: { payment: true }
  })

  if (!booking) {
    throw new Error('Reserva no encontrada')
  }

  if (booking.ownerId !== ownerId) {
    throw new Error('No tienes permiso para pagar esta reserva')
  }

  if (isPaid(booking)) {
    throw new Error('Esta reserva ya está pagada')
  }

  if (booking.status !== 'CONFIRMED') {
    throw new Error('Solo se pueden pagar reservas confirmadas por el cuidador')
  }

  if (booking.startDate.getTime() < earliestStartDate()) {
    throw new Error('El plazo para pagar venció: la fecha de inicio ya pasó')
  }

  const approved = card.cardNumber !== TEST_CARDS.DECLINED
  const data = {
    amount: booking.totalPrice,
    currency: 'COP',
    gateway: 'simulado',
    gatewayRef: `SIM-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    status: approved ? 'APPROVED' : 'DECLINED',
    cardBrand: cardBrand(card.cardNumber),
    cardLast4: card.cardNumber.slice(-4),
    paidAt: approved ? new Date() : null,
    voidedAt: null
  }

  await tx.payment.upsert({
    where: { bookingId },
    create: { bookingId, ...data },
    update: data
  })

  return {
    approved,
    booking: await tx.booking.findUnique({ where: { id: bookingId }, include: bookingInclude })
  }
})

module.exports = {
  createBooking,
  getMyBookings,
  confirmBooking,
  startBooking,
  completeBooking,
  cancelBooking,
  cancelCaregiverBookings,
  payBooking,
  autoCompleteOverdue,
  claimDeadline,
  claimSelect,
  PLATFORM_FEE_PERCENT,
  refundNotStarted,
  dueStartReminders,
  AUTO_COMPLETE_DAYS,
  NOT_STARTED_REASON
}
