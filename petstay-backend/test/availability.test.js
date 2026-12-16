const { describe, test } = require('node:test')
const assert = require('node:assert/strict')
const { api, isoDay, createOwner, createCaregiver, createBooking } = require('./helpers')

const block = (cg, from, to, note) => api('POST', '/caregivers/profile/unavailability', { token: cg.token, json: { from: isoDay(from), to: isoDay(to), note } })
const book = (owner, cg, from, to) => api('POST', '/bookings', {
  token: owner.token,
  json: { caregiverId: cg.user.id, petId: owner.pet.id, startDate: isoDay(from), endDate: isoDay(to) },
})

describe('Calendario de disponibilidad', () => {
  test('los días bloqueados no se pueden reservar; los vecinos sí', async () => {
    const cg = await createCaregiver()
    const owner = await createOwner()
    const r = await block(cg, 10, 12, 'Viaje familiar')
    assert.equal(r.status, 201, JSON.stringify(r.data))
    assert.equal(r.data.note, 'Viaje familiar')

    // Bloqueados los días 10, 11 y 12 (incluido)
    assert.match((await book(owner, cg, 9, 11)).data.error, /no está disponible/)
    assert.match((await book(owner, cg, 12, 14)).data.error, /no está disponible/)
    assert.match((await book(owner, cg, 8, 20)).data.error, /no está disponible/)
    // Salir el día 10 (noche del 9) o llegar el 13 sí se puede
    assert.equal((await book(owner, cg, 7, 10)).status, 201)
    assert.equal((await book(await createOwner(), cg, 13, 15)).status, 201)
  })

  test('el perfil público trae los días bloqueados y los de cupo lleno', async () => {
    const cg = await createCaregiver() // maxPets: 2
    await block(cg, 5, 6)
    await createBooking({ owner: await createOwner(), caregiver: cg, from: 20, to: 22, status: 'CONFIRMED' })
    await createBooking({ owner: await createOwner(), caregiver: cg, from: 21, to: 23, status: 'PENDING' })
    await createBooking({ owner: await createOwner(), caregiver: cg, from: 30, to: 31, status: 'CANCELLED' })

    const days = (await api('GET', `/caregivers/${cg.profile.id}`)).data.unavailableDays
    assert.deepEqual(days, [isoDay(5), isoDay(6), isoDay(21)], 'solo el 21 tiene las dos mascotas a la vez')
  })

  test('no se puede bloquear un día con reservas activas, ni repetir, ni el pasado', async () => {
    const cg = await createCaregiver()
    await createBooking({ owner: await createOwner(), caregiver: cg, from: 15, to: 17, status: 'CONFIRMED' })
    assert.match((await block(cg, 16, 18)).data.error, /Ya tienes una reserva de Firulais/)
    assert.equal((await block(cg, 17, 18)).status, 201, 'el día de salida queda libre')
    assert.match((await block(cg, 18, 19)).data.error, /Ya bloqueaste/)
    assert.ok((await block(cg, -5, -3)).data.fields.from)
    assert.ok((await block(cg, 5, 3)).data.fields.to)
  })

  test('listar y quitar bloqueos; solo el dueño del calendario', async () => {
    const cg = await createCaregiver()
    const other = await createCaregiver()
    const { data: created } = await block(cg, 40, 41)
    const list = await api('GET', '/caregivers/profile/unavailability', { token: cg.token })
    assert.deepEqual(list.data.map(b => b.id), [created.id])

    assert.equal((await api('DELETE', `/caregivers/profile/unavailability/${created.id}`, { token: other.token })).status, 404)
    const owner = await createOwner()
    assert.equal((await api('GET', '/caregivers/profile/unavailability', { token: owner.token })).status, 403)
    assert.equal((await api('DELETE', `/caregivers/profile/unavailability/${created.id}`, { token: cg.token })).status, 204)
    assert.deepEqual((await api('GET', '/caregivers/profile/unavailability', { token: cg.token })).data, [])
  })
})
