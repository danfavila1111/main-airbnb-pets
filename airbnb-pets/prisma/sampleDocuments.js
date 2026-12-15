// Archivos de ejemplo para los documentos de los cuidadores del seed (no son documentos reales).
// Se generan aquí para no guardar binarios en el repositorio.
const zlib = require('zlib')

// PDF de una página con unas líneas de texto (Helvetica, WinAnsi para las tildes)
const samplePdf = (title, lines) => {
  const esc = (t) => t.replace(/[\\()]/g, '\\$&')
  const text = [`/F1 20 Tf 50 330 Td (${esc(title)}) Tj`, '/F1 12 Tf',
    ...lines.map(l => `0 -24 Td (${esc(l)}) Tj`)].join('\n')
  const stream = `BT\n${text}\nET`
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 396] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'
  ]
  let pdf = '%PDF-1.4\n'
  const offsets = objects.map((obj, i) => {
    const offset = Buffer.byteLength(pdf, 'latin1')
    pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`
    return offset
  })
  const xref = Buffer.byteLength(pdf, 'latin1')
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  pdf += offsets.map(o => `${String(o).padStart(10, '0')} 00000 n \n`).join('')
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(pdf, 'latin1')
}

// PNG de un color con una franja más clara (para la "selfie" de ejemplo)
const samplePng = (width = 360, height = 480, [r, g, b] = [124, 58, 237]) => {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
    const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(body))
    return Buffer.concat([len, body, crc])
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0); header.writeUInt32BE(height, 4)
  header[8] = 8; header[9] = 2 // 8 bits, RGB
  const raw = Buffer.alloc((width * 3 + 1) * height)
  for (let y = 0; y < height; y++) {
    const light = y > height * 0.55 && y < height * 0.75
    for (let x = 0; x < width; x++) {
      const i = y * (width * 3 + 1) + 1 + x * 3
      raw[i] = light ? 230 : r; raw[i + 1] = light ? 230 : g; raw[i + 2] = light ? 240 : b
    }
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))
  ])
}

// Documentos completos de un cuidador de prueba
const sampleDocuments = ({ fullName, documentNumber }) => {
  const note = 'Documento de ejemplo generado por el seed de AirbnPets (no es real).'
  return [
    { type: 'ID_FRONT', mimeType: 'application/pdf', data: samplePdf('Cédula de ciudadanía (frente)', [fullName, `C.C. ${documentNumber}`, note]) },
    { type: 'ID_BACK', mimeType: 'application/pdf', data: samplePdf('Cédula de ciudadanía (reverso)', [fullName, 'Fecha de expedición: 01/01/2015', note]) },
    { type: 'SELFIE', mimeType: 'image/png', data: samplePng() },
    { type: 'BACKGROUND_CHECK', mimeType: 'application/pdf', data: samplePdf('Certificado de antecedentes', [fullName, `C.C. ${documentNumber}`, 'No tiene asuntos pendientes con las autoridades judiciales.', note]) }
  ]
}

module.exports = { samplePdf, samplePng, sampleDocuments }
