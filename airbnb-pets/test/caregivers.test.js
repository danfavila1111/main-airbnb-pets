const { describe, test } = require('node:test')
const assert = require('node:assert/strict')
const { api, prisma, DAY_MS, createUser, createOwner, createAdmin, createCaregiver, createBooking, mails, waitFor } = require('./helpers')
const { samplePdf, samplePng } = require('../prisma/sampleDocuments')
const { purgeExpiredDocuments } = require('../src/services/documentRetention.service')
const { SHOW_PRIVATE_PROFILE } = require('../src/config/privateFields')

const PROFILE = {
  bio: 'Amo los animales y tengo un apartamento amplio cerca al parque.',
  locality: 'Usaquén',
  pricePerNight: 45000,
  maxPets: 1,
  acceptedPetTypes: ['DOG'],
  phone: '+573009998877',
  documentType: 'CC',
  documentNumber: '1.020.304.050',
  experienceYears: 2,
  experience: 'Durante dos años cuidé los perros de mis vecinos los fines de semana.',
}

const upload = (token, type, body, contentType) =>
  api('PUT', `/caregivers/profile/documents/${type}`, { token, body, headers: { 'Content-Type': contentType } })

const uploadAll = async (token) => {
  for (const type of ['ID_FRONT', 'ID_BACK', 'BACKGROUND_CHECK']) {
    assert.equal((await upload(token, type, samplePdf('Doc', ['Prueba']), 'application/pdf')).status, 200)
  }
  assert.equal((await upload(token, 'SELFIE', samplePng(), 'image/png')).status, 200)
}

describe('Requisitos y revisión de cuidadores', () => {
  test('borrador → documentos → enviar → aprobar: el perfil solo se publica al aprobarlo', async () => {
    const cg = await createUser({ role: 'CAREGIVER', phone: null })
    const admin = await createAdmin()

    const created = await api('POST', '/caregivers/profile', { token: cg.token, json: PROFILE })
    assert.equal(created.status, 201, JSON.stringify(created.data))
    assert.equal(created.data.submittedAt, null, 'nace como borrador')
    assert.equal(created.data.documentNumber, '1020304050', 'se normaliza el número')
    const profileId = created.data.id

    // Faltan documentos: no se puede enviar
    const early = await api('POST', '/caregivers/profile/submit', { token: cg.token, json: { consent: true } })
    assert.equal(early.status, 400)
    assert.ok(early.data.missing.length >= 4)

    // La selfie debe ser imagen; un archivo que no es imagen ni PDF se rechaza por contenido
    assert.equal((await upload(cg.token, 'SELFIE', samplePdf('x', ['x']), 'application/pdf')).status, 400)
    assert.equal((await upload(cg.token, 'ID_FRONT', Buffer.from('hola, no soy un PDF'), 'application/pdf')).status, 400)
    await uploadAll(cg.token)

    // Sin consentimiento no se envía
    assert.equal((await api('POST', '/caregivers/profile/submit', { token: cg.token, json: {} })).status, 400)
    const submitted = await api('POST', '/caregivers/profile/submit', { token: cg.token, json: { consent: true } })
    assert.equal(submitted.status, 200, JSON.stringify(submitted.data))
    assert.ok(submitted.data.submittedAt)
    assert.ok(await waitFor(() => mails(admin.user.email).some(m => /Nueva solicitud/.test(m.subject))), 'aviso a los admins')

    // En revisión no se puede cambiar la identidad
    const locked = await api('PUT', '/caregivers/profile', { token: cg.token, json: { documentNumber: '99999999' } })
    assert.equal(locked.status, 400)

    // Todavía no aparece en las búsquedas
    const before = await api('GET', '/caregivers')
    assert.equal(JSON.stringify(before.data).includes(profileId), false)

    const approved = await api('PATCH', `/admin/caregivers/${profileId}/approve`, { token: admin.token })
    assert.equal(approved.status, 200, JSON.stringify(approved.data))
    const after = await api('GET', `/caregivers/${profileId}`)
    assert.equal(after.status, 200)
    for (const field of ['documentType', 'documentNumber', 'dataConsentAt', 'documents']) {
      assert.equal(field in after.data, false, `el perfil público no expone ${field}`)
    }
    assert.ok(await waitFor(() => mails(cg.user.email).some(m => /aprobad/i.test(m.subject))))
  })

  test('rechazar con motivo; el cuidador corrige y reenvía', async () => {
    const cg = await createCaregiver({ status: 'pending' })
    const admin = await createAdmin()
    const empty = await api('PATCH', `/admin/caregivers/${cg.profile.id}/reject`, { token: admin.token, json: { reason: '' } })
    assert.equal(empty.status, 400)
    const rejected = await api('PATCH', `/admin/caregivers/${cg.profile.id}/reject`, { token: admin.token, json: { reason: 'La foto del documento está borrosa, súbela de nuevo.' } })
    assert.equal(rejected.status, 200, JSON.stringify(rejected.data))

    // Rechazado: puede cambiar identidad y documentos y reenviar
    assert.equal((await api('PUT', '/caregivers/profile', { token: cg.token, json: { documentNumber: '52525252' } })).status, 200)
    assert.equal((await upload(cg.token, 'ID_FRONT', samplePdf('Nueva', ['x']), 'application/pdf')).status, 200)
    const again = await api('POST', '/caregivers/profile/submit', { token: cg.token, json: { consent: true } })
    assert.equal(again.status, 200)
    const profile = await prisma.caregiverProfile.findUnique({ where: { id: cg.profile.id } })
    assert.equal(profile.rejectedAt, null)
    assert.ok(profile.submittedAt)
  })

  test('los documentos son privados: solo el cuidador y el admin los descargan', async () => {
    const cg = await createCaregiver({ status: 'pending' })
    const admin = await createAdmin()
    const owner = await createOwner()
    const own = await api('GET', '/caregivers/profile/documents/SELFIE', { token: cg.token })
    assert.equal(own.status, 200)
    assert.match(own.headers.get('cache-control'), /no-store/)
    assert.equal((await api('GET', `/admin/caregivers/${cg.profile.id}/documents/ID_FRONT`, { token: admin.token })).status, 200)
    assert.equal((await api('GET', `/admin/caregivers/${cg.profile.id}/documents/ID_FRONT`, { token: owner.token })).status, 403)
    assert.equal((await api('GET', `/admin/caregivers/${cg.profile.id}/documents/ID_FRONT`)).status, 401)
  })

  test('solo un admin entra al panel', async () => {
    const owner = await createOwner()
    const cg = await createCaregiver()
    for (const token of [owner.token, cg.token]) {
      assert.equal((await api('GET', '/admin/caregivers?status=pending', { token })).status, 403)
    }
  })
})

