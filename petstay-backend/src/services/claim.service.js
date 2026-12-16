const prisma = require('../config/db')
const { PLATFORM_FEE_PERCENT, claimDeadline, claimSelect } = require('./booking.service')

// Reclamos del dueño sobre una reserva finalizada (dinero en disputa). Ver el modelo Claim en schema.prisma.
// - Solo el dueño, sobre una reserva COMPLETED y pagada, mientras la ganancia del cuidador sigue retenida
//   (wallet.service.js: HOLD_DAYS) y sin un reclamo previo. Pide un reembolso (hasta lo que pagó).
// - Lo ven los dos (a diferencia de los reportes), congela la ganancia y reabre el chat (message.service.js).
// - NEGOTIATION_HOURS para arreglarse: el dueño lo retira (WITHDRAWN, sin reembolso) o el cuidador acepta
//   el reembolso pedido (ACCEPTED, se ejecuta en el acto con refundToOwner).
// - Si no se arreglan, pasadas las 72 h el dueño lo escala a PetStay (escalateClaim, con al menos una foto
//   suya en el chat como prueba); si no lo hace antes de escalationEndsAt (+ESCALATION_HOURS), se cierra
//   solo a favor del cuidador (EXPIRED: expireClaims, cada hora).
// - Escalado (ESCALATED), el admin ve el chat (solo en estos casos: getClaimForAdmin) y decide qué % de lo
//   pagado vuelve al dueño (decideClaim → DECIDED). Nunca bloquea cuentas: eso va por reportes.
const NEGOTIATION_HOURS = 72
const ESCALATION_HOURS = 48
const HOUR_MS = 60 * 60 * 1000
const ACTIVE_CLAIM = ['OPEN', 'ESCALATED']

const withStatus = (message, status) => Object.assign(new Error(message), { status })
const lockBooking = (tx, id) => tx.$queryRaw`SELECT id FROM bookings WHERE id = ${id} FOR UPDATE`


const openClaim = (ownerId, { bookingId, reason, description, requestedAmount }) => prisma.$transaction(async (tx) => {
  await lockBooking(tx, bookingId)
  const booking = await tx.booking.findUnique({ where: { id: bookingId }, include: { payment: true, earning: true, claim: true } })
  if (!booking || booking.ownerId !== ownerId) throw withStatus('Reserva no encontrada', 404)
  if (booking.claim) throw withStatus('Ya abriste un reclamo sobre esta reserva', 400)
  if (!claimDeadline(booking)) {
    throw withStatus('Solo puedes reclamar sobre una reserva finalizada y pagada, en los días siguientes a la entrega (mientras el pago del cuidador sigue retenido)', 400)
  }
  const max = booking.payment.amount - booking.payment.refundedAmount
  if (requestedAmount > max) {
    throw Object.assign(withStatus(`El reembolso no puede superar lo que pagaste (${Math.round(max).toLocaleString('es-CO')})`, 400), { fields: { requestedAmount: 'No puede superar lo que pagaste' } })
  }
  const now = Date.now()
  return tx.claim.create({
    data: {
      bookingId, ownerId, caregiverId: booking.caregiverId, reason, description, requestedAmount,
      negotiationEndsAt: new Date(now + NEGOTIATION_HOURS * HOUR_MS),
      escalationEndsAt: new Date(now + (NEGOTIATION_HOURS + ESCALATION_HOURS) * HOUR_MS)
    },
    select: claimSelect
  })
})

// Devuelve `amount` al dueño: la comisión se recalcula sobre lo que queda y la ganancia del cuidador baja.
// Todo el pago → se anula (VOIDED). Dentro de la transacción, con la reserva bloqueada.
const refundToOwner = async (tx, bookingId, amount) => {
  const booking = await tx.booking.findUnique({ where: { id: bookingId }, include: { payment: true } })
  const refunded = Math.min(booking.payment.amount, booking.payment.refundedAmount + amount)
  const kept = booking.payment.amount - refunded
  const platformFee = Math.round(kept * PLATFORM_FEE_PERCENT)
  await tx.payment.update({
    where: { bookingId },
    data: { refundedAmount: refunded, ...(kept === 0 && { status: 'VOIDED', voidedAt: new Date() }) }
  })
  await tx.booking.update({ where: { id: bookingId }, data: { platformFee } })
  await tx.caregiverEarning.updateMany({ where: { bookingId }, data: { amount: kept - platformFee } })
}

