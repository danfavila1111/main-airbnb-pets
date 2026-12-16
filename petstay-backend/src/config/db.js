const { PrismaClient } = require('@prisma/client')
const { HIDE_PRIVATE_PROFILE } = require('./privateFields')

// Los datos privados del cuidador se omiten por defecto (ver config/privateFields.js)
const prisma = new PrismaClient({
  omit: { caregiverProfile: HIDE_PRIVATE_PROFILE }
})

module.exports = prisma
