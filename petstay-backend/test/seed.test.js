const { describe, test } = require('node:test')
const assert = require('node:assert/strict')
const path = require('path')
const { spawnSync } = require('child_process')
const { api, prisma, login, unique, createOwner, createBooking } = require('./helpers')

const runSeed = (...args) => spawnSync(process.execPath, [path.join(__dirname, '..', 'prisma', 'seed.js'), ...args], { env: process.env, encoding: 'utf8' })

// El seed debe seguir funcionando con el esquema actual (se ejecuta sobre la base de pruebas)
describe('Seed', () => {
  test('crea las cuentas de prueba y se puede volver a ejecutar con --reset', async () => {
    for (const args of [[], ['--reset']]) {
      const r = runSeed(...args)
      assert.equal(r.status, 0, r.stderr)
    }
    const token = await login('admin@prueba.com')
    const stats = await api('GET', '/admin/stats', { token })
    assert.equal(stats.status, 200)
    assert.ok(await prisma.report.count({ where: { reporter: { email: 'cliente2@prueba.com' } } }) >= 1)
    const search = await api('GET', '/caregivers')
    assert.equal(search.status, 200)
  })

  test('--reset borra las cuentas @prueba.com que no son del seed, con sus reservas, y no toca otros dominios', async () => {
    const tester = await createOwner()
    const outsider = await createOwner({ email: `${unique('real')}@ejemplo.org` })
    const cg = await prisma.user.findUnique({ where: { email: 'cuidador3@prueba.com' } })
    const booking = await createBooking({ owner: tester, caregiver: { user: cg }, status: 'CONFIRMED', paid: true })
    await prisma.message.create({ data: { bookingId: booking.id, senderId: tester.user.id, content: 'Hola' } })
    await prisma.review.create({ data: { bookingId: booking.id, reviewerId: tester.user.id, reviewedId: cg.id, rating: 1 } })
    await prisma.favorite.create({ data: { userId: tester.user.id, profileId: (await prisma.caregiverProfile.findUnique({ where: { userId: cg.id } })).id } })

    const r = runSeed('--reset')
    assert.equal(r.status, 0, r.stderr)
    assert.equal(await prisma.user.count({ where: { id: tester.user.id } }), 0)
    assert.equal(await prisma.booking.count({ where: { id: booking.id } }), 0)
    assert.equal(await prisma.user.count({ where: { id: outsider.user.id } }), 1)
    assert.ok(await prisma.user.count({ where: { email: 'cuidador3@prueba.com' } }), 'el seed sigue completo')
    // La reseña borrada ya no cuenta en el promedio del cuidador
    const ratings = await prisma.review.aggregate({ where: { reviewedId: cg.id }, _avg: { rating: true } })
    const profile = await prisma.caregiverProfile.findUnique({ where: { userId: cg.id } })
    assert.equal(profile.ratingAvg, ratings._avg.rating || 0)
  })
})
