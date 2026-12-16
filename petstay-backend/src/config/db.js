const { PrismaClient } = require('@prisma/client')
const { HIDE_PRIVATE_PROFILE } = require('./privateFields')

// Los datos privados del cuidador se omiten por defecto (ver config/privateFields.js), igual que el
// número completo de la cuenta para retiros (solo se muestran los últimos 4 dígitos)
const prisma = new PrismaClient({
  omit: { caregiverProfile: HIDE_PRIVATE_PROFILE, payoutAccount: { accountNumber: true } }
})

module.exports = prisma
