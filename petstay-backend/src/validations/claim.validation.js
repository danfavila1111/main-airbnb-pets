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

module.exports = { CLAIM_REASONS, openClaimSchema }
