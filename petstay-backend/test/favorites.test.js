const { describe, test } = require('node:test')
const assert = require('node:assert/strict')
const { api, createOwner, createCaregiver, createAdmin } = require('./helpers')

describe('Favoritos', () => {
  test('guardar, listar y quitar; guardar dos veces no duplica', async () => {
    const owner = await createOwner()
    const a = await createCaregiver({ fullName: 'Cuidadora Favorita' })
    const b = await createCaregiver()
    assert.equal((await api('PUT', `/favorites/${a.profile.id}`, { token: owner.token })).status, 204)
    assert.equal((await api('PUT', `/favorites/${a.profile.id}`, { token: owner.token })).status, 204)
    assert.equal((await api('PUT', `/favorites/${b.profile.id}`, { token: owner.token })).status, 204)

    const ids = (await api('GET', '/favorites/ids', { token: owner.token })).data
    assert.deepEqual(new Set(ids), new Set([a.profile.id, b.profile.id]))
    const list = (await api('GET', '/favorites', { token: owner.token })).data
    assert.equal(list.length, 2)
    assert.equal(list[0].id, b.profile.id, 'el más reciente primero')
    const fav = list.find(f => f.id === a.profile.id)
    assert.equal(fav.user.fullName, 'Cuidadora Favorita')
    assert.equal(fav.available, true)
    assert.equal('documentNumber' in fav, false, 'sin datos privados')

    assert.equal((await api('DELETE', `/favorites/${a.profile.id}`, { token: owner.token })).status, 204)
    assert.deepEqual((await api('GET', '/favorites/ids', { token: owner.token })).data, [b.profile.id])
  })

  test('no se puede guardar un cuidador no publicado; si lo suspenden queda como no disponible', async () => {
    const owner = await createOwner()
    const pending = await createCaregiver({ status: 'pending' })
    assert.equal((await api('PUT', `/favorites/${pending.profile.id}`, { token: owner.token })).status, 404)
    assert.equal((await api('PUT', '/favorites/00000000-0000-0000-0000-000000000000', { token: owner.token })).status, 404)

    const cg = await createCaregiver()
    await api('PUT', `/favorites/${cg.profile.id}`, { token: owner.token })
    const admin = await createAdmin()
    await api('PATCH', `/admin/caregivers/${cg.profile.id}/suspend`, { token: admin.token, json: { reason: 'Motivo de prueba suficiente.' } })
    const [fav] = (await api('GET', '/favorites', { token: owner.token })).data
    assert.equal(fav.available, false)
  })

  test('cada dueño ve solo los suyos; solo los dueños usan favoritos', async () => {
    const owner = await createOwner()
    const other = await createOwner()
    const cg = await createCaregiver()
    await api('PUT', `/favorites/${cg.profile.id}`, { token: owner.token })
    assert.deepEqual((await api('GET', '/favorites/ids', { token: other.token })).data, [])
    assert.equal((await api('GET', '/favorites', { token: cg.token })).status, 403)
    assert.equal((await api('GET', '/favorites')).status, 401)
  })
})
