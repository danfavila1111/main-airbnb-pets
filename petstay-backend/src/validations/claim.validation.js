const { z } = require('zod')

// Motivos de un reclamo del dueño (mismos en el frontend: CLAIM_REASONS en constants/index.js).
// Maltrato, peligro o conducta inapropiada no son reclamos: van por "Reportar un problema" directo al admin.
const CLAIM_REASONS = ['NOT_AS_AGREED', 'PET_UNWELL', 'SHORTENED_STAY', 'POOR_COMMUNICATION', 'OTHER']

const openClaimSchema = z.object({
  bookingId: z.string({ error: 'Reserva inválida' }).uuid('Reserva inválida'),
  reason: z.enum(CLAIM_REASONS, { message: 'Selecciona el motivo del reclamo' }),
  description: z.string({ error: 'Cuenta qué pasó' }).trim()
    .min(20, 'Cuenta qué pasó en al menos 20 caracteres')
    .max(1000, 'La descripción no puede superar 1000 caracteres'),
  requestedAmount: z.number({ error: 'Indica cuánto pides de reembolso' })
    .int('El monto debe ser en pesos, sin centavos')
    .positive('Indica cuánto pides de reembolso')
})

// Decisión del admin sobre un reclamo escalado: qué % de lo pagado vuelve al dueño
const decideClaimSchema = z.object({
  ownerPercent: z.number({ error: 'Indica cuánto se le devuelve al dueño' })
    .int('El porcentaje debe ser un número entero')
    .min(0, 'El porcentaje va de 0 a 100').max(100, 'El porcentaje va de 0 a 100'),
  resolution: z.string({ error: 'Explica la decisión' }).trim()
    .min(20, 'Explica la decisión en al menos 20 caracteres (la reciben el dueño y el cuidador)')
    .max(1000, 'La explicación no puede superar 1000 caracteres')
})

module.exports = { CLAIM_REASONS, openClaimSchema, decideClaimSchema }
