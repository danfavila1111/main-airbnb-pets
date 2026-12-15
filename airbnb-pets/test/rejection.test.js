const { describe, test } = require('node:test')
const assert = require('node:assert/strict')
const { api, prisma, createAdmin, createCaregiver, mails, waitFor } = require('./helpers')
const { samplePng, samplePdf } = require('../prisma/sampleDocuments')

const reject = (admin, cg, json) => api('PATCH', `/admin/caregivers/${cg.profile.id}/reject`, { token: admin.token, json })
const submit = (cg) => api('POST', '/caregivers/profile/submit', { token: cg.token, json: { consent: true } })

describe('Rechazo por requisito', () => {
  test('los documentos marcados deben subirse de nuevo antes de reenviar', async () => {
    const cg = await createCaregiver({ status: 'pending' })
    const admin = await createAdmin()
    const r = await reject(admin, cg, { reason: 'La selfie está borrosa y el certificado vencido.', issues: ['SELFIE', 'BACKGROUND_CHECK', 'EXPERIENCE', 'SELFIE'] })
    assert.equal(r.status, 200, JSON.stringify(r.data))
    assert.deepEqual(r.data.rejectionIssues, ['SELFIE', 'BACKGROUND_CHECK', 'EXPERIENCE'], 'sin repetidos')

    const me = await api('GET', '/users/me', { token: cg.token })
    assert.deepEqual(me.data.caregiverProfile.rejectionIssues, ['SELFIE', 'BACKGROUND_CHECK', 'EXPERIENCE'])

    const mail = await waitFor(() => mails(cg.user.email).find(m => /necesita cambios/.test(m.subject)))
    assert.match(mail.text, /selfie sosteniendo tu documento/)
    assert.match(mail.text, /súbelos de nuevo|subirlos de nuevo/)

    // Sin volver a subir los documentos marcados no se puede reenviar
    const blocked = await submit(cg)
    assert.equal(blocked.status, 400)
    assert.equal(blocked.data.missing.length, 2)
    assert.ok(blocked.data.missing.every(m => /súbelo de nuevo/.test(m)))

    await new Promise(r => setTimeout(r, 20)) // la subida debe ser posterior al rechazo
    await api('PUT', '/caregivers/profile/documents/SELFIE', { token: cg.token, body: samplePng(), headers: { 'Content-Type': 'image/png' } })
    const oneLeft = await submit(cg)
    assert.equal(oneLeft.data.missing.length, 1)
    await api('PUT', '/caregivers/profile/documents/BACKGROUND_CHECK', { token: cg.token, body: samplePdf('Nuevo', ['x']), headers: { 'Content-Type': 'application/pdf' } })
    const ok = await submit(cg)
    assert.equal(ok.status, 200, JSON.stringify(ok.data))
    assert.deepEqual(ok.data.rejectionIssues, [], 'al reenviar se limpian')

    const [, rejected] = (await api('GET', `/admin/caregivers/${cg.profile.id}/history`, { token: admin.token })).data
    assert.equal(rejected.action, 'REJECTED')
    assert.deepEqual(rejected.issues, ['SELFIE', 'BACKGROUND_CHECK', 'EXPERIENCE'])
  })

  test('marcar solo datos de texto no bloquea el reenvío', async () => {
    const cg = await createCaregiver({ status: 'pending' })
    const admin = await createAdmin()
    await reject(admin, cg, { reason: 'Cuéntanos más sobre tu experiencia.', issues: ['EXPERIENCE', 'PROFILE'] })
    assert.equal((await submit(cg)).status, 200)
  })

  test('las claves desconocidas se rechazan y los requisitos son opcionales', async () => {
    const cg = await createCaregiver({ status: 'pending' })
    const admin = await createAdmin()
    assert.equal((await reject(admin, cg, { reason: 'Motivo suficientemente largo.', issues: ['INVENTADO'] })).status, 400)
    const plain = await reject(admin, cg, { reason: 'Motivo suficientemente largo.' })
    assert.equal(plain.status, 200)
    assert.deepEqual(plain.data.rejectionIssues, [])
  })

  test('aprobar limpia los requisitos marcados', async () => {
    const cg = await createCaregiver({ status: 'pending' })
    const admin = await createAdmin()
    await reject(admin, cg, { reason: 'Falta el reverso del documento.', issues: ['ID_BACK'] })
    await prisma.caregiverProfile.update({ where: { id: cg.profile.id }, data: { rejectedAt: null } }) // vuelve a revisión
    const r = await api('PATCH', `/admin/caregivers/${cg.profile.id}/approve`, { token: admin.token })
    assert.equal(r.status, 200)
    assert.deepEqual(r.data.rejectionIssues, [])
  })
})
