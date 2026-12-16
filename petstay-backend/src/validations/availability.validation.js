const { z } = require('zod')
const { earliestStartDate } = require('./booking.validation')

const DAY_MS = 24 * 60 * 60 * 1000
const MAX_BLOCK_DAYS = 366

// Días que el cuidador bloquea: desde y hasta (incluido), como YYYY-MM-DD
const day = (message) => z.string({ error: message })
  .regex(/^\d{4}-\d{2}-\d{2}$/, message)
  .refine(v => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)), message)
  .transform(v => new Date(`${v}T00:00:00Z`))

const blockSchema = z.object({
  from: day('Elige el primer día'),
  to: day('Elige el último día'),
  note: z.string().trim().max(100, 'La nota no puede superar 100 caracteres').optional()
    .transform(v => v || null)
})
  .refine(d => d.from.getTime() >= earliestStartDate(), { message: 'No puedes bloquear días que ya pasaron', path: ['from'] })
  .refine(d => d.to >= d.from, { message: 'El último día debe ser igual o posterior al primero', path: ['to'] })
  .refine(d => (d.to - d.from) / DAY_MS < MAX_BLOCK_DAYS, { message: 'Bloquea como máximo un año a la vez', path: ['to'] })

module.exports = { blockSchema }
