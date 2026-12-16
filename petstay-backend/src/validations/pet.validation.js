const { z } = require('zod')

// Campos opcionales: undefined = no tocar, null o '' = borrar el valor
const optionalText = (max, message) => z.string().trim().max(max, message).nullish()
  .transform(v => (v === '' ? null : v))

const createPetSchema = z.object({
  name: z.string().trim()
    .min(1, 'El nombre es requerido')
    .max(40, 'El nombre no puede superar 40 caracteres'),
  species: z.enum(['DOG', 'CAT', 'BIRD', 'RABBIT', 'OTHER'], { message: 'Tipo de mascota inválido' }),
  breed: optionalText(60, 'La raza no puede superar 60 caracteres'),
  ageYears: z.number().int('La edad debe ser un número entero')
    .min(0, 'La edad no puede ser negativa')
    .max(40, 'La edad no puede superar 40 años')
    .nullish(),
  weightKg: z.number()
    .positive('El peso debe ser mayor a 0')
    .max(150, 'El peso no puede superar 150 kg')
    .nullish(),
  specialNeeds: optionalText(300, 'Las necesidades especiales no pueden superar 300 caracteres')
})

const updatePetSchema = createPetSchema.partial()

module.exports = {
  createPetSchema,
  updatePetSchema
}
