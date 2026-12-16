const { z } = require('zod')
const { LOCALITIES } = require('../config/location')
const { phoneSchema } = require('./auth.validation')

const PET_TYPES = ['DOG', 'CAT', 'BIRD', 'RABBIT', 'OTHER']
// CC cédula de ciudadanía, CE cédula de extranjería, PPT permiso por protección temporal, PA pasaporte
// (mismos tipos en el frontend: constants/index.js: ID_DOCUMENT_TYPES)
const ID_DOCUMENT_TYPES = ['CC', 'CE', 'PPT', 'PA']

// La ciudad no se recibe: siempre es Bogotá (ver config/location.js).
// Los datos de identidad y experiencia pueden faltar mientras el perfil es borrador;
// se exigen al enviarlo a revisión (services/caregiverRequirements.service.js).
const profileFields = z.object({
  bio: z.string().trim()
    .min(20, 'La biografía debe tener al menos 20 caracteres')
    .max(500, 'La biografía no puede superar 500 caracteres'),
  locality: z.enum(LOCALITIES, { message: 'Selecciona una localidad de Bogotá válida' }),
  // undefined = no tocar, '' o null = borrar el barrio
  address: z.string().trim().max(120, 'El barrio no puede superar 120 caracteres').nullish()
    .transform(v => (v === '' ? null : v)),
  pricePerNight: z.number({ message: 'El precio por noche es requerido' })
    .int('El precio debe ser un número entero')
    .min(10000, 'El precio mínimo es $10.000 por noche')
    .max(1000000, 'El precio máximo es $1.000.000 por noche'),
  maxPets: z.number().int().min(1, 'Mínimo 1 mascota').max(10, 'Máximo 10 mascotas').default(1),
  acceptedPetTypes: z.array(z.enum(PET_TYPES))
    .min(1, 'Debes aceptar al menos un tipo de mascota')
    .transform(types => [...new Set(types)]),
  // Se guarda en la cuenta del usuario (users.phone)
  phone: phoneSchema.optional(),
  documentType: z.enum(ID_DOCUMENT_TYPES, { message: 'Selecciona el tipo de documento' }).optional(),
  // Sin puntos, espacios ni guiones
  documentNumber: z.string().transform(v => v.replace(/[\s.-]/g, '').toUpperCase())
    .pipe(z.string().regex(/^[A-Z0-9]{5,15}$/, 'El número de documento debe tener entre 5 y 15 letras o números'))
    .optional(),
  experienceYears: z.number({ message: 'Indica tus años de experiencia' }).int().min(0).max(50, 'Máximo 50 años').optional(),
  experience: z.string().trim()
    .min(30, 'Describe tu experiencia en al menos 30 caracteres')
    .max(1000, 'La experiencia no puede superar 1000 caracteres')
    .optional()
})

// La cédula de ciudadanía solo tiene números (6 a 10 dígitos)
const checkDocument = (data, ctx) => {
  if (data.documentType === 'CC' && data.documentNumber && !/^\d{6,10}$/.test(data.documentNumber)) {
    ctx.addIssue({ code: 'custom', path: ['documentNumber'], message: 'La cédula de ciudadanía debe tener entre 6 y 10 dígitos' })
  }
}

const createCaregiverProfileSchema = profileFields.superRefine(checkDocument)
const updateCaregiverProfileSchema = profileFields.partial().superRefine(checkDocument)

const submitProfileSchema = z.object({
  consent: z.literal(true, { error: 'Debes autorizar el tratamiento de tus datos para enviar tu solicitud' })
})

module.exports = {
  ID_DOCUMENT_TYPES,
  createCaregiverProfileSchema,
  updateCaregiverProfileSchema,
  submitProfileSchema
}
