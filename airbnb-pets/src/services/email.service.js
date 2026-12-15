const fs = require('fs/promises')
const path = require('path')
const crypto = require('crypto')
const nodemailer = require('nodemailer')

// Envío de correos.
// - Con SMTP_HOST y SMTP_PASS en .env se envían de verdad (SMTP_PORT, SMTP_USER, MAIL_FROM opcional).
//   Probar la configuración: npm run email:test -- destino@correo.com
// - Si falta alguno (desarrollo), cada correo se guarda como JSON en airbnb-pets/.outbox/ y se ve en
//   el frontend en /dev/correos. Nunca sale nada del equipo.
//   Las pruebas automáticas usan su propio buzón (OUTBOX_DIR=.outbox-test) y nunca envían de verdad.
const OUTBOX_DIR = process.env.OUTBOX_DIR
  ? path.resolve(__dirname, '..', '..', process.env.OUTBOX_DIR)
  : path.join(__dirname, '..', '..', '.outbox')
const OUTBOX_LIMIT = 50

// Sin contraseña no se intenta enviar (así el .env puede tener SMTP_HOST con la clave aún vacía)
const usesOutbox = () => process.env.NODE_ENV === 'test' || !process.env.SMTP_HOST || !process.env.SMTP_PASS

let transport = null
const getTransport = () => {
  if (!transport) {
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: Number(process.env.SMTP_PORT) === 465,
      // Gmail muestra la contraseña de aplicación con espacios ("abcd efgh …"): se quitan
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS.replace(/\s/g, '') }
    })
  }
  return transport
}

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

// Plantilla común. paragraphs: textos (se escapan); action: { label, url } opcional
const renderEmail = ({ title, paragraphs = [], action, footnote }) => {
  const body = paragraphs.map(p => `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#334155">${escapeHtml(p)}</p>`).join('')
  const button = action
    ? `<p style="margin:24px 0"><a href="${escapeHtml(action.url)}" style="display:inline-block;background:#7c3aed;color:#fff;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:10px">${escapeHtml(action.label)}</a></p>
       <p style="margin:0 0 14px;font-size:12px;color:#64748b">Si el botón no funciona, copia este enlace en tu navegador:<br><span style="word-break:break-all">${escapeHtml(action.url)}</span></p>`
    : ''
  const note = footnote ? `<p style="margin:18px 0 0;font-size:12px;color:#64748b">${escapeHtml(footnote)}</p>` : ''
  const html = `<!doctype html><html><body style="margin:0;background:#f1f5f9;font-family:Segoe UI,Arial,sans-serif">
  <div style="max-width:520px;margin:0 auto;padding:32px 16px">
    <p style="margin:0 0 16px;font-size:20px;font-weight:700;color:#7c3aed">🐾 AirbnPets</p>
    <div style="background:#fff;border-radius:16px;padding:28px">
      <h1 style="margin:0 0 16px;font-size:20px;color:#0f172a">${escapeHtml(title)}</h1>
      ${body}${button}${note}
    </div>
    <p style="margin:16px 0 0;font-size:12px;color:#94a3b8;text-align:center">AirbnPets · Bogotá</p>
  </div></body></html>`
  const text = [title, '', ...paragraphs, ...(action ? ['', `${action.label}: ${action.url}`] : []), ...(footnote ? ['', footnote] : [])].join('\n')
  return { html, text }
}

const saveToOutbox = async (mail) => {
  await fs.mkdir(OUTBOX_DIR, { recursive: true })
  const sentAt = new Date()
  const id = `${sentAt.getTime()}-${crypto.randomUUID().slice(0, 8)}`
  await fs.writeFile(path.join(OUTBOX_DIR, `${id}.json`), JSON.stringify({ id, sentAt, ...mail }))
  // Conservar solo los más recientes
  const files = (await fs.readdir(OUTBOX_DIR)).filter(f => f.endsWith('.json')).sort()
  await Promise.all(files.slice(0, Math.max(0, files.length - OUTBOX_LIMIT)).map(f => fs.unlink(path.join(OUTBOX_DIR, f)).catch(() => {})))
  if (process.env.NODE_ENV !== 'test') console.log(`[correo] guardado en .outbox (ver /dev/correos): "${mail.subject}" para ${mail.to}`)
}

// Las cuentas del seed usan correos inventados (@prueba.com): sus correos van siempre al buzón
// de prueba, aunque haya SMTP, para no generar rebotes en la cuenta de Gmail
const isTestAddress = (to) => /@prueba\.com$/i.test(String(to).trim())

// { to, subject, title, paragraphs, action, footnote }
const sendEmail = async ({ to, subject, ...content }) => {
  const { html, text } = renderEmail(content)
  if (usesOutbox() || isTestAddress(to)) return saveToOutbox({ to, subject, html, text })
  await getTransport().sendMail({
    from: process.env.MAIL_FROM || `AirbnPets <${process.env.SMTP_USER}>`,
    to, subject, html, text
  })
}

// Para procesos que no deben fallar ni demorar la respuesta si el correo falla
const sendEmailInBackground = (mail) => {
  sendEmail(mail).catch(err => console.error('[correo] no se pudo enviar:', err.message))
}

const listOutbox = async () => {
  try {
    const files = (await fs.readdir(OUTBOX_DIR)).filter(f => f.endsWith('.json')).sort().reverse()
    return Promise.all(files.map(async f => JSON.parse(await fs.readFile(path.join(OUTBOX_DIR, f), 'utf8'))))
  } catch (err) {
    if (err.code === 'ENOENT') return []
    throw err
  }
}

const clearOutbox = () => fs.rm(OUTBOX_DIR, { recursive: true, force: true })

module.exports = { getTransport, isTestAddress, sendEmail, sendEmailInBackground, usesOutbox, listOutbox, clearOutbox }
