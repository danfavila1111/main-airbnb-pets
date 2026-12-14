const { z } = require('zod')

// Pasarela simulada: tarjetas de prueba (las mismas se muestran en el frontend)
const TEST_CARDS = {
  APPROVED: '4242424242424242',
  DECLINED: '4000000000000002'
}

// Algoritmo de Luhn: descarta números de tarjeta mal escritos
const passesLuhn = (digits) => {
  let sum = 0
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i])
    if (i % 2 === 1) {
      d *= 2
      if (d > 9) d -= 9
    }
    sum += d
  }
  return sum % 10 === 0
}

const cardBrand = (digits) => {
  if (/^4/.test(digits)) return 'Visa'
  if (/^(5[1-5]|2[2-7])/.test(digits)) return 'Mastercard'
  if (/^3[47]/.test(digits)) return 'American Express'
  return 'Tarjeta'
}

// La tarjeta vence al final del mes indicado
const isExpired = (month, year) => {
  const now = new Date()
  return year < now.getFullYear() || (year === now.getFullYear() && month < now.getMonth() + 1)
}

const payBookingSchema = z.object({
  cardNumber: z.string({ error: 'El número de tarjeta es requerido' })
    .transform(v => v.replace(/[\s-]/g, ''))
    .refine(v => /^\d{13,19}$/.test(v), 'El número de tarjeta debe tener entre 13 y 19 dígitos')
    .refine(passesLuhn, 'El número de tarjeta no es válido'),
  holderName: z.string({ error: 'El nombre del titular es requerido' }).trim()
    .min(3, 'Escribe el nombre como aparece en la tarjeta')
    .max(60, 'El nombre no puede superar 60 caracteres'),
  expiry: z.string({ error: 'La fecha de vencimiento es requerida' }).trim()
    .regex(/^(0[1-9]|1[0-2])\/\d{2}$/, 'Usa el formato MM/AA')
    .transform(v => ({ month: Number(v.slice(0, 2)), year: 2000 + Number(v.slice(3)) }))
    .refine(({ month, year }) => !isExpired(month, year), 'La tarjeta está vencida'),
  cvc: z.string({ error: 'El código de seguridad es requerido' }).trim()
    .regex(/^\d{3,4}$/, 'El código de seguridad debe tener 3 o 4 dígitos')
})

module.exports = { payBookingSchema, TEST_CARDS, cardBrand }
