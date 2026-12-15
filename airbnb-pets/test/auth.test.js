const { describe, test } = require('node:test')
const assert = require('node:assert/strict')
const { api, prisma, unique, createUser, mails, waitFor, PASSWORD } = require('./helpers')

const refreshCookie = (res) => (res.headers.getSetCookie().find(c => c.startsWith('refresh_token=')) || '').split(';')[0]
const linkToken = (mail) => mail.text.match(/token=([\w-]+)/)[1]

describe('Registro, sesión y correo', () => {
  test('el registro valida la contraseña y devuelve errores por campo', async () => {
    const r = await api('POST', '/auth/register', { json: { fullName: 'Ana Prueba', email: `${unique()}@prueba.com`, password: 'corta' } })
    assert.equal(r.status, 400)
    assert.ok(r.data.fields.password)
  })

  test('registrarse deja la cuenta sin verificar y envía el enlace; el enlace la verifica', async () => {
    const email = `${unique()}@prueba.com`
    const r = await api('POST', '/auth/register', { json: { fullName: 'Ana Prueba', email, password: PASSWORD } })
    assert.equal(r.status, 201)
    assert.equal(r.data.user.isVerified, false)
    assert.ok(r.data.accessToken)

    const mail = await waitFor(() => mails(email).find(m => /token=/.test(m.text)))
    assert.ok(mail, 'debe llegar el correo de verificación')
    const v = await api('POST', '/auth/verify-email', { json: { token: linkToken(mail) } })
    assert.equal(v.status, 200)
    const user = await prisma.user.findUnique({ where: { email } })
    assert.equal(user.isVerified, true)
  })

  test('no se puede registrar dos veces el mismo correo', async () => {
    const { user } = await createUser()
    const r = await api('POST', '/auth/register', { json: { fullName: 'Otra Persona', email: user.email, password: PASSWORD } })
    assert.equal(r.status, 400)
  })

  test('login con contraseña incorrecta → 400 sin decir cuál dato falló', async () => {
    const { user } = await createUser()
    const r = await api('POST', '/auth/login', { json: { email: user.email, password: 'Incorrecta123@' } })
    assert.equal(r.status, 400)
    assert.ok(r.data.error)
  })

  test('el refresh token rota y reutilizar uno viejo cierra la sesión', async () => {
    const { user } = await createUser()
    const login = await api('POST', '/auth/login', { json: { email: user.email, password: PASSWORD } })
    const first = refreshCookie(login)
    assert.ok(first)

    const r1 = await api('POST', '/auth/refresh', { headers: { Cookie: first } })
    assert.equal(r1.status, 200)
    const second = refreshCookie(r1)
    assert.notEqual(second, first)

    // Dentro de la gracia (dos pestañas que renuevan a la vez) se acepta
    const tabs = await api('POST', '/auth/refresh', { headers: { Cookie: first } })
    assert.equal(tabs.status, 200)
    const third = refreshCookie(tabs)

    // Pasada la gracia de 30 s, reutilizarlo se toma como robo y se cierran todas las sesiones
    await prisma.refreshToken.updateMany({ where: { userId: user.id, revokedAt: { not: null } }, data: { revokedAt: new Date(Date.now() - 60000) } })
    const reuse = await api('POST', '/auth/refresh', { headers: { Cookie: first } })
    assert.equal(reuse.status, 401)
    for (const cookie of [second, third]) {
      assert.equal((await api('POST', '/auth/refresh', { headers: { Cookie: cookie } })).status, 401)
    }
  })

  test('una cuenta desactivada no puede usar su token', async () => {
    const { user, token } = await createUser()
    assert.equal((await api('GET', '/users/me', { token })).status, 200)
    await prisma.user.update({ where: { id: user.id }, data: { isActive: false } })
    assert.equal((await api('GET', '/users/me', { token })).status, 401)
  })

  test('recuperar la contraseña: no revela si la cuenta existe y el enlace es de un solo uso', async () => {
    const missing = await api('POST', '/auth/forgot-password', { json: { email: `${unique()}@prueba.com` } })
    const { user } = await createUser({ verified: false })
    const found = await api('POST', '/auth/forgot-password', { json: { email: user.email } })
    assert.equal(missing.status, 200)
    assert.deepEqual(found.data, missing.data)

    const mail = await waitFor(() => mails(user.email).find(m => /reset-password/.test(m.text)))
    assert.ok(mail)
    const token = linkToken(mail)
    const newPassword = 'Nueva456#Clave'
    assert.equal((await api('POST', '/auth/reset-password', { json: { token, password: newPassword } })).status, 200)
    assert.equal((await api('POST', '/auth/reset-password', { json: { token, password: newPassword } })).status, 400)
    const login = await api('POST', '/auth/login', { json: { email: user.email, password: newPassword } })
    assert.equal(login.status, 200)
    // Recuperar la contraseña también verifica el correo
    assert.equal(login.data.user.isVerified, true)
  })
})
