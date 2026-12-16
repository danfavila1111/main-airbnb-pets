const { describe, test } = require('node:test')
const assert = require('node:assert/strict')
const { api, prisma, createOwner, createAdmin, createCaregiver, createBooking, mails, waitFor } = require('./helpers')

const DESCRIPTION = 'El cuidador no respondió mensajes durante dos días y la mascota volvió sucia.'
const report = (owner, booking, extra = {}) => api('POST', '/reports', {
  token: owner.token,
  json: { bookingId: booking.id, reason: 'MISTREATMENT', description: DESCRIPTION, ...extra },
})

describe('Reportes de los dueños', () => {
  test('el dueño reporta, el admin lo ve y lo resuelve; el cuidador nunca se entera', async () => {
    const owner = await createOwner()
    const cg = await createCaregiver()
    const admin = await createAdmin()
    const booking = await createBooking({ owner, caregiver: cg, from: -5, to: -2, status: 'COMPLETED', paid: true })

    const created = await report(owner, booking)
    assert.equal(created.status, 201, JSON.stringify(created.data))
    assert.equal(created.data.status, 'OPEN')
    assert.match((await report(owner, booking)).data.error, /Ya reportaste/)
    assert.ok(await waitFor(() => mails(admin.user.email).some(m => /Nuevo reporte/.test(m.subject))))

    const mine = (await api('GET', '/bookings', { token: owner.token })).data.find(b => b.id === booking.id)
    assert.equal(mine.reports[0].status, 'OPEN')
    const theirs = (await api('GET', '/bookings', { token: cg.token })).data.find(b => b.id === booking.id)
    assert.deepEqual(theirs.reports, [], 'el cuidador no ve los reportes sobre él')

    const list = await api('GET', `/admin/reports?status=open&reportedId=${cg.user.id}`, { token: admin.token })
    assert.equal(list.data.length, 1)
    assert.equal(list.data[0].reporter.id, owner.user.id)
    const caregivers = (await api('GET', '/admin/caregivers?status=approved', { token: admin.token })).data
    assert.deepEqual(caregivers.find(p => p.id === cg.profile.id).reports, { total: 1, open: 1 })

    const short = await api('PATCH', `/admin/reports/${created.data.id}/resolve`, { token: admin.token, json: { outcome: 'RESOLVED', resolution: 'ok' } })
    assert.ok(short.data.fields.resolution)
    const resolved = await api('PATCH', `/admin/reports/${created.data.id}/resolve`, { token: admin.token, json: { outcome: 'RESOLVED', resolution: 'Hablamos con el cuidador y le dimos una advertencia.' } })
    assert.equal(resolved.data.status, 'RESOLVED')
    assert.equal((await api('PATCH', `/admin/reports/${created.data.id}/resolve`, { token: admin.token, json: { outcome: 'DISMISSED', resolution: 'Hablamos con el cuidador.' } })).status, 400)

    const answer = await waitFor(() => mails(owner.user.email).find(m => /Revisamos tu reporte/.test(m.subject)))
    assert.match(answer.text, /advertencia/)
    assert.equal(mails(cg.user.email).some(m => /reporte/i.test(m.subject)), false)
  })

  test('qué reservas se pueden reportar', async () => {
    const owner = await createOwner()
    const cg = await createCaregiver()
    const pending = await createBooking({ owner, caregiver: cg, from: 3, to: 4, status: 'PENDING' })
    assert.match((await report(owner, pending)).data.error, /aceptó/)

    const old = await createBooking({ owner, caregiver: cg, from: -40, to: -31, status: 'COMPLETED', paid: true })
    assert.match((await report(owner, old)).data.error, /30 días/)

    const cancelled = await createBooking({ owner, caregiver: cg, from: 5, to: 6, status: 'CANCELLED' })
    assert.equal((await report(owner, cancelled)).status, 201, 'p. ej. canceló a última hora')

    const stranger = await createOwner()
    assert.equal((await report(stranger, cancelled)).status, 404)
    assert.ok((await report(owner, old, { reason: 'INVENTADO' })).data.fields.reason)
    assert.ok((await report(owner, old, { description: 'corto' })).data.fields.description)
    const admin = await createAdmin()
    assert.equal((await api('POST', '/reports', { token: admin.token, json: { bookingId: cancelled.id, reason: 'OTHER', description: DESCRIPTION } })).status, 403)
  })

  test('el cuidador reporta al dueño con sus propios motivos; el dueño no se entera', async () => {
    const owner = await createOwner()
    const cg = await createCaregiver()
    const admin = await createAdmin()
    const booking = await createBooking({ owner, caregiver: cg, from: -4, to: -1, status: 'COMPLETED', paid: true })
    const send = (json) => api('POST', '/reports', { token: cg.token, json: { bookingId: booking.id, description: DESCRIPTION, ...json } })

    assert.ok((await send({ reason: 'MISTREATMENT' })).data.fields.reason, 'motivo exclusivo de los dueños')
    const created = await send({ reason: 'UNDISCLOSED_BEHAVIOR' })
    assert.equal(created.status, 201, JSON.stringify(created.data))
    // Cada uno puede reportar la misma reserva una vez
    assert.equal((await report(owner, booking)).status, 201)

    const report_ = (await api('GET', `/admin/reports?status=open&reportedId=${owner.user.id}`, { token: admin.token })).data
    assert.equal(report_.length, 1)
    assert.equal(report_[0].reporter.role, 'CAREGIVER')
    assert.equal(report_[0].reported.role, 'OWNER')
    assert.ok(await waitFor(() => mails(admin.user.email).some(m => /Nuevo reporte sobre Prueba Dueño/.test(m.subject))))

    const ownerView = (await api('GET', '/bookings', { token: owner.token })).data.find(b => b.id === booking.id)
    assert.equal(ownerView.reports.length, 1, 'solo su propio reporte')
    assert.equal(ownerView.reports[0].id !== created.data.id, true)
    const cgView = (await api('GET', '/bookings', { token: cg.token })).data.find(b => b.id === booking.id)
    assert.equal(cgView.reports[0].id, created.data.id)

    const stranger = await createCaregiver()
    assert.equal((await api('POST', '/reports', { token: stranger.token, json: { bookingId: booking.id, reason: 'OTHER', description: DESCRIPTION } })).status, 404)
  })

  test('las estadísticas del panel cuentan los reportes abiertos', async () => {
    const admin = await createAdmin()
    const before = (await api('GET', '/admin/stats', { token: admin.token })).data.reports.open
    const owner = await createOwner()
    const cg = await createCaregiver()
    await report(owner, await createBooking({ owner, caregiver: cg, from: -3, to: -1, status: 'COMPLETED', paid: true }))
    const after = (await api('GET', '/admin/stats', { token: admin.token })).data.reports.open
    assert.equal(after, before + 1)
    assert.equal(await prisma.report.count({ where: { reportedId: cg.user.id } }), 1)
  })
})
