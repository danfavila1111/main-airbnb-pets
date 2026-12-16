const { describe, test } = require('node:test')
const assert = require('node:assert/strict')
const { api, prisma, createOwner, createCaregiver, createBooking, mails, waitFor } = require('./helpers')
const { runAutoComplete } = require('../src/services/bookingAutoComplete.service')

// 4 noches de $50.000 = $200.000 pagados; ganancia = $170.000 (15 % de comisión)
const finishedBooking = async () => {
  const owner = await createOwner()
  const cg = await createCaregiver()
  const booking = await createBooking({ owner, caregiver: cg, from: -4, to: 0, status: 'ACTIVE', paid: true })
  assert.equal((await api('PATCH', `/bookings/${booking.id}/complete`, { token: cg.token })).status, 200)
  return { owner, cg, booking }
}
const CLAIM = { reason: 'NOT_AS_AGREED', description: 'No le dieron la comida que acordamos y volvió sin bañar.', requestedAmount: 60000 }
const openClaim = (owner, booking, data = {}) => api('POST', '/claims', { token: owner.token, json: { bookingId: booking.id, ...CLAIM, ...data } })
const myBooking = async (user, booking, path = '/bookings') => (await api('GET', path, { token: user.token })).data.find(b => b.id === booking.id)
const wallet = async (cg) => (await api('GET', '/wallet', { token: cg.token })).data
const releaseNow = (booking) => prisma.caregiverEarning.update({ where: { bookingId: booking.id }, data: { availableAt: new Date(Date.now() - 1000) } })

