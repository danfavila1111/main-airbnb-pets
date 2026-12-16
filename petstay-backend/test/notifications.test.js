const { describe, test } = require('node:test')
const assert = require('node:assert/strict')
const { api, prisma, isoDay, createOwner, createCaregiver, createAdmin, createUser, waitFor } = require('./helpers')

const book = (owner, caregiver, from = 3, to = 5) => api('POST', '/bookings', {
  token: owner.token,
  json: { caregiverId: caregiver.user.id, petId: owner.pet.id, startDate: isoDay(from), endDate: isoDay(to) },
})
const inbox = async (user) => (await api('GET', '/notifications', { token: user.token })).data

describe('Centro de notificaciones', () => {
  test('cada aviso de una reserva llega a la campana de quien corresponde', async () => {
    const owner = await createOwner()
    const caregiver = await createCaregiver()
    const { data: booking } = await book(owner, caregiver)

    const got = await waitFor(async () => (await inbox(caregiver)).items.find(n => n.type === 'booking.created'))
    assert.ok(got, 'el cuidador recibe la solicitud')
    assert.match(got.title, /solicitud/i)
    assert.match(got.body, /Firulais/)
    assert.equal(got.link, '/my-bookings?status=PENDING')
    assert.equal(got.readAt, null)
    assert.equal((await inbox(owner)).items.length, 0, 'el dueño no recibe su propia solicitud')

    await api('PATCH', `/bookings/${booking.id}/confirm`, { token: caregiver.token })
    assert.ok(await waitFor(async () => (await inbox(owner)).items.some(n => n.type === 'booking.confirmed')), 'el dueño se entera de la confirmación')
    assert.equal((await inbox(owner)).unreadCount, 1)
  })

  test('marcar como leída una o todas; nadie toca las de otro', async () => {
    const owner = await createOwner()
    const caregiver = await createCaregiver()
    await book(owner, caregiver, 3, 4)
    await book(owner, caregiver, 6, 7)
    const { items, unreadCount } = await waitFor(async () => {
      const data = await inbox(caregiver)
      return data.items.length === 2 && data
    })
    assert.equal(unreadCount, 2)

    assert.equal((await api('PATCH', `/notifications/${items[0].id}/read`, { token: owner.token })).status, 404, 'no es suya')
    assert.equal((await api('PATCH', `/notifications/${items[0].id}/read`, { token: caregiver.token })).status, 204)
    const after = await inbox(caregiver)
    assert.equal(after.unreadCount, 1)
    assert.ok(after.items.find(n => n.id === items[0].id).readAt)

    assert.equal((await api('PATCH', '/notifications/read-all', { token: caregiver.token })).status, 204)
    assert.equal((await inbox(caregiver)).unreadCount, 0)
    assert.equal((await api('GET', '/notifications')).status, 401)
  })

  test('sin correo verificado no hay correo, pero sí notificación; los admins se enteran de las solicitudes', async () => {
    const admin = await createAdmin()
    const caregiver = await createCaregiver({ status: 'rejected' })
    // El aviso al cuidador llega a la campana aunque no tenga el correo verificado
    await prisma.user.update({ where: { id: caregiver.user.id }, data: { isVerified: false } })
    await api('PATCH', `/admin/caregivers/${caregiver.profile.id}/approve`, { token: admin.token })
    const got = await waitFor(async () => (await inbox(caregiver)).items.find(n => n.type === 'caregiver.approved'))
    assert.ok(got)
    assert.equal(got.link, '/caregiver-profile')
    assert.doesNotMatch(got.body, /^Hola/, 'sin el saludo del correo')

    const applicant = await createCaregiver({ status: 'draft' })
    await api('POST', '/caregivers/profile/submit', { token: applicant.token, json: { consent: true } })
    assert.ok(await waitFor(async () => (await inbox(admin)).items.some(n => n.type === 'admin.application')), 'el admin recibe la solicitud')
  })

  test('paginación con ?before', async () => {
    const user = await createUser()
    const base = Date.now()
    await prisma.notification.createMany({
      data: Array.from({ length: 25 }, (_, i) => ({ userId: user.user.id, type: 'test', title: `N${i}`, body: '', createdAt: new Date(base - i * 1000) }))
    })
    const first = await inbox(user)
    assert.equal(first.items.length, 20)
    assert.equal(first.hasMore, true)
    assert.equal(first.items[0].title, 'N0')
    const next = (await api('GET', `/notifications?before=${encodeURIComponent(first.items.at(-1).createdAt)}`, { token: user.token })).data
    assert.equal(next.items.length, 5)
    assert.equal(next.hasMore, false)
    assert.equal((await api('GET', '/notifications?before=nope', { token: user.token })).status, 400)
  })
})
