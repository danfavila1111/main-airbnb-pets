const { describe, test } = require('node:test')
const assert = require('node:assert/strict')
const { api, prisma, createOwner, createAdmin, createCaregiver, createBooking, mails, waitFor, DAY_MS } = require('./helpers')

const BANK = { method: 'SAVINGS', bankCode: 'BANCOLOMBIA', accountNumber: '123-456-7890', password: 'Prueba123@' }

// Cuidador con una reserva completada y pagada cuya ganancia ya se liberó (amount = (to - from) * 50.000 - 15 %)
const caregiverWithBalance = async ({ nights = 4, account = BANK } = {}) => {
  const owner = await createOwner()
  const cg = await createCaregiver()
  const booking = await createBooking({ owner, caregiver: cg, from: -(nights + 5), to: -5, status: 'ACTIVE', paid: true })
  assert.equal((await api('PATCH', `/bookings/${booking.id}/complete`, { token: cg.token })).status, 200)
  await prisma.caregiverEarning.update({ where: { bookingId: booking.id }, data: { availableAt: new Date(Date.now() - 1000) } })
  if (account) assert.equal((await api('PUT', '/wallet/account', { token: cg.token, json: account })).status, 200)
  return { owner, cg, booking, earned: nights * 50000 * 0.85 }
}

const wallet = async (cg) => (await api('GET', '/wallet', { token: cg.token })).data

// Pide el retiro y devuelve el código que llegó por correo
const requestCode = async (cg, amount) => {
  const before = mails(cg.user.email).length
  const r = await api('POST', '/wallet/payouts', { token: cg.token, json: { amount, password: 'Prueba123@' } })
  assert.equal(r.status, 201, JSON.stringify(r.data))
  const mail = await waitFor(() => mails(cg.user.email).slice(before).find(m => /Tu código para retirar/.test(m.subject)))
  assert.ok(mail, 'llega el código por correo')
  return { id: r.data.id, code: mail.subject.match(/(\d{6})$/)[1] }
}

