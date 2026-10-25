const { z } = require('zod')

const createReviewSchema = z.object({
  bookingId: z.string().uuid('ID de reserva inválido'),
  rating: z.number().int().min(1, 'La calificación debe ser entre 1 y 5').max(5, 'La calificación debe ser entre 1 y 5'),
  // Comentario opcional: vacío se ignora, si se escribe debe tener sustancia
  comment: z.string().trim().max(500, 'El comentario no puede superar 500 caracteres').optional()
    .transform(v => (v === '' ? undefined : v))
    .refine(v => v === undefined || v.length >= 10, 'El comentario debe tener al menos 10 caracteres')
})

module.exports = {
  createReviewSchema
}
