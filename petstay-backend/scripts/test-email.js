// Envía un correo de prueba para comprobar la configuración SMTP del .env
// Uso: npm run email:test -- destino@correo.com
// El .env se busca junto al backend, aunque el comando se ejecute desde otra carpeta
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env'), quiet: true })
const { getTransport, sendEmail, usesOutbox } = require('../src/services/email.service')

const to = process.argv[2]

const main = async () => {
  if (!to || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) {
    console.log('Uso: npm run email:test -- destino@correo.com')
    process.exit(1)
  }
  if (usesOutbox()) {
    console.log('SMTP no está configurado (faltan SMTP_HOST o SMTP_PASS en .env): el correo iría al buzón de prueba.')
    console.log('Completa SMTP_USER y SMTP_PASS en petstay-backend/.env y vuelve a intentarlo.')
    process.exit(1)
  }
  console.log(`Conectando con ${process.env.SMTP_HOST}:${process.env.SMTP_PORT || 587} como ${process.env.SMTP_USER}…`)
  await getTransport().verify()
  console.log('Conexión y usuario correctos. Enviando…')
  await sendEmail({
    to,
    subject: 'Correo de prueba de PetStay',
    title: '¡El correo funciona! 🎉',
    paragraphs: ['Si ves este mensaje, PetStay ya puede enviar correos reales: recuperar contraseña y avisos.'],
    footnote: 'Enviado con npm run email:test'
  })
  console.log(`Enviado a ${to}. Revisa la bandeja de entrada (y la carpeta de spam).`)
}

main().catch((err) => {
  if (err.code === 'EAUTH') {
    console.error('Gmail rechazó el usuario o la contraseña. Usa una "contraseña de aplicación" (no tu contraseña normal) y verifica que SMTP_USER sea ese mismo Gmail.')
  } else if (['ECONNECTION', 'ETIMEDOUT', 'ESOCKET', 'EDNS'].includes(err.code)) {
    console.error('No se pudo conectar con el servidor de correo. Revisa tu conexión a internet, SMTP_HOST y SMTP_PORT.')
  } else {
    console.error('No se pudo enviar:', err.message)
  }
  process.exit(1)
})
