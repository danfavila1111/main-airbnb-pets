const prisma = require('../config/db')
const adminService = require('./admin.service')

// Faltas de conducta (tabla conduct_strikes).
// - Solo las crea el admin al RESOLVER un reporte marcando que hubo falta (report.service.js: resolveReport).
//   Los reportes recibidos o descartados no cuentan.
// - Cada falta vence a los STRIKE_MONTHS meses; el admin puede anularla con un motivo (revokeStrike).
// - Con STRIKE_LIMIT vigentes la cuenta se bloquea sola (enforceLimit): un cuidador aprobado queda suspendido
//   (cancela sus reservas pendientes/confirmadas con reembolso, como una suspensión normal); cualquier otro
//   usuario queda desactivado. El admin lo revierte con los botones de siempre (reactivar).
// - El usuario ve sus faltas vigentes ("1 de 3") en Configuración (GET /api/users/me/strikes).
const STRIKE_LIMIT = 3
const STRIKE_MONTHS = 12
const AUTO_BLOCK_REASON = `Bloqueo automático: acumuló ${STRIKE_LIMIT} faltas de conducta vigentes confirmadas por PetStay`

const withStatus = (message, status) => Object.assign(new Error(message), { status })
const activeWhere = (now = new Date()) => ({ revokedAt: null, expiresAt: { gt: now } })

const expiryFrom = (date) => {
  const d = new Date(date)
  d.setMonth(d.getMonth() + STRIKE_MONTHS)
  return d
}

// Dentro de la transacción que resuelve el reporte
const createStrike = (tx, { userId, reportId, note, adminId }) => tx.conductStrike.create({
  data: { userId, reportId, note, createdById: adminId, expiresAt: expiryFrom(new Date()) }
})

const countActive = (userId) => prisma.conductStrike.count({ where: { userId, ...activeWhere() } })

// Faltas vigentes por usuario: { [userId]: n }
const countActiveByUser = async (userIds) => {
  if (!userIds.length) return {}
  const rows = await prisma.conductStrike.groupBy({ by: ['userId'], where: { userId: { in: userIds }, ...activeWhere() }, _count: true })
  return Object.fromEntries(rows.map(r => [r.userId, r._count]))
}

// Si llegó al límite, bloquea la cuenta. Devuelve { blocked: null | 'suspended' | 'deactivated', profile, cancelled, count }
const enforceLimit = async (userId, adminId) => {
  const count = await countActive(userId)
  const result = { blocked: null, count, cancelled: [] }
  if (count < STRIKE_LIMIT) return result
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { caregiverProfile: true } })
  if (!user) return result
  const profile = user.caregiverProfile
  if (profile?.isApproved && !profile.suspendedAt) {
    const { profile: updated, cancelled } = await adminService.suspendCaregiver(profile.id, AUTO_BLOCK_REASON, adminId)
    return { ...result, blocked: 'suspended', profile: updated, cancelled }
  }
  if (user.isActive) {
    await adminService.setUserActive(adminId, userId, false)
    return { ...result, blocked: 'deactivated' }
  }
  return result
}

const strikeSelect = {
  id: true, note: true, createdAt: true, expiresAt: true, revokedAt: true, revokeReason: true,
  report: { select: { reason: true, booking: { select: { pet: { select: { name: true } } } } } }
}

// Lo que ve el propio usuario: solo las vigentes
const getMyStrikes = async (userId) => {
  const strikes = await prisma.conductStrike.findMany({ where: { userId, ...activeWhere() }, select: strikeSelect, orderBy: { createdAt: 'desc' } })
  return { limit: STRIKE_LIMIT, months: STRIKE_MONTHS, count: strikes.length, strikes }
}

// Panel del admin: todas (vigentes, vencidas y anuladas)
const listUserStrikes = async (userId) => {
  const strikes = await prisma.conductStrike.findMany({
    where: { userId },
    select: { ...strikeSelect, createdBy: { select: { fullName: true } }, revokedBy: { select: { fullName: true } } },
    orderBy: { createdAt: 'desc' }
  })
  const now = new Date()
  return {
    limit: STRIKE_LIMIT,
    count: strikes.filter(s => !s.revokedAt && s.expiresAt > now).length,
    strikes: strikes.map(s => ({ ...s, state: s.revokedAt ? 'revoked' : s.expiresAt > now ? 'active' : 'expired' }))
  }
}

const revokeStrike = async (adminId, id, reason) => {
  const strike = await prisma.conductStrike.findUnique({ where: { id: String(id) } })
  if (!strike) throw withStatus('Falta no encontrada', 404)
  if (strike.revokedAt) throw withStatus('Esta falta ya fue anulada', 400)
  return prisma.conductStrike.update({
    where: { id: strike.id },
    data: { revokedAt: new Date(), revokedById: adminId, revokeReason: reason },
    select: { id: true, userId: true, revokedAt: true }
  })
}

module.exports = {
  STRIKE_LIMIT, STRIKE_MONTHS, AUTO_BLOCK_REASON,
  createStrike, countActive, countActiveByUser, enforceLimit, getMyStrikes, listUserStrikes, revokeStrike
}
