const { z } = require('zod')
const { REJECTION_ISSUES } = require('../services/caregiverRequirements.service')

const rejectCaregiverSchema = z.object({
  reason: z.string({ error: 'Escribe el motivo del rechazo' }).trim()
    .min(10, 'El motivo debe tener al menos 10 caracteres (el cuidador lo verá)')
    .max(300, 'El motivo no puede superar 300 caracteres'),
  // Requisitos concretos que debe corregir (opcional)
  issues: z.array(z.enum(Object.keys(REJECTION_ISSUES), { message: 'Requisito inválido' }))
    .default([])
    .transform(list => [...new Set(list)])
})

const suspendCaregiverSchema = z.object({
  reason: z.string({ error: 'Escribe el motivo de la suspensión' }).trim()
    .min(10, 'El motivo debe tener al menos 10 caracteres (el cuidador lo verá)')
    .max(300, 'El motivo no puede superar 300 caracteres')
})

const userStatusSchema = z.object({
  isActive: z.boolean({ error: 'Estado inválido' })
})

const CAREGIVER_STATUSES = ['pending', 'approved', 'rejected', 'draft', 'suspended']

// Anular una falta de conducta (strike.service.js)
const revokeStrikeSchema = z.object({
  reason: z.string({ error: 'Explica por qué anulas la falta' }).trim()
    .min(10, 'Explica por qué anulas la falta en al menos 10 caracteres')
    .max(300, 'El motivo no puede superar 300 caracteres')
})

module.exports = { revokeStrikeSchema, rejectCaregiverSchema, suspendCaregiverSchema, userStatusSchema, CAREGIVER_STATUSES }
