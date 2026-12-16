const { describe, test } = require('node:test')
const assert = require('node:assert/strict')
const { api, createOwner, createCaregiver, createBooking } = require('./helpers')
const { samplePng, samplePdf } = require('../prisma/sampleDocuments')

const sendPhoto = (token, bookingId, body = samplePng(), type = 'image/png') =>
  api('POST', `/messages/${bookingId}/photo`, { token, body, headers: { 'Content-Type': type } })

describe('Fotos en el chat', () => {
  test('un participante envía una foto; solo los participantes la ven', async () => {
    const owner = await createOwner()
    const cg = await createCaregiver()
    const booking = await createBooking({ owner, caregiver: cg, from: -1, to: 2, status: 'ACTIVE', paid: true })

    const sent = await sendPhoto(cg.token, booking.id)
    assert.equal(sent.status, 201, JSON.stringify(sent.data))
    assert.equal(sent.data.content, '')
    assert.ok(sent.data.photo.id)

    const list = (await api('GET', `/messages/${booking.id}`, { token: owner.token })).data
    assert.equal(list.at(-1).photo.id, sent.data.photo.id)
    const conv = (await api('GET', '/messages', { token: owner.token })).data.find(c => c.bookingId === booking.id)
    assert.equal(conv.lastMessage.photo.id, sent.data.photo.id, 'la vista previa sabe que es una foto')

    const image = await api('GET', `/messages/photos/${sent.data.photo.id}`, { token: owner.token })
    assert.equal(image.status, 200)
    assert.equal(image.headers.get('content-type'), 'image/png')
    assert.match(image.headers.get('cache-control'), /private/)
    assert.deepEqual(image.data, samplePng())

    const stranger = await createOwner()
    assert.equal((await api('GET', `/messages/photos/${sent.data.photo.id}`, { token: stranger.token })).status, 404)
    assert.equal((await api('GET', `/messages/photos/${sent.data.photo.id}`)).status, 401)
    assert.equal((await sendPhoto(stranger.token, booking.id)).status, 404, 'quien no participa no envía')
  })

  test('rechaza lo que no es imagen y el chat cerrado', async () => {
    const owner = await createOwner()
    const cg = await createCaregiver()
    const open = await createBooking({ owner, caregiver: cg, from: 2, to: 4, status: 'CONFIRMED', paid: true })
    const fake = await sendPhoto(owner.token, open.id, samplePdf('Prueba', ['no es una imagen']), 'image/png')
    assert.equal(fake.status, 400, 'el tipo se valida por contenido')
    const huge = await sendPhoto(owner.token, open.id, Buffer.concat([samplePng(), Buffer.alloc(1100 * 1024)]))
    assert.equal(huge.status, 413)

    const closed = await createBooking({ owner, caregiver: cg, from: -6, to: -3, status: 'COMPLETED', paid: true })
    assert.match((await sendPhoto(owner.token, closed.id)).data.error, /cerrada/)
  })
})
