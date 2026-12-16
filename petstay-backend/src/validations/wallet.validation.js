const { z } = require('zod')

// Bancos de Colombia para recibir retiros (código interno → nombre).
// Duplicado en el frontend: PAYOUT_BANKS en constants/index.js (cambiar los dos).
const PAYOUT_BANKS = {
  BANCOLOMBIA: 'Bancolombia',
  BOGOTA: 'Banco de Bogotá',
  DAVIVIENDA: 'Davivienda',
  BBVA: 'BBVA Colombia',
  OCCIDENTE: 'Banco de Occidente',
  POPULAR: 'Banco Popular',
  AV_VILLAS: 'Banco AV Villas',
  CAJA_SOCIAL: 'Banco Caja Social',
  COLPATRIA: 'Scotiabank Colpatria',
  AGRARIO: 'Banco Agrario',
  ITAU: 'Itaú',
  FALABELLA: 'Banco Falabella',
  PICHINCHA: 'Banco Pichincha',
  GNB_SUDAMERIS: 'Banco GNB Sudameris',
  BANCOOMEVA: 'Bancoomeva',
  FINANDINA: 'Banco Finandina',
  LULO: 'Lulo Bank',
  NU: 'Nu Colombia'
}

// SAVINGS/CHECKING: cuenta de ahorros o corriente en un banco. NEQUI/DAVIPLATA: billetera (número de celular).
const BANK_METHODS = ['SAVINGS', 'CHECKING']
const WALLET_METHODS = ['NEQUI', 'DAVIPLATA']

const payoutAccountSchema = z.object({
  method: z.enum([...BANK_METHODS, ...WALLET_METHODS], { error: 'Elige el tipo de cuenta' }),
  bankCode: z.string().optional().nullable(),
  accountNumber: z.string({ error: 'Escribe el número de la cuenta' }).trim().transform(v => v.replace(/[\s-]/g, '')),
  password: z.string({ error: 'Escribe tu contraseña' }).min(1, 'Escribe tu contraseña')
}).superRefine((data, ctx) => {
  if (BANK_METHODS.includes(data.method)) {
    if (!data.bankCode || !PAYOUT_BANKS[data.bankCode]) {
      ctx.addIssue({ code: 'custom', path: ['bankCode'], message: 'Elige el banco' })
    }
    if (!/^\d{6,20}$/.test(data.accountNumber)) {
      ctx.addIssue({ code: 'custom', path: ['accountNumber'], message: 'El número de cuenta debe tener entre 6 y 20 dígitos' })
    }
  } else if (!/^3\d{9}$/.test(data.accountNumber)) {
    ctx.addIssue({ code: 'custom', path: ['accountNumber'], message: 'Escribe el celular de 10 dígitos asociado a la cuenta (empieza por 3)' })
  }
}).transform(({ bankCode, ...data }) => ({ ...data, bankCode: BANK_METHODS.includes(data.method) ? bankCode : null }))

const payoutRequestSchema = z.object({
  amount: z.number({ error: 'Escribe el monto' }).int('El monto debe ser en pesos, sin centavos').positive('Escribe el monto'),
  password: z.string({ error: 'Escribe tu contraseña' }).min(1, 'Escribe tu contraseña')
})

const payoutConfirmSchema = z.object({
  code: z.string({ error: 'Escribe el código' }).trim().regex(/^\d{6}$/, 'El código tiene 6 dígitos')
})

module.exports = { PAYOUT_BANKS, BANK_METHODS, WALLET_METHODS, payoutAccountSchema, payoutRequestSchema, payoutConfirmSchema }
