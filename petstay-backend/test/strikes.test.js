const { describe, test } = require('node:test')
const assert = require('node:assert/strict')
const { api, prisma, createOwner, createAdmin, createCaregiver, createBooking, login, mails, waitFor } = require('./helpers')

const DESC = 'El cuidador no respondió y dejó a la mascota sola todo el día.'

// Un dueño distinto reporta al cuidador en una reserva propia (uno por reserva) y devuelve el reporte
const reportCaregiver = async (cg) => {
  const owner = await createOwner()
  const booking = await createBooking({ owner, caregiver: cg, from: -6, to: -3, status: 'COMPLETED', paid: true })
  const r = await api('POST', '/reports', { token: owner.token, json: { bookingId: booking.id, reason: 'MISCONDUCT', description: DESC } })
  assert.equal(r.status, 201, JSON.stringify(r.data))
  return { owner, booking, report: r.data }
}
const resolve = (admin, report, body) => api('PATCH', `/admin/reports/${report.id}/resolve`, { token: admin.token, json: { outcome: 'RESOLVED', resolution: 'Revisamos el caso y tomamos medidas.', ...body } })
const myStrikes = async (user) => (await api('GET', '/users/me/strikes', { token: user.token })).data

describe('Faltas de conducta', () => {
  test('solo cuentan las que el admin confirma; validaciones; el usuario ve "n de 3"', async () => {
    const admin = await createAdmin()
    const cg = await createCaregiver()

    const { report: r1 } = await reportCaregiver(cg)
    assert.equal((await myStrikes(cg)).count, 0, 'un reporte recibido no cuenta')
    assert.equal((await resolve(admin, r1, { strike: true })).status, 400, 'falta sin motivo')
    assert.equal((await api('PATCH', `/admin/reports/${r1.id}/resolve`, { token: admin.token, json: { outcome: 'DISMISSED', resolution: 'No encontramos pruebas.', strike: true, strikeNote: 'Motivo de la falta' } })).status, 400, 'no se confirma falta al descartar')
    const ok = await resolve(admin, r1, { strike: true, strikeNote: 'Dejó a la mascota sola sin avisar al dueño.' })
    assert.equal(ok.status, 200, JSON.stringify(ok.data))
    assert.ok(ok.data.strike)

    const mine = await myStrikes(cg)
    assert.equal(mine.count, 1)
    assert.equal(mine.limit, 3)
    assert.equal(mine.strikes[0].note, 'Dejó a la mascota sola sin avisar al dueño.')
    const months = (new Date(mine.strikes[0].expiresAt) - new Date(mine.strikes[0].createdAt)) / (24 * 3600 * 1000)
    assert.ok(months > 364 && months < 367, 'vence a los 12 meses')
    assert.ok(await waitFor(() => mails(cg.user.email).find(m => /falta de conducta \(1 de 3\)/.test(m.subject))))

    // Resolver sin marcar falta no suma
    const { report: r2 } = await reportCaregiver(cg)
    await resolve(admin, r2, {})
    assert.equal((await myStrikes(cg)).count, 1)

    // El admin ve el conteo en reportes y usuarios
    const list = (await api('GET', `/admin/reports?status=closed&reportedId=${cg.user.id}`, { token: admin.token })).data
    assert.equal(list[0].reported.activeStrikes, 1)
    const users = (await api('GET', `/admin/users?search=${encodeURIComponent(cg.user.email)}`, { token: admin.token })).data
    assert.equal(users[0].activeStrikes, 1)
  })

  test('la tercera falta vigente suspende al cuidador y cancela sus reservas; las vencidas o anuladas no cuentan', async () => {
    const admin = await createAdmin()
    const cg = await createCaregiver()
    const future = await createBooking({ owner: await createOwner(), caregiver: cg, from: 5, to: 7, status: 'CONFIRMED', paid: true })

    for (let i = 0; i < 2; i++) await resolve(admin, (await reportCaregiver(cg)).report, { strike: true, strikeNote: `Falta número ${i + 1} confirmada.` })
    // Una vencida y una anulada no cuentan
    const strikes = await prisma.conductStrike.findMany({ where: { userId: cg.user.id }, orderBy: { createdAt: 'asc' } })
    await prisma.conductStrike.update({ where: { id: strikes[0].id }, data: { expiresAt: new Date(Date.now() - 1000) } })
    const rev = await api('PATCH', `/admin/strikes/${strikes[1].id}/revoke`, { token: admin.token, json: { reason: 'El dueño retiró la queja.' } })
    assert.equal(rev.status, 200)
    assert.equal((await api('PATCH', `/admin/strikes/${strikes[1].id}/revoke`, { token: admin.token, json: { reason: 'El dueño retiró la queja.' } })).status, 400)
    assert.equal((await myStrikes(cg)).count, 0)
    const history = (await api('GET', `/admin/users/${cg.user.id}/strikes`, { token: admin.token })).data
    assert.deepEqual(history.strikes.map(s => s.state).sort(), ['expired', 'revoked'])

    for (let i = 0; i < 3; i++) await resolve(admin, (await reportCaregiver(cg)).report, { strike: true, strikeNote: `Otra falta confirmada ${i + 1}.` })
    const profile = await waitFor(async () => {
      const p = await prisma.caregiverProfile.findUnique({ where: { userId: cg.user.id } })
      return p.suspendedAt ? p : null
    })
    assert.ok(profile, 'queda suspendido')
    assert.match(profile.suspensionReason, /Bloqueo automático/)
    assert.equal((await prisma.booking.findUnique({ where: { id: future.id } })).status, 'CANCELLED')
    assert.ok(await waitFor(() => mails(cg.user.email).find(m => /fue bloqueada/.test(m.subject))))
    const decision = await prisma.caregiverDecision.findFirst({ where: { profileId: profile.id, action: 'SUSPENDED' } })
    assert.ok(decision, 'queda en el historial de la solicitud')

    // Reversible: el admin lo reactiva
    assert.equal((await api('PATCH', `/admin/caregivers/${profile.id}/reactivate`, { token: admin.token })).status, 200)
  })

  test('la tercera falta de un dueño desactiva su cuenta', async () => {
    const admin = await createAdmin()
    const owner = await createOwner()
    for (let i = 0; i < 3; i++) {
      const cg = await createCaregiver()
      const booking = await createBooking({ owner, caregiver: cg, from: -6, to: -3, status: 'COMPLETED', paid: true })
      const r = await api('POST', '/reports', { token: cg.token, json: { bookingId: booking.id, reason: 'MISCONDUCT', description: 'El dueño fue grosero y amenazó con no pagar el cuidado.' } })
      await resolve(admin, r.data, { strike: true, strikeNote: 'Trato irrespetuoso con el cuidador.' })
    }
    const user = await waitFor(async () => {
      const u = await prisma.user.findUnique({ where: { id: owner.user.id } })
      return u.isActive ? null : u
    })
    assert.ok(user, 'cuenta desactivada')
    const relogin = await api('POST', '/auth/login', { json: { email: owner.user.email, password: 'Prueba123@' } })
    assert.notEqual(relogin.status, 200)
    assert.equal((await api('GET', `/admin/users/${owner.user.id}/strikes`, { token: owner.token })).status, 401)
  })
})
