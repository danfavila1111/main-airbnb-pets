const { describe, test } = require('node:test')
const assert = require('node:assert/strict')
const path = require('path')
const { spawnSync } = require('child_process')
const { api, prisma, login } = require('./helpers')

// El seed debe seguir funcionando con el esquema actual (se ejecuta sobre la base de pruebas)
describe('Seed', () => {
  test('crea las cuentas de prueba y se puede volver a ejecutar con --reset', async () => {
    for (const args of [[], ['--reset']]) {
      const r = spawnSync(process.execPath, [path.join(__dirname, '..', 'prisma', 'seed.js'), ...args], { env: process.env, encoding: 'utf8' })
      assert.equal(r.status, 0, r.stderr)
    }
    const token = await login('admin@prueba.com')
    const stats = await api('GET', '/admin/stats', { token })
    assert.equal(stats.status, 200)
    assert.ok(await prisma.report.count({ where: { reporter: { email: 'cliente2@prueba.com' } } }) >= 1)
    const search = await api('GET', '/caregivers')
    assert.equal(search.status, 200)
  })
})
