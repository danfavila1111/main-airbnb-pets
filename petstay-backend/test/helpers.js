// Utilidades de las pruebas (se ejecutan con npm test: ver scripts/test.js)
const fs = require('fs')
const path = require('path')
const { after, before } = require('node:test')
const crypto = require('crypto')

if (process.env.NODE_ENV !== 'test' || !/_test(\?|$)/.test(new URL(process.env.DATABASE_URL).pathname)) {
  throw new Error('Ejecuta las pruebas con "npm test": usan una base de datos aparte')
}

const prisma = require('../src/config/db')
const app = require('../src/app')
const { hashPassword } = require('../src/utils/hash')
const { sampleDocuments } = require('../prisma/sampleDocuments')

const PASSWORD = 'Prueba123@'
const DAY_MS = 24 * 60 * 60 * 1000
const OUTBOX = path.join(__dirname, '..', '.outbox-test')

// Levanta la app en un puerto libre para todo el archivo de pruebas
let server
let base
before(async () => {
  await new Promise(resolve => { server = app.listen(0, resolve) })
  base = `http://127.0.0.1:${server.address().port}/api`
})
after(async () => {
  await new Promise(resolve => server.close(resolve))
  await prisma.$disconnect()
})

// api('POST', '/bookings', { token, json }) → { status, data, headers }
const api = async (method, url, { token, json, body, headers = {} } = {}) => {
  const h = { ...headers }
  if (token) h.Authorization = `Bearer ${token}`
  if (json !== undefined) h['Content-Type'] = 'application/json'
  const res = await fetch(base + url, { method, headers: h, body: json !== undefined ? JSON.stringify(json) : body })
  const type = res.headers.get('content-type') || ''
  const data = type.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer())
  return { status: res.status, data, headers: res.headers }
}

const unique = (prefix = 'u') => `${prefix}-${crypto.randomUUID().slice(0, 8)}`

// Día a medianoche UTC, a n días de hoy (como envía el frontend: YYYY-MM-DD)
const day = (n) => {
  const now = new Date()
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) + n * DAY_MS)
}
const isoDay = (n) => day(n).toISOString().slice(0, 10)

const login = async (email, password = PASSWORD) => {
  const r = await api('POST', '/auth/login', { json: { email, password } })
  if (r.status !== 200) throw new Error(`No se pudo iniciar sesión con ${email}: ${JSON.stringify(r.data)}`)
  return r.data.accessToken
}

let passwordHash
// Crea un usuario directamente en la BD y devuelve { user, token }
const createUser = async ({ role = 'OWNER', verified = true, fullName, ...data } = {}) => {
  passwordHash ||= await hashPassword(PASSWORD)
  const user = await prisma.user.create({
    data: {
      email: `${unique(role.toLowerCase())}@prueba.com`,
      passwordHash,
      fullName: fullName || `Prueba ${role === 'OWNER' ? 'Dueño' : role === 'ADMIN' ? 'Admin' : 'Cuidador'}`,
      phone: '+573001234567',
      role,
      isVerified: verified,
      ...data,
    },
  })
  return { user, token: await login(user.email) }
}

const createOwner = async (data = {}) => {
  const owner = await createUser({ role: 'OWNER', ...data })
  const pet = await prisma.pet.create({ data: { ownerId: owner.user.id, name: 'Firulais', species: 'DOG', breed: 'Criollo', ageYears: 3 } })
  return { ...owner, pet }
}

const createAdmin = () => createUser({ role: 'ADMIN', fullName: 'Prueba Admin' })

// Perfil con todos los requisitos. status: draft | pending | approved | rejected | suspended
const createCaregiver = async ({ status = 'approved', pricePerNight = 50000, ...data } = {}) => {
  const caregiver = await createUser({ role: 'CAREGIVER', ...data })
  const now = new Date()
  const documentNumber = String(1000000000 + Math.floor(Math.random() * 1e8))
  const profile = await prisma.caregiverProfile.create({
    data: {
      userId: caregiver.user.id,
      bio: 'Cuido perros y gatos en mi casa con patio. Tengo mucha experiencia y paciencia.',
      locality: 'Chapinero',
      pricePerNight,
      maxPets: 2,
      acceptedPetTypes: ['DOG', 'CAT'],
      documentType: 'CC',
      documentNumber,
      experienceYears: 3,
      experience: 'He cuidado perros de amigos y vecinos durante tres años, incluidos cachorros.',
      submittedAt: status === 'draft' ? null : now,
      dataConsentAt: status === 'draft' ? null : now,
      isApproved: status === 'approved',
      approvedAt: ['approved', 'suspended'].includes(status) ? now : null,
      rejectedAt: status === 'rejected' ? now : null,
      rejectionReason: status === 'rejected' ? 'La foto del documento no se ve bien' : null,
      suspendedAt: status === 'suspended' ? now : null,
      suspensionReason: status === 'suspended' ? 'Quejas de varios dueños' : null,
      documents: { create: sampleDocuments({ fullName: caregiver.user.fullName, documentNumber }) },
    },
  })
  return { ...caregiver, profile }
}

// Reserva directa en la BD. paid: crea el pago aprobado
const createBooking = async ({ owner, caregiver, from = 3, to = 5, status = 'PENDING', paid = false }) => {
  const totalPrice = (to - from) * 50000
  const booking = await prisma.booking.create({
    data: {
      ownerId: owner.user.id,
      caregiverId: caregiver.user.id,
      petId: owner.pet.id,
      startDate: day(from),
      endDate: day(to),
      status,
      totalPrice,
      platformFee: Math.round(totalPrice * 0.15),
    },
  })
  if (paid) {
    await prisma.payment.create({
      data: { bookingId: booking.id, amount: totalPrice, status: 'APPROVED', cardBrand: 'Visa', cardLast4: '4242', paidAt: new Date() },
    })
  }
  return booking
}

const TEST_CARD = { cardNumber: '4242 4242 4242 4242', holderName: 'Prueba Dueño', expiry: '12/40', cvc: '123' }

// Correos del buzón de pruebas, opcionalmente solo los enviados a `to`
const mails = (to) => {
  if (!fs.existsSync(OUTBOX)) return []
  return fs.readdirSync(OUTBOX).filter(f => f.endsWith('.json')).sort()
    .map(f => {
      // Un correo que se está escribiendo justo ahora aún no es JSON válido: se lee en la siguiente vuelta
      try { return JSON.parse(fs.readFileSync(path.join(OUTBOX, f), 'utf8')) } catch { return null }
    })
    .filter(m => m && (!to || m.to === to))
}

// Los avisos se envían después de responder: esperar a que lleguen
const waitFor = async (check, { timeout = 3000, interval = 50 } = {}) => {
  const end = Date.now() + timeout
  for (;;) {
    const value = await check()
    if (value) return value
    if (Date.now() > end) return value
    await new Promise(r => setTimeout(r, interval))
  }
}

module.exports = {
  prisma, api, login, unique, day, isoDay, DAY_MS, PASSWORD, TEST_CARD,
  createUser, createOwner, createAdmin, createCaregiver, createBooking, mails, waitFor,
}
