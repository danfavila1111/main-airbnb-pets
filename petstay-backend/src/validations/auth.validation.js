const { z } = require('zod')

// Reglas compartidas (el frontend replica exactamente estas mismas reglas)
const passwordSchema = z.string()
  .min(8, 'La contraseña debe tener al menos 8 caracteres')
  .max(72, 'La contraseña no puede superar 72 caracteres')
  .regex(/[a-z]/, 'La contraseña debe incluir una minúscula')
  .regex(/[A-Z]/, 'La contraseña debe incluir una mayúscula')
  .regex(/[0-9]/, 'La contraseña debe incluir un número')
  .regex(/[^A-Za-z0-9]/, 'La contraseña debe incluir un carácter especial')

const emailSchema = z.string()
  .trim()
  .toLowerCase()
  .email('Correo electrónico inválido')
  .max(120, 'El correo es demasiado largo')

const fullNameSchema = z.string()
  .trim()
  .min(3, 'El nombre debe tener al menos 3 caracteres')
  .max(80, 'El nombre no puede superar 80 caracteres')
  .regex(/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ' ]+$/, 'El nombre solo puede contener letras y espacios')

const phoneSchema = z.string()
  .regex(/^\+57\d{10}$/, 'El teléfono debe tener 10 dígitos')

const registerSchema = z.object({
  fullName: fullNameSchema,
  email: emailSchema,
  password: passwordSchema,
  phone: phoneSchema.optional(),
  role: z.enum(['OWNER', 'CAREGIVER'], { message: 'Tipo de cuenta inválido' }).default('OWNER')
})

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'La contraseña es requerida')
})

const updateMeSchema = z.object({
  fullName: fullNameSchema.optional(),
  phone: z.union([phoneSchema, z.literal('')]).optional(),
  email: emailSchema.optional(),
  currentPassword: z.string().optional(),
  newPassword: passwordSchema.optional()
})

const forgotPasswordSchema = z.object({
  email: emailSchema
})

const resetTokenSchema = z.object({
  token: z.string({ error: 'Enlace inválido' }).min(20, 'Enlace inválido').max(200, 'Enlace inválido')
})

const resetPasswordSchema = resetTokenSchema.extend({
  password: passwordSchema
})

module.exports = {
  passwordSchema,
  phoneSchema,
  forgotPasswordSchema,
  resetTokenSchema,
  resetPasswordSchema,
  registerSchema,
  loginSchema,
  updateMeSchema
}
