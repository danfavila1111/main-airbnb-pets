// Cuentas de prueba para desarrollo.
//   npm run seed            crea/actualiza cuentas, perfiles y mascotas (y reservas si no existen)
//   npm run seed -- --reset además borra y recrea las reservas de prueba
//
// Todas las cuentas usan la contraseña TEST_PASSWORD.
require('dotenv').config()
const prisma = require('../src/config/db')
const { hashPassword } = require('../src/utils/hash')
const { sampleDocuments } = require('./sampleDocuments')
const { HOLD_DAYS } = require('../src/services/wallet.service')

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
    identity: { documentType: 'CC', documentNumber: '1010101001', experienceYears: 5, experience: 'Cuido perros y gatos de amigos y vecinos desde hace 5 años. He tenido perros toda mi vida y sé manejar paseos con varios a la vez.' },
    profile: {
      bio: 'Paseador y cuidador de perros y gatos desde hace 5 años. Vivo en una casa con patio cerrado y trabajo desde casa, así que tu mascota nunca estará sola.',
      city: 'Bogotá', locality: 'Chapinero', address: 'Chapinero Alto', pricePerNight: 55000, maxPets: 3, acceptedPetTypes: ['DOG', 'CAT'],
    },
  },
  {
    email: 'cuidador2@prueba.com', fullName: 'Elena Cuidadora', phone: '+573002220002',
    identity: { documentType: 'CC', documentNumber: '1010101002', experienceYears: 8, experience: 'Médica veterinaria con 8 años de práctica en clínica de pequeñas especies. Administro medicamentos y atiendo mascotas con enfermedades crónicas.' },
    profile: {
      bio: 'Veterinaria de profesión. Recibo todo tipo de mascotas y puedo administrar medicamentos. Apartamento amplio con zona verde cerca.',
      city: 'Bogotá', locality: 'Usaquén', address: 'Cedritos', pricePerNight: 70000, maxPets: 2, acceptedPetTypes: ['DOG', 'CAT', 'RABBIT', 'BIRD', 'OTHER'],
    },
  },
  {
    email: 'cuidador3@prueba.com', fullName: 'Fabián Cuidador', phone: '+573002220003',
    identity: { documentType: 'CE', documentNumber: 'E1234567', experienceYears: 3, experience: 'Trabajé 3 años en una tienda de mascotas exóticas cuidando aves, conejos y reptiles: limpieza de jaulas, terrarios y dietas.' },
    profile: {
      bio: 'Especialista en mascotas pequeñas: aves, conejos, hámsters y tortugas. Tengo experiencia con jaulas, terrarios y dietas especiales.',
      city: 'Bogotá', locality: 'Kennedy', address: 'Castilla', pricePerNight: 45000, maxPets: 4, acceptedPetTypes: ['BIRD', 'RABBIT', 'OTHER'],
    },
  },
  // En revisión: el administrador puede aprobarlo o rechazarlo (el seed lo deja pendiente cada vez)
  {
    email: 'cuidador4@prueba.com', fullName: 'Gloria Cuidadora', phone: '+573002220004', pending: true,
    identity: { documentType: 'CC', documentNumber: '1010101004', experienceYears: 2, experience: 'Paseo perros grandes en mi barrio hace 2 años y soy voluntaria en una fundación de rescate animal los fines de semana.' },
    profile: {
      bio: 'Estudiante de zootecnia. Me encantan los perros grandes y tengo un apartamento con balcón amplio cerca del parque Simón Bolívar.',
      city: 'Bogotá', locality: 'Teusaquillo', address: 'Galerías', pricePerNight: 50000, maxPets: 1, acceptedPetTypes: ['DOG'],
    },
  },
]

