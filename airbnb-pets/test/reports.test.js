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
    assert.equal('reports' in theirs, false, 'el cuidador no ve los reportes')

    const list = await api('GET', `/admin/reports?status=open&caregiverId=${cg.user.id}`, { token: admin.token })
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
    assert.equal((await api('POST', '/reports', { token: cg.token, json: { bookingId: cancelled.id, reason: 'OTHER', description: DESCRIPTION } })).status, 403)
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
