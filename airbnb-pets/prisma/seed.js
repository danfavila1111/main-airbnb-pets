// Cuentas de prueba para desarrollo.
//   npm run seed            crea/actualiza cuentas, perfiles y mascotas (y reservas si no existen)
//   npm run seed -- --reset además borra y recrea las reservas de prueba
//
// Todas las cuentas usan la contraseña TEST_PASSWORD.
require('dotenv').config()
const prisma = require('../src/config/db')
const { hashPassword } = require('../src/utils/hash')

const TEST_PASSWORD = 'Prueba123@'
const PLATFORM_FEE_PERCENT = 0.15
const DAY_MS = 24 * 60 * 60 * 1000

const OWNERS = [
  {
    email: 'cliente1@prueba.com', fullName: 'Ana Cliente', phone: '+573001110001',
    pets: [
      { name: 'Luna', species: 'DOG', breed: 'Golden Retriever', ageYears: 4, weightKg: 28 },
      { name: 'Michi', species: 'CAT', breed: 'Criollo', ageYears: 2, weightKg: 4.2, specialNeeds: 'Alergia al pollo' },
    ],
  },
  {
    email: 'cliente2@prueba.com', fullName: 'Bruno Cliente', phone: '+573001110002',
    pets: [
      { name: 'Rocky', species: 'DOG', breed: 'Bulldog Francés', ageYears: 6, weightKg: 12 },
      { name: 'Copito', species: 'RABBIT', breed: 'Cabeza de león', ageYears: 1, weightKg: 1.8 },
    ],
  },
  {
    email: 'cliente3@prueba.com', fullName: 'Carla Cliente', phone: '+573001110003',
    pets: [
      { name: 'Kiwi', species: 'BIRD', breed: 'Periquito', ageYears: 3 },
    ],
  },
]

const CAREGIVERS = [
  {
    email: 'cuidador1@prueba.com', fullName: 'Diego Cuidador', phone: '+573002220001',
    profile: {
      bio: 'Paseador y cuidador de perros y gatos desde hace 5 años. Vivo en una casa con patio cerrado y trabajo desde casa, así que tu mascota nunca estará sola.',
      city: 'Bogotá', locality: 'Chapinero', address: 'Chapinero Alto', pricePerNight: 55000, maxPets: 3, acceptedPetTypes: ['DOG', 'CAT'],
    },
  },
  {
    email: 'cuidador2@prueba.com', fullName: 'Elena Cuidadora', phone: '+573002220002',
    profile: {
      bio: 'Veterinaria de profesión. Recibo todo tipo de mascotas y puedo administrar medicamentos. Apartamento amplio con zona verde cerca.',
      city: 'Bogotá', locality: 'Usaquén', address: 'Cedritos', pricePerNight: 70000, maxPets: 2, acceptedPetTypes: ['DOG', 'CAT', 'RABBIT', 'BIRD', 'OTHER'],
    },
  },
  {
    email: 'cuidador3@prueba.com', fullName: 'Fabián Cuidador', phone: '+573002220003',
    profile: {
      bio: 'Especialista en mascotas pequeñas: aves, conejos, hámsters y tortugas. Tengo experiencia con jaulas, terrarios y dietas especiales.',
      city: 'Bogotá', locality: 'Kennedy', address: 'Castilla', pricePerNight: 45000, maxPets: 4, acceptedPetTypes: ['BIRD', 'RABBIT', 'OTHER'],
    },
  },
  // En revisión: el administrador puede aprobarlo o rechazarlo (el seed lo deja pendiente cada vez)
  {
    email: 'cuidador4@prueba.com', fullName: 'Gloria Cuidadora', phone: '+573002220004', pending: true,
    profile: {
      bio: 'Estudiante de zootecnia. Me encantan los perros grandes y tengo un apartamento con balcón amplio cerca del parque Simón Bolívar.',
      city: 'Bogotá', locality: 'Teusaquillo', address: 'Galerías', pricePerNight: 50000, maxPets: 1, acceptedPetTypes: ['DOG'],
    },
  },
]

const ADMIN = { email: 'admin@prueba.com', fullName: 'Admin AirbnPets', phone: null }

// Medianoche UTC de hoy + offset días (igual que las fechas que envía el frontend)
const day = (offset) => {
  const now = new Date()
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset))
}

const upsertUser = async ({ email, fullName, phone }, role, passwordHash) =>
  prisma.user.upsert({
    where: { email },
    update: { fullName, phone, role, passwordHash, isActive: true, isVerified: true },
    create: { email, fullName, phone, role, passwordHash, isVerified: true },
  })