// El reclamo de este usuario (como dueño o cuidador) con la reserva bloqueada
const lockedClaim = async (tx, claimId, userId, role) => {
  const claim = await tx.claim.findUnique({ where: { id: String(claimId) } })
  if (!claim || claim[role === 'OWNER' ? 'ownerId' : 'caregiverId'] !== userId) throw withStatus('Reclamo no encontrado', 404)
  await lockBooking(tx, claim.bookingId)
  return tx.claim.findUnique({ where: { id: claim.id } })
}

const closeClaim = (tx, id, status, refundAmount) => tx.claim.update({
  where: { id },
  data: { status, refundAmount, resolvedAt: new Date() },
  select: claimSelect
})

// El dueño lo retira (llegaron a un acuerdo o ya no quiere seguir): sin reembolso, el dinero sigue su curso
const withdrawClaim = (ownerId, claimId) => prisma.$transaction(async (tx) => {
  const claim = await lockedClaim(tx, claimId, ownerId, 'OWNER')
  if (!ACTIVE_CLAIM.includes(claim.status)) throw withStatus('Este reclamo ya está cerrado', 400)
  return closeClaim(tx, claim.id, 'WITHDRAWN', 0)
})

// El cuidador acepta el reembolso que pidió el dueño (solo mientras se negocia; escalado, decide el admin)
const acceptClaim = (caregiverId, claimId) => prisma.$transaction(async (tx) => {
  const claim = await lockedClaim(tx, claimId, caregiverId, 'CAREGIVER')
  if (claim.status !== 'OPEN') {
    throw withStatus(claim.status === 'ESCALATED' ? 'El reclamo ya está en manos de PetStay' : 'Este reclamo ya está cerrado', 400)
  }
  await refundToOwner(tx, claim.bookingId, claim.requestedAmount)
  return closeClaim(tx, claim.id, 'ACCEPTED', claim.requestedAmount)
})

// Abiertos que nadie escaló a tiempo: se cierran a favor del cuidador. Devuelve los cerrados.
const expireClaims = async () => {
  const due = await prisma.claim.findMany({ where: { status: 'OPEN', escalationEndsAt: { lte: new Date() } }, select: { id: true } })
  const closed = []
  for (const { id } of due) {
    const { count } = await prisma.claim.updateMany({ where: { id, status: 'OPEN' }, data: { status: 'EXPIRED', refundAmount: 0, resolvedAt: new Date() } })
    if (count) closed.push(await prisma.claim.findUnique({ where: { id }, select: claimSelect }))
  }
  return closed
}

// El dueño lleva el caso a PetStay: solo pasado el plazo para arreglarse y con al menos una foto suya en el chat
const escalateClaim = (ownerId, claimId) => prisma.$transaction(async (tx) => {
  const claim = await lockedClaim(tx, claimId, ownerId, 'OWNER')
  if (claim.status !== 'OPEN') throw withStatus(claim.status === 'ESCALATED' ? 'El reclamo ya está en manos de PetStay' : 'Este reclamo ya está cerrado', 400)
  const now = new Date()
  if (now < claim.negotiationEndsAt) throw withStatus('Primero tienen 72 horas para intentar arreglarlo en el chat', 400)
  if (now >= claim.escalationEndsAt) throw withStatus('Terminó el plazo para llevar el caso a PetStay', 400)
  const photos = await tx.message.count({ where: { bookingId: claim.bookingId, senderId: ownerId, photo: { isNot: null } } })
  if (!photos) throw withStatus('Envía al menos una foto en el chat como prueba antes de llevar el caso a PetStay', 400)
  return tx.claim.update({ where: { id: claim.id }, data: { status: 'ESCALATED', escalatedAt: now }, select: claimSelect })
})

