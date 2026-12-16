const prisma = require('../config/db')
const { recordDecision } = require('./caregiverHistory.service')

// Los documentos de verificación (cédula, selfie, antecedentes…) solo se guardan mientras hacen falta:
// se borran DOCUMENT_RETENTION_DAYS días (30 por defecto) después de que el administrador aprueba
// (approvedAt, también si luego lo suspende) o rechaza (rejectedAt) el perfil. Los datos de texto
// (tipo y número de documento, autorización) se conservan.
// Un rechazado que reenvía su solicitud sale del plazo (submit borra rejectedAt); si sus documentos
// ya se borraron, tiene que subirlos de nuevo para poder enviarla.
const DAY_MS = 24 * 60 * 60 * 1000
const PURGE_INTERVAL_MS = 6 * 60 * 60 * 1000

const retentionDays = () => {
  const days = Number(process.env.DOCUMENT_RETENTION_DAYS)
  return Number.isFinite(days) && days >= 0 ? days : 30
}

// Desde cuándo corre el plazo, o null si el perfil no tiene una decisión (borrador o en revisión)
const decisionDate = (p) => {
  if (p.rejectedAt) return p.rejectedAt
  if (p.isApproved || p.suspendedAt) return p.approvedAt
  return null
}

// Fecha en que se borrarán los documentos de un perfil (para mostrarla), o null
const documentsDeleteAt = (p) => {
  const decided = decisionDate(p)
  if (!decided || p.documentsPurgedAt) return null
  return new Date(new Date(decided).getTime() + retentionDays() * DAY_MS)
}

// Agrega documentsDeleteAt a un perfil que se envía al cuidador o al administrador
const withRetention = (p) => p && ({ ...p, documentsDeleteAt: documentsDeleteAt(p) })

// Borra los documentos cuyo plazo venció. Devuelve cuántos perfiles se limpiaron.
const purgeExpiredDocuments = async (now = new Date()) => {
  const cutoff = new Date(now.getTime() - retentionDays() * DAY_MS)
  const profiles = await prisma.caregiverProfile.findMany({
    where: {
      documents: { some: {} },
      OR: [
        { rejectedAt: { lte: cutoff } },
        { isApproved: true, approvedAt: { lte: cutoff } },
        { suspendedAt: { not: null }, approvedAt: { lte: cutoff } }
      ]
    },
    select: { id: true }
  })
  for (const { id } of profiles) {
    await prisma.$transaction([
      prisma.caregiverDocument.deleteMany({ where: { profileId: id } }),
      prisma.caregiverProfile.update({ where: { id }, data: { documentsPurgedAt: now } }),
      recordDecision(prisma, { profileId: id, action: 'DOCUMENTS_PURGED' })
    ])
  }
  return profiles.length
}

// Al arrancar el servidor y cada 6 horas
const scheduleDocumentPurge = () => {
  // De paso borra las notificaciones leídas antiguas (require aquí: el servicio carga el socket)
  const { purgeOldNotifications } = require('./notificationCenter.service')
  const run = () => {
    purgeExpiredDocuments()
      .then(n => n && console.log(`[documentos] borrados los de ${n} perfil${n === 1 ? '' : 'es'} (plazo de ${retentionDays()} días)`))
      .catch(err => console.error('[documentos] no se pudo hacer la limpieza:', err.message))
    purgeOldNotifications().catch(err => console.error('[notificaciones] no se pudo hacer la limpieza:', err.message))
  }
  run()
  setInterval(run, PURGE_INTERVAL_MS).unref()
}

module.exports = { retentionDays, documentsDeleteAt, withRetention, purgeExpiredDocuments, scheduleDocumentPurge }
