const prisma = require('../config/db')

// Historial de una solicitud de cuidador: envíos, decisiones del admin y borrado de documentos.
// Se registra dentro de la misma transacción que el cambio (db = tx) para que nunca falte una entrada.
// Acciones: SUBMITTED, RESUBMITTED (tras un rechazo), APPROVED, REJECTED, SUSPENDED, REACTIVATED,
// DOCUMENTS_PURGED. Mismos textos en el frontend (constants/index.js: CAREGIVER_ACTIONS).
const recordDecision = (db, { profileId, action, reason = null, issues = [], actorId = null }) =>
  db.caregiverDecision.create({ data: { profileId, action, reason, issues, actorId } })

const getHistory = (profileId) => prisma.caregiverDecision.findMany({
  where: { profileId },
  include: { actor: { select: { id: true, fullName: true, role: true } } },
  orderBy: { createdAt: 'desc' }
})

module.exports = { recordDecision, getHistory }
