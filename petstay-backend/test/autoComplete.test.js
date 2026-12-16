const { describe, test } = require('node:test')
const assert = require('node:assert/strict')
const { api, prisma, createOwner, createCaregiver, createBooking, mails, waitFor, DAY_MS } = require('./helpers')
const { runAutoComplete } = require('../src/services/bookingAutoComplete.service')

describe('Cierre automático de reservas', () => {
  test('una reserva en curso se finaliza sola 2 días después de la entrega, con su ganancia y avisos', async () => {
    const owner = await createOwner()
    const cg = await createCaregiver()
    const overdue = await createBooking({ owner, caregiver: cg, from: -7, to: -3, status: 'ACTIVE', paid: true })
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
    assert.equal(earning.availableAt - done.completedAt, 5 * DAY_MS)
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

describe('Reembolso automático si el cuidador no inicia el cuidado', () => {
  test('pagada y sin iniciar: recordatorio una vez, luego reembolso completo al dueño y nada para el cuidador', async () => {
    const owner = await createOwner()
    const cg = await createCaregiver()
    // Llegó hace 2 días y se entrega mañana: toca el recordatorio, aún no el reembolso
    const late = await createBooking({ owner, caregiver: cg, from: -2, to: 1, status: 'CONFIRMED', paid: true })
    await runAutoComplete()
    assert.equal((await prisma.booking.findUnique({ where: { id: late.id } })).status, 'CONFIRMED')
    const reminder = await waitFor(() => mails(cg.user.email).find(m => /no has iniciado el cuidado de Firulais/.test(m.subject)))
    assert.ok(reminder, 'recordatorio al cuidador')
    assert.match(reminder.text, /responsabilidad del cuidador/)
    assert.ok(await waitFor(() => prisma.notification.findFirst({ where: { userId: cg.user.id, type: 'booking.notStartedReminder' } })))
    await runAutoComplete()
    await new Promise(r => setTimeout(r, 300))
    assert.equal(mails(cg.user.email).filter(m => /no has iniciado/.test(m.subject)).length, 1, 'el recordatorio sale una sola vez')

    // Pasan 2 días desde la entrega sin iniciar: reembolso
    const overdue = await createBooking({ owner, caregiver: cg, from: -8, to: -3, status: 'CONFIRMED', paid: true })
    await runAutoComplete()
    const after = await prisma.booking.findUnique({ where: { id: overdue.id }, include: { payment: true } })
    assert.equal(after.status, 'CANCELLED')
    assert.match(after.cancellationReason, /no inició el cuidado/)
    assert.equal(after.payment.status, 'VOIDED')
    assert.equal(await prisma.caregiverEarning.count({ where: { bookingId: overdue.id } }), 0, 'el cuidador no gana nada')
    assert.ok(await waitFor(() => mails(owner.user.email).some(m => /Te reembolsamos la reserva de Firulais/.test(m.subject))))
    const final = await waitFor(() => mails(cg.user.email).find(m => /Reserva reembolsada: Firulais/.test(m.subject)))
    assert.match(final.text, /no admite reclamaciones/)
  })

  test('sin pagar o ya iniciada no se reembolsa por esta regla', async () => {
    const owner = await createOwner()
    const cg = await createCaregiver()
    const unpaid = await createBooking({ owner, caregiver: cg, from: -8, to: -3, status: 'CONFIRMED' })
    const started = await createBooking({ owner, caregiver: cg, from: -9, to: -8, status: 'CONFIRMED', paid: true })
    assert.equal((await api('PATCH', `/bookings/${started.id}/start`, { token: cg.token })).status, 200)
    await runAutoComplete()
    const u = await prisma.booking.findUnique({ where: { id: unpaid.id } })
    assert.doesNotMatch(u.cancellationReason || '', /no inició el cuidado/)
    const s = await prisma.booking.findUnique({ where: { id: started.id }, include: { payment: true } })
    assert.equal(s.status, 'COMPLETED', 'la iniciada pero no finalizada se finaliza sola')
    assert.equal(s.payment.status, 'APPROVED')
  })
})
