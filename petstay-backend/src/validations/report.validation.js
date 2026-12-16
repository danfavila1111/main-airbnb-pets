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

// strike: al resolver, el admin confirma que hubo una falta de conducta del reportado (strike.service.js);
// strikeNote es el motivo que verá el sancionado
const resolveReportSchema = z.object({
  outcome: z.enum(['RESOLVED', 'DISMISSED'], { message: 'Indica si el reporte se resuelve o se descarta' }),
  resolution: z.string({ error: 'Escribe la respuesta para quien reportó' }).trim()
    .min(10, 'La respuesta debe tener al menos 10 caracteres (quien reportó la recibirá)')
    .max(500, 'La respuesta no puede superar 500 caracteres'),
  strike: z.boolean().optional().default(false),
  strikeNote: z.string().trim().max(500, 'El motivo no puede superar 500 caracteres').optional()
}).superRefine((d, ctx) => {
  if (!d.strike) return
  if (d.outcome !== 'RESOLVED') ctx.addIssue({ code: 'custom', path: ['strike'], message: 'Solo se confirma una falta al resolver el reporte' })
  if (!d.strikeNote || d.strikeNote.length < 10) {
    ctx.addIssue({ code: 'custom', path: ['strikeNote'], message: 'Explica la falta en al menos 10 caracteres (la verá la persona sancionada)' })
  }
})

module.exports = { REPORT_REASONS, REPORT_REASONS_BY_ROLE, createReportSchema, resolveReportSchema }
