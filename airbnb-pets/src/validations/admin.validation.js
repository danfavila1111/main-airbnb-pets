const { z } = require('zod')

const rejectCaregiverSchema = z.object({
  reason: z.string({ error: 'Escribe el motivo del rechazo' }).trim()
    .min(10, 'El motivo debe tener al menos 10 caracteres (el cuidador lo verá)')
    .max(300, 'El motivo no puede superar 300 caracteres')
})

const userStatusSchema = z.object({
  isActive: z.boolean({ error: 'Estado inválido' })
})

const CAREGIVER_STATUSES = ['pending', 'approved', 'rejected', 'draft']

module.exports = { rejectCaregiverSchema, userStatusSchema, CAREGIVER_STATUSES }