describe('Suspensión', () => {
  test('suspender cancela pendientes y confirmadas (con reembolso), deja las en curso y lo saca de las búsquedas', async () => {
    const cg = await createCaregiver()
    const admin = await createAdmin()
    const owner = await createOwner()
    const pending = await createBooking({ owner, caregiver: cg, from: 10, to: 11, status: 'PENDING' })
    const paid = await createBooking({ owner, caregiver: cg, from: 12, to: 13, status: 'CONFIRMED', paid: true })
    const active = await createBooking({ owner, caregiver: cg, from: -1, to: 2, status: 'ACTIVE', paid: true })

    const impact = await api('GET', `/admin/caregivers/${cg.profile.id}/suspension-impact`, { token: admin.token })
    assert.deepEqual(impact.data, { pending: 1, confirmed: 1, paid: 1, active: 1 })

    const r = await api('PATCH', `/admin/caregivers/${cg.profile.id}/suspend`, { token: admin.token, json: { reason: 'Varias quejas de dueños por impuntualidad.' } })
    assert.equal(r.status, 200, JSON.stringify(r.data))
    assert.equal(r.data.cancelledBookings, 2)

    const status = async (b) => (await prisma.booking.findUnique({ where: { id: b.id }, include: { payment: true } }))
    assert.equal((await status(pending)).status, 'CANCELLED')
    const refunded = await status(paid)
    assert.equal(refunded.status, 'CANCELLED')
    assert.equal(refunded.payment.status, 'VOIDED')
    assert.equal((await status(active)).status, 'ACTIVE')
    assert.equal((await api('GET', `/caregivers/${cg.profile.id}`)).status, 404)
    assert.ok(await waitFor(() => mails(owner.user.email).some(m => /cancelada/i.test(m.subject))))

    const back = await api('PATCH', `/admin/caregivers/${cg.profile.id}/reactivate`, { token: admin.token })
    assert.equal(back.status, 200)
    assert.equal((await api('GET', `/caregivers/${cg.profile.id}`)).status, 200)
  })
})

describe('Retención de documentos', () => {
  test('se borran 30 días después de aprobar o rechazar, nunca los que están en revisión', async () => {
    const old = new Date(Date.now() - 31 * DAY_MS)
    const recent = new Date(Date.now() - 29 * DAY_MS)
    const approvedOld = await createCaregiver()
    const approvedRecent = await createCaregiver()
    const rejectedOld = await createCaregiver({ status: 'rejected' })
    const pendingOld = await createCaregiver({ status: 'pending' })
    await prisma.caregiverProfile.update({ where: { id: approvedOld.profile.id }, data: { approvedAt: old } })
    await prisma.caregiverProfile.update({ where: { id: approvedRecent.profile.id }, data: { approvedAt: recent } })
    await prisma.caregiverProfile.update({ where: { id: rejectedOld.profile.id }, data: { rejectedAt: old } })
    await prisma.caregiverProfile.update({ where: { id: pendingOld.profile.id }, data: { submittedAt: new Date(Date.now() - 60 * DAY_MS) } })

    await purgeExpiredDocuments()
    const docs = (c) => prisma.caregiverDocument.count({ where: { profileId: c.profile.id } })
    assert.equal(await docs(approvedOld), 0)
    assert.equal(await docs(rejectedOld), 0)
    assert.equal(await docs(approvedRecent), 4)
    assert.equal(await docs(pendingOld), 4)
    const purged = await prisma.caregiverProfile.findUnique({ where: { id: approvedOld.profile.id }, omit: SHOW_PRIVATE_PROFILE })
    assert.ok(purged.documentsPurgedAt)
    assert.ok(purged.documentNumber, 'los datos de texto se conservan')

    // Un rechazado sin documentos debe subirlos de nuevo para reenviar
    const r = await api('POST', '/caregivers/profile/submit', { token: rejectedOld.token, json: { consent: true } })
    assert.equal(r.status, 400)
  })
})
