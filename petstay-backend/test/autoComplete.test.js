const { describe, test } = require('node:test')
const assert = require('node:assert/strict')
const { api, prisma, createOwner, createCaregiver, createBooking, mails, waitFor, DAY_MS } = require('./helpers')
const { runAutoComplete } = require('../src/services/bookingAutoComplete.service')

describe('Cierre automático de reservas', () => {
  test('una reserva en curso se finaliza sola 2 días después de la entrega, con su ganancia y avisos', async () => {
    const owner = await createOwner()
    const cg = await createCaregiver()
    const overdue = await createBooking({ owner, caregiver: cg, from: -6, to: -2, status: 'ACTIVE', paid: true })
    const recent = await createBooking({ owner, caregiver: cg, from: -4, to: -1, status: 'ACTIVE', paid: true })
    const future = await createBooking({ owner, caregiver: cg, from: -1, to: 2, status: 'ACTIVE', paid: true })

    const closed = await runAutoComplete()
    assert.ok(closed >= 1)

    const done = await prisma.booking.findUnique({ where: { id: overdue.id } })
    assert.equal(done.status, 'COMPLETED')
    assert.equal(done.autoCompleted, true)
    assert.ok(done.completedAt)
    for (const b of [recent, future]) {
      assert.equal((await prisma.booking.findUnique({ where: { id: b.id } })).status, 'ACTIVE', 'aún no pasan 2 días desde la entrega')
    }

    // Su ganancia nace y espera 3 días como si la hubiera finalizado el cuidador
    const earning = await prisma.caregiverEarning.findUnique({ where: { bookingId: overdue.id } })
    assert.equal(earning.amount, 4 * 50000 * 0.85)
    assert.equal(earning.availableAt - done.completedAt, 3 * DAY_MS)
    assert.equal((await api('GET', '/wallet', { token: cg.token })).data.balance.pending, 170000)

    // El dueño ya puede dejar su reseña
    const review = await api('POST', '/reviews', { token: owner.token, json: { bookingId: overdue.id, rating: 5, comment: 'Todo salió muy bien con el cuidado de mi perro.' } })
    assert.equal(review.status, 201, JSON.stringify(review.data))

    assert.ok(await waitFor(() => mails(cg.user.email).some(m => /Finalizamos la reserva de Firulais/.test(m.subject))))
    assert.ok(await waitFor(() => mails(owner.user.email).some(m => /¿Cómo le fue a Firulais/.test(m.subject) && /la dimos por finalizada/.test(m.text))))
    assert.ok(await waitFor(() => prisma.notification.findFirst({ where: { userId: cg.user.id, type: 'booking.autoCompleted' } })))

    // Volver a correrlo no la cierra dos veces ni crea otra ganancia
    await runAutoComplete()
    assert.equal(await prisma.caregiverEarning.count({ where: { bookingId: overdue.id } }), 1)
  })

  test('si el cuidador la finaliza él mismo no queda marcada como automática', async () => {
    const owner = await createOwner()
    const cg = await createCaregiver()
    const b = await createBooking({ owner, caregiver: cg, from: -6, to: -3, status: 'ACTIVE', paid: true })
    assert.equal((await api('PATCH', `/bookings/${b.id}/complete`, { token: cg.token })).status, 200)
    await runAutoComplete()
    const after = await prisma.booking.findUnique({ where: { id: b.id } })
    assert.equal(after.status, 'COMPLETED')
    assert.equal(after.autoCompleted, false)
    assert.equal(await prisma.caregiverEarning.count({ where: { bookingId: b.id } }), 1)
  })
})
