const { describe, test } = require('node:test')
const assert = require('node:assert/strict')
const { api, prisma, DAY_MS, createAdmin, createCaregiver, createOwner } = require('./helpers')
const { purgeExpiredDocuments } = require('../src/services/documentRetention.service')

const history = async (admin, profileId) => {
  const r = await api('GET', `/admin/caregivers/${profileId}/history`, { token: admin.token })
  assert.equal(r.status, 200, JSON.stringify(r.data))
  return r.data
}

describe('Historial de decisiones', () => {
  test('registra envío, rechazo, reenvío, aprobación, suspensión, reactivación y borrado, con quién lo hizo', async () => {
    const cg = await createCaregiver({ status: 'draft' })
    const admin = await createAdmin()

    assert.equal((await api('POST', '/caregivers/profile/submit', { token: cg.token, json: { consent: true } })).status, 200)
    await api('PATCH', `/admin/caregivers/${cg.profile.id}/reject`, { token: admin.token, json: { reason: 'La selfie no se ve bien, súbela de nuevo.' } })
    assert.equal((await api('POST', '/caregivers/profile/submit', { token: cg.token, json: { consent: true } })).status, 200)
    await api('PATCH', `/admin/caregivers/${cg.profile.id}/approve`, { token: admin.token })
    await api('PATCH', `/admin/caregivers/${cg.profile.id}/suspend`, { token: admin.token, json: { reason: 'Varias quejas por impuntualidad.' } })
    await api('PATCH', `/admin/caregivers/${cg.profile.id}/reactivate`, { token: admin.token })

    const entries = await history(admin, cg.profile.id)
    // Del más reciente al más antiguo
    assert.deepEqual(entries.map(e => e.action), ['REACTIVATED', 'SUSPENDED', 'APPROVED', 'RESUBMITTED', 'REJECTED', 'SUBMITTED'])
    const byAction = Object.fromEntries(entries.map(e => [e.action, e]))
    assert.equal(byAction.REJECTED.reason, 'La selfie no se ve bien, súbela de nuevo.')
    assert.equal(byAction.SUSPENDED.reason, 'Varias quejas por impuntualidad.')
    assert.equal(byAction.APPROVED.actor.id, admin.user.id)
    assert.equal(byAction.SUBMITTED.actor.id, cg.user.id)

    // El borrado automático queda sin autor
    await prisma.caregiverProfile.update({ where: { id: cg.profile.id }, data: { approvedAt: new Date(Date.now() - 31 * DAY_MS) } })
    await purgeExpiredDocuments()
    const [purged] = await history(admin, cg.profile.id)
    assert.equal(purged.action, 'DOCUMENTS_PURGED')
    assert.equal(purged.actor, null)
  })

  test('una decisión que falla no deja rastro en el historial', async () => {
    const cg = await createCaregiver()
    const admin = await createAdmin()
    const before = (await history(admin, cg.profile.id)).length
    assert.equal((await api('PATCH', `/admin/caregivers/${cg.profile.id}/approve`, { token: admin.token })).status, 400)
    assert.equal((await api('PATCH', `/admin/caregivers/${cg.profile.id}/reject`, { token: admin.token, json: { reason: 'Motivo cualquiera de prueba.' } })).status, 400)
    assert.equal((await history(admin, cg.profile.id)).length, before)
  })

  test('solo el admin ve el historial', async () => {
    const cg = await createCaregiver()
    const owner = await createOwner()
    assert.equal((await api('GET', `/admin/caregivers/${cg.profile.id}/history`, { token: cg.token })).status, 403)
    assert.equal((await api('GET', `/admin/caregivers/${cg.profile.id}/history`, { token: owner.token })).status, 403)
    const admin = await createAdmin()
    assert.equal((await api('GET', '/admin/caregivers/00000000-0000-0000-0000-000000000000/history', { token: admin.token })).status, 404)
  })
})
