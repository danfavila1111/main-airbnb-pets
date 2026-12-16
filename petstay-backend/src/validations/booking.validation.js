const { z } = require('zod')

const MAX_NIGHTS = 60
const DAY_MS = 1000 * 60 * 60 * 24

// Las fechas llegan como medianoche UTC del día elegido. Se acepta desde "ayer" en UTC
// porque en Colombia (UTC-5) la noche local ya es el día siguiente en UTC.
const earliestStartDate = () => {
  const now = new Date()
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - DAY_MS
}

const dateSchema = z.string({ message: 'La fecha es requerida' })
  .refine(val => !Number.isNaN(Date.parse(val)), 'Fecha inválida')
  .transform(val => new Date(val))

const createBookingSchema = z.object({
  caregiverId: z.string().uuid('ID de cuidador inválido'),
  petId: z.string().uuid('Selecciona una mascota válida'),
  startDate: dateSchema,
  endDate: dateSchema
})
  .refine(data => data.startDate.getTime() >= earliestStartDate(), {
    message: 'La fecha de inicio no puede estar en el pasado',
    path: ['startDate']
  })
  .refine(data => data.endDate > data.startDate, {
    message: 'La fecha de fin debe ser posterior a la fecha de inicio',
    path: ['endDate']
  })
  .refine(data => (data.endDate - data.startDate) / DAY_MS <= MAX_NIGHTS, {
    message: `Una reserva no puede superar ${MAX_NIGHTS} noches`,
    path: ['endDate']
  })

const cancelBookingSchema = z.object({
  reason: z.string().trim().max(300, 'El motivo no puede superar 300 caracteres').optional()
    .transform(v => (v === '' ? undefined : v))
})

module.exports = {
  earliestStartDate,
  createBookingSchema,
  cancelBookingSchema
}
