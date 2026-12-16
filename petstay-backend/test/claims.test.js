const { describe, test } = require('node:test')
const assert = require('node:assert/strict')
const { api, prisma, createOwner, createAdmin, createCaregiver, createBooking, mails, waitFor } = require('./helpers')
const { samplePng } = require('../prisma/sampleDocuments')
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

  test('escalado: solo pasadas las 72 h y con una foto del dueño; el admin ve el chat y decide un reparto', async () => {
    const { owner, cg, booking } = await finishedBooking()
    const admin = await createAdmin()
    const { data: claim } = await openClaim(owner, booking, { requestedAmount: 100000 })
    const escalate = () => api('POST', `/claims/${claim.id}/escalate`, { token: owner.token })

    assert.match((await escalate()).data.error, /72 horas/, 'antes del plazo no se puede')
    assert.equal((await api('GET', `/admin/claims/${claim.id}`, { token: admin.token })).status, 404, 'el admin no ve el chat de un reclamo sin escalar')

    await prisma.claim.update({ where: { id: claim.id }, data: { negotiationEndsAt: new Date(Date.now() - 1000) } })
    assert.match((await escalate()).data.error, /al menos una foto/)
    assert.equal((await api('POST', `/claims/${claim.id}/escalate`, { token: cg.token })).status, 403, 'el cuidador no escala')

    const photo = await api('POST', `/messages/${booking.id}/photo`, { token: owner.token, body: samplePng(), headers: { 'Content-Type': 'image/png' } })
    assert.equal(photo.status, 201)
    await api('POST', `/messages/${booking.id}`, { token: cg.token, json: { content: 'Yo sí le di el heno.' } })
    const up = await escalate()
    assert.equal(up.status, 200, JSON.stringify(up.data))
    assert.equal(up.data.status, 'ESCALATED')
    assert.equal((await escalate()).status, 400)
    assert.ok(await waitFor(() => mails(cg.user.email).find(m => /pasó a PetStay/.test(m.subject))))
    assert.ok(await waitFor(() => mails(admin.user.email).find(m => /Reclamo por decidir/.test(m.subject))))
    assert.equal((await api('POST', `/claims/${claim.id}/accept`, { token: cg.token })).status, 400, 'escalado ya no se acepta: decide PetStay')
    assert.equal((await api('POST', `/messages/${booking.id}`, { token: cg.token, json: { content: 'Mi versión' } })).status, 201, 'el chat sigue abierto')

    // El escalado nunca vence solo
    await prisma.claim.update({ where: { id: claim.id }, data: { escalationEndsAt: new Date(Date.now() - 1000) } })
    await runAutoComplete()
    assert.equal((await prisma.claim.findUnique({ where: { id: claim.id } })).status, 'ESCALATED')

    // El admin: lista, detalle con el chat y la foto
    const list = (await api('GET', '/admin/claims', { token: admin.token })).data
    assert.ok(list.some(c => c.id === claim.id))
    assert.equal((await api('GET', '/admin/stats', { token: admin.token })).data.claims.escalated >= 1, true)
    const detail = (await api('GET', `/admin/claims/${claim.id}`, { token: admin.token })).data
    assert.equal(detail.messages.length, 3)
    const photoId = detail.messages.find(m => m.photo).photo.id
    const img = await api('GET', `/admin/claims/${claim.id}/photos/${photoId}`, { token: admin.token })
    assert.equal(img.status, 200)
    assert.equal(img.headers.get('content-type'), 'image/png')
    assert.equal((await api('GET', `/admin/claims/${claim.id}`, { token: owner.token })).status, 403, 'solo admins')

    // Decide: 25 % de los $200.000 al dueño = $50.000
    assert.equal((await api('PATCH', `/admin/claims/${claim.id}/decide`, { token: admin.token, json: { ownerPercent: 25, resolution: 'corta' } })).status, 400)
    const decided = await api('PATCH', `/admin/claims/${claim.id}/decide`, { token: admin.token, json: { ownerPercent: 25, resolution: 'Las fotos muestran la jaula sucia, pero el cuidado se cumplió en lo demás.' } })
    assert.equal(decided.status, 200, JSON.stringify(decided.data))
    assert.equal(decided.data.status, 'DECIDED')
    assert.equal(decided.data.refundAmount, 50000)
    assert.equal(decided.data.decidedBy.id, admin.user.id)
    assert.equal((await api('PATCH', `/admin/claims/${claim.id}/decide`, { token: admin.token, json: { ownerPercent: 0, resolution: 'Otra decisión distinta a la primera.' } })).status, 400, 'no se decide dos veces')

    const earning = await prisma.caregiverEarning.findUnique({ where: { bookingId: booking.id } })
    assert.equal(earning.amount, 150000 - 22500)
    assert.ok(await waitFor(() => mails(owner.user.email).find(m => /decidió tu reclamo/.test(m.subject))))
    assert.ok(await waitFor(() => mails(cg.user.email).find(m => /decidió el reclamo/.test(m.subject))))
    const seen = await myBooking(owner, booking)
    assert.equal(seen.claim.resolution, 'Las fotos muestran la jaula sucia, pero el cuidado se cumplió en lo demás.')
    assert.equal((await api('POST', `/messages/${booking.id}`, { token: cg.token, json: { content: 'Ok' } })).status, 400, 'decidido, el chat se cierra')
    await releaseNow(booking)
    assert.equal((await wallet(cg)).balance.available, 127500)
  })

  test('decisión a favor del cuidador: no hay reembolso y la ganancia queda completa', async () => {
    const { owner, cg, booking } = await finishedBooking()
    const { data: claim } = await openClaim(owner, booking)
    await prisma.claim.update({ where: { id: claim.id }, data: { status: 'ESCALATED', escalatedAt: new Date() } })
    const admin = await createAdmin()
    const r = await api('PATCH', `/admin/claims/${claim.id}/decide`, { token: admin.token, json: { ownerPercent: 0, resolution: 'El chat muestra que el cuidado se hizo como se acordó.' } })
    assert.equal(r.data.refundAmount, 0)
    assert.equal((await prisma.payment.findUnique({ where: { bookingId: booking.id } })).refundedAmount, 0)
    await releaseNow(booking)
    assert.equal((await wallet(cg)).balance.available, 170000)
  })
})