// ---- Panel del administrador ----
const person = { select: { id: true, fullName: true, email: true, avatarUrl: true } }
const adminClaimInclude = {
  owner: person,
  caregiver: person,
  decidedBy: { select: { id: true, fullName: true } },
  booking: {
    select: {
      id: true, startDate: true, endDate: true, totalPrice: true, platformFee: true,
      pet: { select: { name: true, species: true, photoUrl: true } },
      payment: { select: { amount: true, refundedAmount: true, cardBrand: true, cardLast4: true } }
    }
  }
}

// status: 'escalated' (por decidir) | 'decided'. Solo los que llegaron a PetStay.
const listClaims = ({ status = 'escalated' } = {}) => prisma.claim.findMany({
  where: { status: status === 'decided' ? 'DECIDED' : 'ESCALATED' },
  include: adminClaimInclude,
  orderBy: status === 'decided' ? { resolvedAt: 'desc' } : { escalatedAt: 'asc' },
  take: status === 'decided' ? 50 : undefined
})

// El reclamo con la conversación completa: el admin solo puede leer el chat de reclamos escalados
const getClaimForAdmin = async (id) => {
  const claim = await prisma.claim.findUnique({ where: { id: String(id) }, include: adminClaimInclude })
  if (!claim || !claim.escalatedAt) throw withStatus('Reclamo no encontrado', 404)
  const messages = await prisma.message.findMany({
    where: { bookingId: claim.bookingId },
    select: { id: true, content: true, senderId: true, sentAt: true, photo: { select: { id: true } } },
    orderBy: { sentAt: 'asc' }
  })
  return { ...claim, messages }
}

const getClaimPhotoForAdmin = async (claimId, photoId) => {
  const photo = await prisma.messagePhoto.findUnique({
    where: { id: String(photoId) },
    select: { data: true, mimeType: true, message: { select: { booking: { select: { claim: { select: { id: true, escalatedAt: true } } } } } } }
  })
  const claim = photo?.message.booking.claim
  if (!claim || claim.id !== String(claimId) || !claim.escalatedAt) throw withStatus('Foto no encontrada', 404)
  return photo
}

// ownerPercent: % de lo pagado (lo que queda sin reembolsar) que vuelve al dueño
const decideClaim = (adminId, id, { ownerPercent, resolution }) => prisma.$transaction(async (tx) => {
  const found = await tx.claim.findUnique({ where: { id: String(id) } })
  if (!found) throw withStatus('Reclamo no encontrado', 404)
  await lockBooking(tx, found.bookingId)
  const claim = await tx.claim.findUnique({ where: { id: found.id } })
  if (claim.status !== 'ESCALATED') throw withStatus('Este reclamo no está esperando una decisión', 400)
  const payment = await tx.payment.findUnique({ where: { bookingId: claim.bookingId } })
  const refund = Math.round((payment.amount - payment.refundedAmount) * ownerPercent / 100)
  if (refund > 0) await refundToOwner(tx, claim.bookingId, refund)
  await tx.claim.update({
    where: { id: claim.id },
    data: { status: 'DECIDED', refundAmount: refund, ownerPercent, resolution, decidedById: adminId, resolvedAt: new Date() }
  })
  return tx.claim.findUnique({ where: { id: claim.id }, include: adminClaimInclude })
})

module.exports = {
  escalateClaim, listClaims, getClaimForAdmin, getClaimPhotoForAdmin, decideClaim,
  NEGOTIATION_HOURS, ESCALATION_HOURS, ACTIVE_CLAIM, claimSelect,
  claimDeadline, openClaim, withdrawClaim, acceptClaim, refundToOwner, expireClaims
}