describe('Billetera del cuidador', () => {
  test('al finalizar nace la ganancia en espera; se libera a los 3 días; un reporte abierto del dueño la retiene', async () => {
    const owner = await createOwner()
    const cg = await createCaregiver()
    const booking = await createBooking({ owner, caregiver: cg, from: -4, to: 0, status: 'ACTIVE', paid: true })
    const done = await api('PATCH', `/bookings/${booking.id}/complete`, { token: cg.token })
    assert.equal(done.status, 200)
    assert.ok(done.data.completedAt)
    assert.match((await api('PATCH', `/bookings/${booking.id}/complete`, { token: cg.token })).data.error, /finalizad|en curso/)
    assert.equal(await prisma.caregiverEarning.count({ where: { bookingId: booking.id } }), 1, 'una sola ganancia')

    let w = await wallet(cg)
    assert.equal(w.balance.pending, 170000, '4 noches de $50.000 menos el 15 %')
    assert.equal(w.balance.available, 0)
    assert.equal(w.earnings[0].state, 'pending')
    const earning = await prisma.caregiverEarning.findUnique({ where: { bookingId: booking.id } })
    const hold = earning.availableAt - new Date(done.data.completedAt)
    assert.equal(hold, 3 * DAY_MS)

    // Pasan los 3 días con un reporte abierto del dueño: sigue retenida
    await prisma.caregiverEarning.update({ where: { id: earning.id }, data: { availableAt: new Date(Date.now() - 1000) } })
    const report = await api('POST', '/reports', { token: owner.token, json: { bookingId: booking.id, reason: 'MISTREATMENT', description: 'La mascota volvió con una herida y el cuidador no me avisó nada.' } })
    assert.equal(report.status, 201)
    w = await wallet(cg)
    assert.equal(w.balance.available, 0)
    assert.equal(w.earnings[0].state, 'held')

    // El admin lo resuelve: se libera
    const admin = await createAdmin()
    await api('PATCH', `/admin/reports/${report.data.id}/resolve`, { token: admin.token, json: { outcome: 'DISMISSED', resolution: 'Revisamos el caso y no encontramos pruebas del problema.' } })
    w = await wallet(cg)
    assert.equal(w.balance.available, 170000)
    assert.equal(w.earnings[0].state, 'available')
  })

  test('un reporte del cuidador sobre el dueño no retiene su propia ganancia', async () => {
    const owner = await createOwner()
    const cg = await createCaregiver()
    const booking = await createBooking({ owner, caregiver: cg, from: -6, to: -4, status: 'ACTIVE', paid: true })
    await api('PATCH', `/bookings/${booking.id}/complete`, { token: cg.token })
    await prisma.caregiverEarning.update({ where: { bookingId: booking.id }, data: { availableAt: new Date(Date.now() - 1000) } })
    const r = await api('POST', '/reports', { token: cg.token, json: { bookingId: booking.id, reason: 'LATE_PICKUP', description: 'El dueño recogió a la mascota un día después de lo acordado.' } })
    assert.equal(r.status, 201, JSON.stringify(r.data))
    assert.equal((await wallet(cg)).balance.available, 85000)
  })

  test('cuenta para retiros: contraseña, validaciones, número privado; cambiarla la congela 24 h y avisa', async () => {
    const { cg } = await caregiverWithBalance({ account: null })
    assert.match((await wallet(cg)).blockReason, /Registra la cuenta/)

    const wrong = await api('PUT', '/wallet/account', { token: cg.token, json: { ...BANK, password: 'otra' } })
    assert.equal(wrong.status, 400)
    assert.ok(wrong.data.fields.password)
    const noBank = await api('PUT', '/wallet/account', { token: cg.token, json: { ...BANK, bankCode: 'NO_EXISTE' } })
    assert.ok(noBank.data.fields.bankCode)
    const badNequi = await api('PUT', '/wallet/account', { token: cg.token, json: { method: 'NEQUI', accountNumber: '12345', password: 'Prueba123@' } })
    assert.ok(badNequi.data.fields.accountNumber)

    const saved = await api('PUT', '/wallet/account', { token: cg.token, json: BANK })
    assert.equal(saved.status, 200, JSON.stringify(saved.data))
    assert.equal(saved.data.accountLast4, '7890')
    assert.equal(saved.data.holderName, cg.user.fullName, 'a nombre del titular de la cuenta')
    assert.equal(saved.data.accountNumber, undefined)
    let w = await wallet(cg)
    assert.equal(w.blockReason, null, 'la primera cuenta sirve enseguida')
    assert.equal(JSON.stringify(w).includes('1234567890'), false, 'nunca se devuelve el número completo')
    assert.equal((await prisma.payoutAccount.findUnique({ where: { userId: cg.user.id }, omit: { accountNumber: false } })).accountNumber, '1234567890')
    assert.ok(await waitFor(() => mails(cg.user.email).some(m => /Registraste tu cuenta/.test(m.subject))))

    // Cambiarla a Nequi: 24 h sin retiros, aviso por correo y en la campana
    const changed = await api('PUT', '/wallet/account', { token: cg.token, json: { method: 'NEQUI', accountNumber: '310 555 1234', password: 'Prueba123@' } })
    assert.equal(changed.status, 200)
    assert.equal(changed.data.bankCode, null)
    assert.ok(new Date(changed.data.activeFrom) > new Date(Date.now() + 23 * 60 * 60 * 1000))
    w = await wallet(cg)
    assert.match(w.blockReason, /tu cuenta nueva recibe retiros desde/)
    assert.ok(await waitFor(() => mails(cg.user.email).some(m => /Se cambió tu cuenta/.test(m.subject))))
    assert.ok(await waitFor(() => prisma.notification.findFirst({ where: { userId: cg.user.id, type: 'wallet.accountChanged' } })))
    const blocked = await api('POST', '/wallet/payouts', { token: cg.token, json: { amount: 50000, password: 'Prueba123@' } })
    assert.equal(blocked.status, 400)
  })

  test('retiro completo: contraseña + código por correo; se procesa solo y descuenta el saldo', async () => {
    const { cg, earned } = await caregiverWithBalance()
    assert.equal((await wallet(cg)).balance.available, earned)

    const low = await api('POST', '/wallet/payouts', { token: cg.token, json: { amount: 49999, password: 'Prueba123@' } })
    assert.match(low.data.error, /mínimo/)
    const high = await api('POST', '/wallet/payouts', { token: cg.token, json: { amount: earned + 1, password: 'Prueba123@' } })
    assert.match(high.data.error, /saldo disponible/)
    const badPass = await api('POST', '/wallet/payouts', { token: cg.token, json: { amount: 50000, password: 'mala' } })
    assert.ok(badPass.data.fields.password)

    const { id, code } = await requestCode(cg, 100000)
    const notifications = await prisma.notification.count({ where: { userId: cg.user.id, body: { contains: code } } })
    assert.equal(notifications, 0, 'el código nunca va a la campana')
    const wrongCode = String((Number(code) + 1) % 1000000).padStart(6, '0')
    const bad = await api('POST', `/wallet/payouts/${id}/confirm`, { token: cg.token, json: { code: wrongCode } })
    assert.match(bad.data.fields.code, /Te quedan 4 intentos/)

    const ok = await api('POST', `/wallet/payouts/${id}/confirm`, { token: cg.token, json: { code } })
    assert.equal(ok.status, 200, JSON.stringify(ok.data))
    assert.equal(ok.data.status, 'PROCESSING')
    const paid = await waitFor(async () => (await prisma.payout.findUnique({ where: { id } })).status === 'PAID')
    assert.ok(paid, 'la transferencia simulada se aprueba sola')
    const w = await wallet(cg)
    assert.equal(w.balance.available, earned - 100000)
    assert.equal(w.balance.withdrawn, 100000)
    assert.equal(w.payouts[0].status, 'PAID')
    assert.match(w.payouts[0].gatewayRef, /^SIM-PO-/)
    assert.equal(w.payouts[0].bankName, 'Bancolombia')
    assert.ok(await waitFor(() => mails(cg.user.email).some(m => /Te transferimos \$100\.000/.test(m.subject))))

    // El código ya no sirve otra vez
    assert.equal((await api('POST', `/wallet/payouts/${id}/confirm`, { token: cg.token, json: { code } })).status, 400)
  })

  test('el código vence, se anula tras 5 intentos y un código nuevo anula el anterior', async () => {
    const { cg } = await caregiverWithBalance()
    const first = await requestCode(cg, 60000)
    const second = await requestCode(cg, 60000)
    assert.match((await api('POST', `/wallet/payouts/${first.id}/confirm`, { token: cg.token, json: { code: first.code } })).data.error, /ya no está pendiente/)

    for (let i = 0; i < 4; i++) await api('POST', `/wallet/payouts/${second.id}/confirm`, { token: cg.token, json: { code: '000000' === second.code ? '111111' : '000000' } })
    const last = await api('POST', `/wallet/payouts/${second.id}/confirm`, { token: cg.token, json: { code: '000000' === second.code ? '111111' : '000000' } })
    assert.match(last.data.error, /Demasiados intentos/)
    assert.match((await api('POST', `/wallet/payouts/${second.id}/confirm`, { token: cg.token, json: { code: second.code } })).data.error, /ya no está pendiente/)

    const third = await requestCode(cg, 60000)
    await prisma.payout.update({ where: { id: third.id }, data: { codeExpiresAt: new Date(Date.now() - 1000) } })
    assert.match((await api('POST', `/wallet/payouts/${third.id}/confirm`, { token: cg.token, json: { code: third.code } })).data.error, /venció/)
    assert.equal((await wallet(cg)).balance.withdrawn, 0)
  })

  test('el banco rechaza la transferencia: el dinero vuelve al saldo', async () => {
    const { cg, earned } = await caregiverWithBalance({ account: { ...BANK, accountNumber: '9870000' } })
    const { id, code } = await requestCode(cg, 50000)
    await api('POST', `/wallet/payouts/${id}/confirm`, { token: cg.token, json: { code } })
    assert.ok(await waitFor(async () => (await prisma.payout.findUnique({ where: { id } })).status === 'FAILED'))
    const w = await wallet(cg)
    assert.equal(w.balance.available, earned)
    assert.match(w.payouts[0].failureReason, /volvió a tu saldo/)
    assert.ok(await waitFor(() => mails(cg.user.email).some(m => /No pudimos completar tu retiro/.test(m.subject))))
  })

  test('no se puede retirar dos veces el mismo saldo', async () => {
    const { cg, earned } = await caregiverWithBalance({ nights: 2 })
    // Un retiro de casi todo el saldo ya en proceso: el siguiente no cabe
    await prisma.payout.create({ data: { userId: cg.user.id, amount: earned - 10000, status: 'PROCESSING', confirmedAt: new Date(Date.now() + 60 * 60 * 1000) } })
    const w = await wallet(cg)
    assert.equal(w.balance.available, 10000)
    assert.match(w.blockReason, /retiro en proceso/)
    assert.equal((await api('POST', '/wallet/payouts', { token: cg.token, json: { amount: 50000, password: 'Prueba123@' } })).status, 400)
  })

  test('dos confirmaciones a la vez del mismo retiro: solo una pasa', async () => {
    const { cg, earned } = await caregiverWithBalance()
    const { id, code } = await requestCode(cg, earned)
    const results = await Promise.all([1, 2].map(() => api('POST', `/wallet/payouts/${id}/confirm`, { token: cg.token, json: { code } })))
    assert.deepEqual(results.map(r => r.status).sort(), [200, 400])
    assert.ok(await waitFor(async () => (await wallet(cg)).balance.withdrawn === earned))
    assert.equal((await wallet(cg)).balance.available, 0)
  })

  test('suspendido, sin correo verificado o sin ser cuidador: no retira', async () => {
    const { cg } = await caregiverWithBalance()
    await prisma.caregiverProfile.update({ where: { userId: cg.user.id }, data: { suspendedAt: new Date(), isApproved: false } })
    assert.match((await wallet(cg)).blockReason, /suspendido/)
    assert.equal((await api('POST', '/wallet/payouts', { token: cg.token, json: { amount: 50000, password: 'Prueba123@' } })).status, 400)

    const unverified = await createCaregiver({ verified: false })
    assert.equal((await api('PUT', '/wallet/account', { token: unverified.token, json: BANK })).status, 403)
    const owner = await createOwner()
    assert.equal((await api('GET', '/wallet', { token: owner.token })).status, 403)
  })

  test('el admin ve el dinero en custodia y los retiros', async () => {
    const { cg } = await caregiverWithBalance()
    const { id, code } = await requestCode(cg, 50000)
    await api('POST', `/wallet/payouts/${id}/confirm`, { token: cg.token, json: { code } })
    await waitFor(async () => (await prisma.payout.findUnique({ where: { id } })).status === 'PAID')
    const admin = await createAdmin()
    const stats = (await api('GET', '/admin/stats', { token: admin.token })).data
    for (const k of ['custody', 'owedToCaregivers', 'platformFees', 'paidOut', 'processing']) assert.equal(typeof stats.wallet[k], 'number', k)
    assert.ok(stats.wallet.paidOut >= 50000)
    const payouts = (await api('GET', '/admin/payouts', { token: admin.token })).data
    const mine = payouts.find(p => p.id === id)
    assert.equal(mine.status, 'PAID')
    assert.equal(mine.user.id, cg.user.id)
    assert.equal(mine.codeHash, undefined)
    assert.equal((await api('GET', '/admin/payouts', { token: cg.token })).status, 403)
  })
})