const upsertPet = async (ownerId, pet) => {
  const existing = await prisma.pet.findFirst({ where: { ownerId, name: pet.name } })
  if (existing) {
    return prisma.pet.update({ where: { id: existing.id }, data: { ...pet, isActive: true } })
  }
  return prisma.pet.create({ data: { ...pet, ownerId } })
}

const deleteBookings = async (where) => {
  const ids = (await prisma.booking.findMany({ where, select: { id: true } })).map(b => b.id)
  await prisma.message.deleteMany({ where: { bookingId: { in: ids } } })
  await prisma.review.deleteMany({ where: { bookingId: { in: ids } } })
  await prisma.payment.deleteMany({ where: { bookingId: { in: ids } } })
  await prisma.booking.deleteMany({ where: { id: { in: ids } } })
  return ids.length
}

const recomputeRating = async (caregiverId) => {
  const agg = await prisma.review.aggregate({ where: { reviewedId: caregiverId }, _avg: { rating: true } })
  await prisma.caregiverProfile.update({
    where: { userId: caregiverId },
    data: { ratingAvg: agg._avg.rating || 0 },
  })
}

const main = async () => {
  const reset = process.argv.includes('--reset')
  const passwordHash = await hashPassword(TEST_PASSWORD)

  // Usuarios y mascotas
  const owners = {}
  const pets = {}
  for (const o of OWNERS) {
    const user = await upsertUser(o, 'OWNER', passwordHash)
    owners[o.email] = user
    for (const p of o.pets) pets[p.name] = await upsertPet(user.id, p)
  }

  const caregivers = {}
  for (const c of CAREGIVERS) {
    const user = await upsertUser(c, 'CAREGIVER', passwordHash)
    caregivers[c.email] = user
    const review = { isApproved: !c.pending, rejectedAt: null, rejectionReason: null }
    await prisma.caregiverProfile.upsert({
      where: { userId: user.id },
      update: { ...c.profile, ...review },
      create: { ...c.profile, userId: user.id, ...review },
    })
  }

  await upsertUser(ADMIN, 'ADMIN', passwordHash)

  // Reservas de ejemplo en cada estado del ciclo
  const ownerIds = Object.values(owners).map(u => u.id)
  const seedBookings = { ownerId: { in: ownerIds } }

  if (reset) {
    console.log(`Reservas de prueba eliminadas: ${await deleteBookings(seedBookings)}`)
    // Fotos de perfil subidas durante las pruebas
    const seedEmails = [...OWNERS, ...CAREGIVERS, ADMIN].map(u => u.email)
    const seedUsers = { email: { in: seedEmails } }
    const ids = (await prisma.user.findMany({ where: seedUsers, select: { id: true } })).map(u => u.id)
    await prisma.userAvatar.deleteMany({ where: { userId: { in: ids } } })
    await prisma.user.updateMany({ where: seedUsers, data: { avatarUrl: null } })
    await prisma.petPhoto.deleteMany({ where: { pet: { ownerId: { in: ids } } } })
    await prisma.caregiverPhoto.deleteMany({ where: { profile: { userId: { in: ids } } } })
    await prisma.pet.updateMany({ where: { ownerId: { in: ids } }, data: { photoUrl: null } })
  }

  if (await prisma.booking.count({ where: seedBookings }) === 0) {
    const cg1 = caregivers['cuidador1@prueba.com']
    const cg2 = caregivers['cuidador2@prueba.com']
    const cg3 = caregivers['cuidador3@prueba.com']
    const c1 = owners['cliente1@prueba.com']
    const c2 = owners['cliente2@prueba.com']
    const c3 = owners['cliente3@prueba.com']
    const price = (email) => CAREGIVERS.find(c => c.email === email).profile.pricePerNight

    const plan = [
      // Completada sin reseña: cliente1 puede calificar a cuidador1
      { owner: c1, caregiver: cg1, cgEmail: 'cuidador1@prueba.com', pet: 'Luna', from: -20, to: -16, status: 'COMPLETED' },
      // Completada con reseña: aparece en el perfil de cuidador2
      { owner: c1, caregiver: cg2, cgEmail: 'cuidador2@prueba.com', pet: 'Luna', from: -40, to: -35, status: 'COMPLETED', review: { rating: 5, comment: 'Elena cuidó a Luna como si fuera suya. Nos mandaba fotos todos los días.' } },
      // Confirmada que empieza hoy: cuidador1 puede "Iniciar cuidado"
      {
        owner: c1, caregiver: cg1, cgEmail: 'cuidador1@prueba.com', pet: 'Michi', from: 0, to: 3, status: 'CONFIRMED',
        // [quién escribe, texto, minutos atrás]; el último queda sin leer para cuidador1
        messages: [
          ['owner', '¡Hola Diego! Te escribo por la reserva de Michi.', 300],
          ['caregiver', 'Hola Ana, con gusto. ¿Hay algo que deba saber de Michi?', 290],
          ['owner', 'Es alérgico al pollo, te dejo su comida especial. Come dos veces al día.', 280],
          ['caregiver', 'Perfecto, anotado. ¿A qué hora lo traes?', 270],
          ['owner', 'Tipo 9 a. m. ¿Te sirve?', 20],
        ],
      },
      // Pendiente a futuro: cuidador1 puede aceptar o rechazar
      { owner: c2, caregiver: cg1, cgEmail: 'cuidador1@prueba.com', pet: 'Rocky', from: 7, to: 10, status: 'PENDING' },
      // Confirmada sin pagar: cliente2 puede pagarla (tarjetas de prueba)
      { owner: c2, caregiver: cg1, cgEmail: 'cuidador1@prueba.com', pet: 'Rocky', from: 14, to: 17, status: 'CONFIRMED', unpaid: true },
      // En curso: cuidador2 puede "Finalizar cuidado"
      {
        owner: c2, caregiver: cg2, cgEmail: 'cuidador2@prueba.com', pet: 'Copito', from: -2, to: 2, status: 'ACTIVE',
        messages: [
          ['caregiver', 'Hola Bruno, Copito llegó bien y ya comió heno fresco 🐰', 2000],
          ['owner', '¡Qué bien! Gracias por avisar.', 1990],
          ['caregiver', 'Hoy estuvo muy activo, le di un rato en el jardín.', 60],
        ],
      },
      // Cancelada
      { owner: c3, caregiver: cg3, cgEmail: 'cuidador3@prueba.com', pet: 'Kiwi', from: 5, to: 8, status: 'CANCELLED', cancellationReason: 'Cambio de planes de viaje' },
    ]

    for (const b of plan) {
      const nights = b.to - b.from
      const totalPrice = nights * price(b.cgEmail)
      const booking = await prisma.booking.create({
        data: {
          ownerId: b.owner.id,
          caregiverId: b.caregiver.id,
          petId: pets[b.pet].id,
          startDate: day(b.from),
          endDate: day(b.to),
          status: b.status,
          totalPrice,
          platformFee: Math.round(totalPrice * PLATFORM_FEE_PERCENT),
          cancellationReason: b.cancellationReason,
          // 5 días antes del inicio, pero nunca en el futuro
          createdAt: new Date(Math.min(Date.now() - DAY_MS, day(b.from).getTime() - 5 * DAY_MS)),
        },
      })
      // Pagada con la tarjeta de prueba: confirmadas (salvo las marcadas unpaid), en curso y completadas
      if (['CONFIRMED', 'ACTIVE', 'COMPLETED'].includes(b.status) && !b.unpaid) {
        await prisma.payment.create({
          data: {
            bookingId: booking.id,
            amount: totalPrice,
            gateway: 'simulado',
            gatewayRef: `SIM-SEED${String(booking.id).slice(0, 4).toUpperCase()}`,
            status: 'APPROVED',
            cardBrand: 'Visa',
            cardLast4: '4242',
            paidAt: new Date(Math.min(Date.now(), day(b.from).getTime() - DAY_MS)),
          },
        })
      }
      if (b.review) {
        await prisma.review.create({
          data: { bookingId: booking.id, reviewerId: b.owner.id, reviewedId: b.caregiver.id, ...b.review },
        })
      }
      // Conversación de ejemplo: todos leídos excepto el último mensaje
      for (const [i, [who, content, minutesAgo]] of (b.messages || []).entries()) {
        await prisma.message.create({
          data: {
            bookingId: booking.id,
            senderId: who === 'owner' ? b.owner.id : b.caregiver.id,
            content,
            isRead: i < b.messages.length - 1,
            sentAt: new Date(Date.now() - minutesAgo * 60000),
          },
        })
      }
    }
    console.log(`Reservas de prueba creadas: ${plan.length}`)
  } else {
    console.log('Las reservas de prueba ya existen (usa --reset para recrearlas)')
  }

  for (const cg of Object.values(caregivers)) await recomputeRating(cg.id)
  // (cuidador4 no tiene reservas; su rating queda en 0)

  console.log('\nCuentas de prueba listas (contraseña para todas: ' + TEST_PASSWORD + ')')
  console.table([
    ...OWNERS.map(o => ({ correo: o.email, rol: 'Cliente (dueño)', nombre: o.fullName })),
    ...CAREGIVERS.map(c => ({ correo: c.email, rol: c.pending ? 'Cuidador (en revisión)' : 'Cuidador', nombre: c.fullName })),
    { correo: ADMIN.email, rol: 'Administrador', nombre: ADMIN.fullName },
  ])
}

main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
