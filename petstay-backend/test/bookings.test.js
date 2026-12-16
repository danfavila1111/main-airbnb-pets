const { describe, test } = require('node:test')
const assert = require('node:assert/strict')
const { api, prisma, isoDay, day, createOwner, createCaregiver, createBooking, mails, waitFor, TEST_CARD } = require('./helpers')

const book = (owner, caregiver, from = 3, to = 5) => api('POST', '/bookings', {
  token: owner.token,
  json: { caregiverId: caregiver.user.id, petId: owner.pet.id, startDate: isoDay(from), endDate: isoDay(to) },
})

describe('Ciclo de una reserva', () => {
  test('reservar → confirmar → pagar → iniciar → finalizar → reseña', async () => {
    const owner = await createOwner()
    const caregiver = await createCaregiver({ pricePerNight: 60000 })

    const created = await book(owner, caregiver, 0, 3)
    assert.equal(created.status, 201, JSON.stringify(created.data))
    assert.equal(created.data.status, 'PENDING')
    assert.equal(created.data.totalPrice, 180000)
    assert.equal(created.data.platformFee, 27000)
    const id = created.data.id
    assert.ok(await waitFor(() => mails(caregiver.user.email).some(m => /solicitud/i.test(m.subject))), 'aviso al cuidador')

    // El dueño no puede pagar antes de que el cuidador confirme
    assert.equal((await api('POST', `/bookings/${id}/pay`, { token: owner.token, json: TEST_CARD })).status, 400)
    assert.equal((await api('PATCH', `/bookings/${id}/confirm`, { token: owner.token })).status, 403, 'solo el cuidador confirma')
    assert.equal((await api('PATCH', `/bookings/${id}/confirm`, { token: caregiver.token })).data.status, 'CONFIRMED')

    // Sin pago no se puede iniciar
    const unpaid = await api('PATCH', `/bookings/${id}/start`, { token: caregiver.token })
    assert.equal(unpaid.status, 400)
    assert.match(unpaid.data.error, /no ha pagado/)

    const declined = await api('POST', `/bookings/${id}/pay`, { token: owner.token, json: { ...TEST_CARD, cardNumber: '4000 0000 0000 0002' } })
    assert.equal(declined.status, 402)
    const paid = await api('POST', `/bookings/${id}/pay`, { token: owner.token, json: TEST_CARD })
    assert.equal(paid.status, 200, JSON.stringify(paid.data))
    const payment = await prisma.payment.findUnique({ where: { bookingId: id } })
    assert.equal(payment.status, 'APPROVED')
    assert.equal(payment.cardLast4, '4242')
    assert.equal(Object.keys(payment).some(k => /cardNumber|cvc/i.test(k)), false, 'no se guarda la tarjeta')
    assert.equal((await api('POST', `/bookings/${id}/pay`, { token: owner.token, json: TEST_CARD })).status, 400, 'no se paga dos veces')

    assert.equal((await api('PATCH', `/bookings/${id}/start`, { token: caregiver.token })).data.status, 'ACTIVE')
    // No se puede reseñar hasta que termine
    assert.equal((await api('POST', '/reviews', { token: owner.token, json: { bookingId: id, rating: 5 } })).status, 400)
    assert.equal((await api('PATCH', `/bookings/${id}/complete`, { token: caregiver.token })).data.status, 'COMPLETED')

    const review = await api('POST', '/reviews', { token: owner.token, json: { bookingId: id, rating: 4, comment: 'Muy buen cuidado, lo recomiendo.' } })
    assert.equal(review.status, 201, JSON.stringify(review.data))
    assert.equal((await api('POST', '/reviews', { token: owner.token, json: { bookingId: id, rating: 5 } })).status, 400, 'una reseña por reserva')
    const profile = await prisma.caregiverProfile.findUnique({ where: { id: caregiver.profile.id } })
    assert.equal(profile.ratingAvg, 4)
  })

  test('no se puede iniciar antes de la fecha de llegada', async () => {
    const owner = await createOwner()
    const caregiver = await createCaregiver()
    const booking = await createBooking({ owner, caregiver, from: 5, to: 7, status: 'CONFIRMED', paid: true })
    const r = await api('PATCH', `/bookings/${booking.id}/start`, { token: caregiver.token })
    assert.equal(r.status, 400)
    assert.match(r.data.error, /fecha de llegada/)
  })

  test('validaciones al reservar', async () => {
    const owner = await createOwner()
    const caregiver = await createCaregiver()

    const past = await book(owner, caregiver, -3, -1)
    assert.equal(past.status, 400)
    assert.ok(past.data.fields.startDate)
    const backwards = await book(owner, caregiver, 5, 3)
    assert.ok(backwards.data.fields.endDate)
    assert.ok((await book(owner, caregiver, 1, 70)).data.fields.endDate, 'máximo 60 noches')

    const pending = await createCaregiver({ status: 'pending' })
    assert.match((await book(owner, pending)).data.error, /no disponible/)
    const suspended = await createCaregiver({ status: 'suspended' })
    assert.match((await book(owner, suspended)).data.error, /no disponible/)

    const other = await createOwner()
    const notMine = await api('POST', '/bookings', { token: owner.token, json: { caregiverId: caregiver.user.id, petId: other.pet.id, startDate: isoDay(3), endDate: isoDay(5) } })
    assert.match(notMine.data.error, /Mascota no encontrada/)

    const birdKeeper = await createCaregiver()
    await prisma.caregiverProfile.update({ where: { id: birdKeeper.profile.id }, data: { acceptedPetTypes: ['BIRD'] } })
    assert.match((await book(owner, birdKeeper)).data.error, /no acepta perros/)

    assert.equal((await book(owner, caregiver, 10, 12)).status, 201)
    assert.match((await book(owner, caregiver, 11, 13)).data.error, /ya tiene una reserva/, 'la mascota no puede estar en dos reservas a la vez')
  })

  test('el cuidador atiende como máximo maxPets mascotas a la vez', async () => {
    const caregiver = await createCaregiver() // maxPets: 2
    for (let i = 0; i < 2; i++) assert.equal((await book(await createOwner(), caregiver, 20, 22)).status, 201)
    const full = await book(await createOwner(), caregiver, 21, 23)
    assert.match(full.data.error, /cupo/)
  })

  test('sin correo verificado no se puede reservar', async () => {
    const owner = await createOwner({ verified: false })
    const caregiver = await createCaregiver()
    assert.equal((await book(owner, caregiver)).status, 403)
  })

  test('cancelar una reserva pagada la anula (VOIDED)', async () => {
    const owner = await createOwner()
    const caregiver = await createCaregiver()
    const booking = await createBooking({ owner, caregiver, from: 4, to: 6, status: 'CONFIRMED', paid: true })
    const r = await api('PATCH', `/bookings/${booking.id}/cancel`, { token: owner.token, json: { reason: 'Cambio de planes' } })
    assert.equal(r.status, 200, JSON.stringify(r.data))
    assert.equal(r.data.status, 'CANCELLED')
    const payment = await prisma.payment.findUnique({ where: { bookingId: booking.id } })
    assert.equal(payment.status, 'VOIDED')
    assert.equal((await api('PATCH', `/bookings/${booking.id}/cancel`, { token: owner.token, json: {} })).status, 400)
  })

  test('vencen solas: pendiente sin respuesta y confirmada sin pago al pasar la fecha de inicio', async () => {
    const owner = await createOwner()
    const caregiver = await createCaregiver()
    const pending = await createBooking({ owner, caregiver, from: -3, to: -1, status: 'PENDING' })
    const confirmed = await createBooking({ owner, caregiver, from: -3, to: 2, status: 'CONFIRMED' })
    const paid = await createBooking({ owner, caregiver, from: -3, to: 2, status: 'CONFIRMED', paid: true })

    const list = (await api('GET', '/bookings', { token: owner.token })).data
    const status = (b) => list.find(x => x.id === b.id).status
    assert.equal(status(pending), 'CANCELLED')
    assert.equal(status(confirmed), 'CANCELLED')
    assert.equal(status(paid), 'CONFIRMED', 'una pagada no vence')
  })

  test('solo los participantes ven y escriben en el chat de la reserva', async () => {
    const owner = await createOwner()
    const caregiver = await createCaregiver()
    const stranger = await createOwner()
    const booking = await createBooking({ owner, caregiver, from: 2, to: 4, status: 'CONFIRMED' })

    const sent = await api('POST', `/messages/${booking.id}`, { token: owner.token, json: { content: 'Hola, ¿a qué hora llego?' } })
    assert.equal(sent.status, 201, JSON.stringify(sent.data))
    const read = await api('GET', `/messages/${booking.id}`, { token: caregiver.token })
    assert.equal(read.status, 200)
    assert.ok(JSON.stringify(read.data).includes('¿a qué hora llego?'))
    assert.ok([403, 404].includes((await api('GET', `/messages/${booking.id}`, { token: stranger.token })).status))
    assert.ok([403, 404].includes((await api('POST', `/messages/${booking.id}`, { token: stranger.token, json: { content: 'Hola' } })).status))
  })

  test('la fecha se guarda como medianoche UTC del día elegido', async () => {
    const owner = await createOwner()
    const caregiver = await createCaregiver()
    const r = await book(owner, caregiver, 30, 32)
    assert.equal(new Date(r.data.startDate).getTime(), day(30).getTime())
  })
})
