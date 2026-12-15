const { z } = require('zod')

// Motivos según quién reporta (mismos en el frontend: constants/index.js, REPORT_REASONS)
const REPORT_REASONS_BY_ROLE = {
  // El dueño sobre el cuidador
  OWNER: ['MISTREATMENT', 'NO_SHOW', 'SAFETY', 'MISCONDUCT', 'OUTSIDE_PAYMENT', 'OTHER'],
  // El cuidador sobre el dueño
  CAREGIVER: ['UNDISCLOSED_BEHAVIOR', 'PET_HEALTH', 'LATE_PICKUP', 'NO_SHOW', 'MISCONDUCT', 'OUTSIDE_PAYMENT', 'OTHER']
}
const REPORT_REASONS = [...new Set(Object.values(REPORT_REASONS_BY_ROLE).flat())]

const createReportSchema = (role) => z.object({
  bookingId: z.string({ error: 'Reserva inválida' }).uuid('Reserva inválida'),
  reason: z.enum(REPORT_REASONS_BY_ROLE[role], { message: 'Selecciona el motivo del reporte' }),
  description: z.string({ error: 'Describe lo que pasó' }).trim()
    .min(20, 'Describe lo que pasó en al menos 20 caracteres')
    .max(1000, 'La descripción no puede superar 1000 caracteres')
})

const resolveReportSchema = z.object({
  outcome: z.enum(['RESOLVED', 'DISMISSED'], { message: 'Indica si el reporte se resuelve o se descarta' }),
  resolution: z.string({ error: 'Escribe la respuesta para quien reportó' }).trim()
    .min(10, 'La respuesta debe tener al menos 10 caracteres (quien reportó la recibirá)')
    .max(500, 'La respuesta no puede superar 500 caracteres')
})

module.exports = { REPORT_REASONS, REPORT_REASONS_BY_ROLE, createReportSchema, resolveReportSchema }