describe('Reclamos del dueño', () => {
  test('lo abre el dueño, lo ve el cuidador, congela la ganancia y reabre el chat', async () => {
    const { owner, cg, booking } = await finishedBooking()
    const before = await myBooking(owner, booking)
    assert.ok(before.claimDeadline, 'el dueño ve hasta cuándo puede reclamar')

    const chatClosed = await api('POST', `/messages/${booking.id}`, { token: owner.token, json: { content: 'Hola' } })
    assert.equal(chatClosed.status, 400, 'sin reclamo el chat está cerrado')

    // Validaciones: monto mayor a lo pagado, cuidador que intenta abrirlo, otro dueño
    assert.equal((await openClaim(owner, booking, { requestedAmount: 250000 })).status, 400)
    assert.equal((await api('POST', '/claims', { token: cg.token, json: { bookingId: booking.id, ...CLAIM } })).status, 403)
    assert.equal((await openClaim(await createOwner(), booking)).status, 404)

    const r = await openClaim(owner, booking)
    assert.equal(r.status, 201, JSON.stringify(r.data))
    assert.equal(r.data.status, 'OPEN')
    assert.ok(new Date(r.data.negotiationEndsAt) - Date.now() > 71 * 3600 * 1000)
    assert.equal((await openClaim(owner, booking)).status, 400, 'uno por reserva')

    const seen = await myBooking(cg, booking)
    assert.equal(seen.claim.status, 'OPEN', 'el cuidador ve el reclamo')
    assert.equal(seen.claim.requestedAmount, 60000)
    assert.ok(await waitFor(() => mails(cg.user.email).find(m => /abrió un reclamo/.test(m.subject))), 'le llega el aviso')

    assert.equal((await api('POST', `/messages/${booking.id}`, { token: cg.token, json: { content: 'Hablemos' } })).status, 201, 'el chat se reabre')
    const convo = (await api('GET', '/messages', { token: owner.token })).data.find(c => c.bookingId === booking.id)
    assert.equal(convo.isOpen, true)

    // Pasa la retención: la ganancia sigue congelada
    await releaseNow(booking)
    let w = await wallet(cg)
    assert.equal(w.balance.available, 0)
    assert.equal(w.earnings[0].state, 'claim')

    // El dueño lo retira: se libera completa y el chat vuelve a cerrarse
    const withdrawn = await api('POST', `/claims/${r.data.id}/withdraw`, { token: owner.token })
    assert.equal(withdrawn.data.status, 'WITHDRAWN')
    assert.equal((await api('POST', `/claims/${r.data.id}/withdraw`, { token: owner.token })).status, 400)
    w = await wallet(cg)
    assert.equal(w.balance.available, 170000)
    assert.equal((await api('POST', `/messages/${booking.id}`, { token: cg.token, json: { content: 'Gracias' } })).status, 400)
    assert.equal((await myBooking(owner, booking)).claimDeadline, null, 'no se puede reclamar otra vez')
  })

  test('el cuidador acepta el reembolso parcial: baja su ganancia y la comisión, y el dueño recibe el dinero', async () => {
    const { owner, cg, booking } = await finishedBooking()
    const { data: claim } = await openClaim(owner, booking)
    assert.equal((await api('POST', `/claims/${claim.id}/accept`, { token: owner.token })).status, 403, 'el dueño no acepta su propio reclamo')
    assert.equal((await api('POST', `/claims/${claim.id}/accept`, { token: (await createCaregiver()).token })).status, 404)

    const ok = await api('POST', `/claims/${claim.id}/accept`, { token: cg.token })
    assert.equal(ok.status, 200)
    assert.equal(ok.data.status, 'ACCEPTED')
    assert.equal(ok.data.refundAmount, 60000)

    const payment = await prisma.payment.findUnique({ where: { bookingId: booking.id } })
    assert.equal(payment.refundedAmount, 60000)
    assert.equal(payment.status, 'APPROVED', 'reembolso parcial: el pago sigue aprobado')
    const earning = await prisma.caregiverEarning.findUnique({ where: { bookingId: booking.id } })
    assert.equal(earning.amount, 140000 - 21000, 'quedan $140.000: comisión 15 % = $21.000')
    assert.ok(await waitFor(() => mails(owner.user.email).find(m => /aceptó tu reclamo/.test(m.subject))))

    await releaseNow(booking)
    assert.equal((await wallet(cg)).balance.available, 119000)
  })

  test('un reembolso por el total anula el pago y deja la ganancia en cero', async () => {
    const { owner, cg, booking } = await finishedBooking()
    const { data: claim } = await openClaim(owner, booking, { requestedAmount: 200000 })
    await api('POST', `/claims/${claim.id}/accept`, { token: cg.token })
    const payment = await prisma.payment.findUnique({ where: { bookingId: booking.id } })
    assert.equal(payment.status, 'VOIDED')
    assert.equal((await prisma.caregiverEarning.findUnique({ where: { bookingId: booking.id } })).amount, 0)
  })

  test('no se puede reclamar con la ganancia ya liberada ni sobre reservas sin finalizar', async () => {
    const { owner, booking } = await finishedBooking()
    await releaseNow(booking)
    const cg = await createCaregiver()
    assert.equal((await myBooking(owner, booking)).claimDeadline, null)
    assert.equal((await openClaim(owner, booking)).status, 400)

    const active = await createBooking({ owner, caregiver: cg, from: -2, to: 1, status: 'ACTIVE', paid: true })
    assert.equal((await openClaim(owner, active)).status, 400)
  })

  test('si nadie lo escala a tiempo se cierra solo a favor del cuidador', async () => {
    const { owner, cg, booking } = await finishedBooking()
    const { data: claim } = await openClaim(owner, booking)
    await prisma.claim.update({ where: { id: claim.id }, data: { negotiationEndsAt: new Date(Date.now() - 2000), escalationEndsAt: new Date(Date.now() - 1000) } })
    await runAutoComplete()
    const closed = await prisma.claim.findUnique({ where: { id: claim.id } })
    assert.equal(closed.status, 'EXPIRED')
    assert.equal(closed.refundAmount, 0)
    assert.equal((await api('POST', `/claims/${claim.id}/accept`, { token: cg.token })).status, 400)
    assert.ok(await waitFor(() => mails(owner.user.email).find(m => /Se cerró tu reclamo/.test(m.subject))))
    assert.ok(await waitFor(() => mails(cg.user.email).find(m => /Se cerró el reclamo/.test(m.subject))))
    await releaseNow(booking)
    assert.equal((await wallet(cg)).balance.available, 170000)
  })
})