const ADMIN = { email: 'admin@prueba.com', fullName: 'Admin PetStay', phone: null }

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

  const admin = await upsertUser(ADMIN, 'ADMIN', passwordHash)

  const caregivers = {}
  for (const c of CAREGIVERS) {
    const user = await upsertUser(c, 'CAREGIVER', passwordHash)
    caregivers[c.email] = user
    // Todos cumplen los requisitos y ya enviaron su solicitud (cuidador4 queda en revisión)
    const submitted = new Date(Date.now() - 2 * DAY_MS)
    const review = {
      isApproved: !c.pending, approvedAt: c.pending ? null : submitted, rejectedAt: null, rejectionReason: null,
      submittedAt: submitted, dataConsentAt: submitted, suspendedAt: null, suspensionReason: null, documentsPurgedAt: null,
    }
    const profile = await prisma.caregiverProfile.upsert({
      where: { userId: user.id },
      update: { ...c.profile, ...c.identity, ...review },
      create: { ...c.profile, ...c.identity, userId: user.id, ...review },
    })
    for (const doc of sampleDocuments({ fullName: c.fullName, documentNumber: c.identity.documentNumber })) {
      await prisma.caregiverDocument.upsert({
        where: { profileId_type: { profileId: profile.id, type: doc.type } },
        update: { data: doc.data, mimeType: doc.mimeType },
        create: { ...doc, profileId: profile.id },
      })
    }
    // Certificados opcionales subidos durante las pruebas
    await prisma.caregiverDocument.deleteMany({ where: { profileId: profile.id, type: 'CERTIFICATE' } })
    // Calendario: cuidador1 tiene unos días bloqueados (del día +25 al +27)
    await prisma.caregiverUnavailability.deleteMany({ where: { profileId: profile.id } })
    if (c.email === 'cuidador1@prueba.com') {
      await prisma.caregiverUnavailability.create({ data: { profileId: profile.id, startDate: day(25), endDate: day(28), note: 'Viaje familiar' } })
    }
    // Historial: envió la solicitud y el admin del seed la aprobó una hora después
    await prisma.caregiverDecision.deleteMany({ where: { profileId: profile.id } })
    await prisma.caregiverDecision.create({ data: { profileId: profile.id, action: 'SUBMITTED', actorId: user.id, createdAt: submitted } })
    if (!c.pending) {
      await prisma.caregiverDecision.create({ data: { profileId: profile.id, action: 'APPROVED', actorId: admin.id, createdAt: new Date(submitted.getTime() + 60 * 60 * 1000) } })
    }
  }

  // Favoritos: cliente1 guardó a cuidador2
  const favProfile = await prisma.caregiverProfile.findUnique({ where: { userId: caregivers['cuidador2@prueba.com'].id } })
  await prisma.favorite.deleteMany({ where: { userId: { in: Object.values(owners).map(u => u.id) } } })
  await prisma.favorite.create({ data: { userId: owners['cliente1@prueba.com'].id, profileId: favProfile.id } })

  // Reservas de ejemplo en cada estado del ciclo
  const ownerIds = Object.values(owners).map(u => u.id)
  const seedBookings = { ownerId: { in: ownerIds } }

  if (reset) {
    const seedEmails = [...OWNERS, ...CAREGIVERS, ADMIN].map(u => u.email)
    // Cuentas @prueba.com creadas al probar (no son del seed): se borran con todo lo suyo, para que
    // sus reservas no ocupen el cupo de los cuidadores de prueba. Otros dominios no se tocan.
    const extraIds = (await prisma.user.findMany({
      where: { email: { endsWith: '@prueba.com', notIn: seedEmails } },
      select: { id: true },
    })).map(u => u.id)
    if (extraIds.length) {
      await deleteBookings({ OR: [{ ownerId: { in: extraIds } }, { caregiverId: { in: extraIds } }] })
      await prisma.caregiverProfile.deleteMany({ where: { userId: { in: extraIds } } })
      await prisma.pet.deleteMany({ where: { ownerId: { in: extraIds } } })
      await prisma.refreshToken.deleteMany({ where: { userId: { in: extraIds } } })
      await prisma.user.deleteMany({ where: { id: { in: extraIds } } })
      console.log(`Cuentas de prueba adicionales eliminadas: ${extraIds.length}`)
    }
    console.log(`Reservas de prueba eliminadas: ${await deleteBookings(seedBookings)}`)
    // Fotos de perfil subidas durante las pruebas
    const seedUsers = { email: { in: seedEmails } }
    const ids = (await prisma.user.findMany({ where: seedUsers, select: { id: true } })).map(u => u.id)
    await prisma.userAvatar.deleteMany({ where: { userId: { in: ids } } })
    await prisma.user.updateMany({ where: seedUsers, data: { avatarUrl: null } })
    await prisma.petPhoto.deleteMany({ where: { pet: { ownerId: { in: ids } } } })
    await prisma.caregiverPhoto.deleteMany({ where: { profile: { userId: { in: ids } } } })
    await prisma.pet.updateMany({ where: { ownerId: { in: ids } }, data: { photoUrl: null } })
    // Billetera: retiros y cuentas para retiros de las pruebas (las ganancias se borran con sus reservas)
    await prisma.payout.deleteMany({ where: { userId: { in: ids } } })
    await prisma.payoutAccount.deleteMany({ where: { userId: { in: ids } } })
    // Faltas de conducta de las pruebas (strike.service.js); una cuenta bloqueada por faltas vuelve a quedar activa
    await prisma.conductStrike.deleteMany({ where: { userId: { in: ids } } })
    await prisma.user.updateMany({ where: seedUsers, data: { isActive: true } })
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
      // Completada con un reporte abierto: aparece en Reportes del panel de administración
      {
        owner: c2, caregiver: cg1, cgEmail: 'cuidador1@prueba.com', pet: 'Rocky', from: -12, to: -9, status: 'COMPLETED',
        report: { reason: 'MISCONDUCT', description: 'Cuando fui a recoger a Rocky llegó dos horas tarde y no contestaba los mensajes. Además Rocky volvió con la pata lastimada y no me avisó.' },
      },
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
      // Completada con un reporte del cuidador sobre el dueño
      {
        owner: c3, caregiver: cg2, cgEmail: 'cuidador2@prueba.com', pet: 'Kiwi', from: -9, to: -7, status: 'COMPLETED',
        report: { by: 'caregiver', reason: 'LATE_PICKUP', description: 'El dueño recogió a Kiwi un día y medio después de lo acordado y no respondía el teléfono.' },
      },
      // Completada hace un día: su ganancia sigue en espera en la billetera de cuidador2
      { owner: c3, caregiver: cg2, cgEmail: 'cuidador2@prueba.com', pet: 'Kiwi', from: -4, to: -1, status: 'COMPLETED' },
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
          // Finalizada el día de entrega
          completedAt: b.status === 'COMPLETED' ? day(b.to) : null,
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
      // Ganancia del cuidador (services/wallet.service.js): se libera HOLD_DAYS días después de finalizar,
      // salvo con un reporte abierto del dueño (la de Rocky queda retenida)
      if (b.status === 'COMPLETED' && !b.unpaid) {
        await prisma.caregiverEarning.create({
          data: {
            bookingId: booking.id,
            caregiverId: b.caregiver.id,
            amount: totalPrice - Math.round(totalPrice * PLATFORM_FEE_PERCENT),
            availableAt: new Date(day(b.to).getTime() + HOLD_DAYS * DAY_MS),
          },
        })
      }
      if (b.report) {
        await prisma.report.create({
          data: b.report.by === 'caregiver'
            ? { bookingId: booking.id, reporterId: b.caregiver.id, reportedId: b.owner.id, reason: b.report.reason, description: b.report.description }
            : { bookingId: booking.id, reporterId: b.owner.id, reportedId: b.caregiver.id, reason: b.report.reason, description: b.report.description },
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

  // Centro de notificaciones: unas de ejemplo para la campana (se recrean en cada ejecución)
  const ago = (minutes) => new Date(Date.now() - minutes * 60000)
  const sampleNotifications = [
    [caregivers['cuidador1@prueba.com'], 'booking.created', '¡Tienes una nueva solicitud de cuidado!', 'Ana Cliente quiere dejar a Luna contigo. Acéptala o recházala antes de la fecha de inicio.', '/my-bookings?status=PENDING', 25, null],
    [caregivers['cuidador1@prueba.com'], 'booking.paid', 'El dueño pagó la reserva', 'La reserva quedó asegurada: ya puedes iniciar el cuidado en la fecha acordada.', '/my-bookings?status=CONFIRMED', 60 * 26, ago(60 * 20)],
    [owners['cliente1@prueba.com'], 'booking.confirmed', '¡Tu reserva fue confirmada!', 'El cuidador aceptó tu solicitud. Paga para asegurar la reserva.', '/my-bookings?status=CONFIRMED', 90, null],
    [owners['cliente1@prueba.com'], 'booking.completed', 'El cuidado terminó', '¿Cómo te fue? Califica al cuidador para ayudar a otros dueños.', '/my-bookings?status=COMPLETED', 60 * 50, ago(60 * 40)],
    [admin, 'admin.application', 'Hay una nueva solicitud de cuidador', 'Gloria Cuidadora envió su solicitud para ser cuidador. Revisa sus datos y documentos.', '/admin/caregivers', 45, null],
  ]
  const notifiedIds = [...new Set(sampleNotifications.map(([user]) => user.id))]
  await prisma.notification.deleteMany({ where: { userId: { in: notifiedIds } } })
  await prisma.notification.createMany({
    data: sampleNotifications.map(([user, type, title, body, link, minutes, readAt]) => ({ userId: user.id, type, title, body, link, createdAt: ago(minutes), readAt }))
  })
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
