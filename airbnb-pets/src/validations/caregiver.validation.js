const { z } = require('zod')

const PET_TYPES = ['DOG', 'CAT', 'BIRD', 'RABBIT', 'OTHER']

const createCaregiverProfileSchema = z.object({
  bio: z.string().trim()
    .min(20, 'La biografía debe tener al menos 20 caracteres')
    .max(500, 'La biografía no puede superar 500 caracteres'),
  city: z.string().trim().min(2, 'La ciudad es requerida').max(60, 'Ciudad inválida'),
  address: z.string().trim().max(120, 'La dirección no puede superar 120 caracteres').optional(),
  pricePerNight: z.number({ message: 'El precio por noche es requerido' })
    .int('El precio debe ser un número entero')
    .min(10000, 'El precio mínimo es $10.000 por noche')
    .max(1000000, 'El precio máximo es $1.000.000 por noche'),
  maxPets: z.number().int().min(1, 'Mínimo 1 mascota').max(10, 'Máximo 10 mascotas').default(1),
  acceptedPetTypes: z.array(z.enum(PET_TYPES))
    .min(1, 'Debes aceptar al menos un tipo de mascota')
    .transform(types => [...new Set(types)])
})

const updateCaregiverProfileSchema = createCaregiverProfileSchema.partial()

module.exports = {
  createCaregiverProfileSchema,
  updateCaregiverProfileSchema
}
