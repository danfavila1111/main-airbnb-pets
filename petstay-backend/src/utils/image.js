const express = require('express')

// Imágenes subidas (fotos de perfil y de mascotas). El frontend las reduce antes de subirlas;
// el límite es solo una protección.
const MAX_IMAGE_BYTES = 1024 * 1024

// El tipo se deduce del contenido (bytes iniciales), no de lo que declare el cliente
const detectImageType = (buf) => {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg'
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  if (buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp'
  return null
}

const badRequest = (message) => {
  const error = new Error(message)
  error.status = 400
  return error
}

// Devuelve el tipo MIME de una imagen válida o lanza un error 400
const validateImage = (data) => {
  if (!Buffer.isBuffer(data) || data.length === 0) throw badRequest('Envía una imagen JPG, PNG o WEBP')
  const mimeType = detectImageType(data)
  if (!mimeType) throw badRequest('El archivo no es una imagen JPG, PNG o WEBP válida')
  return mimeType
}

// Middleware: el cuerpo es la imagen tal cual (Content-Type image/*), sin multipart
const rawImage = express.raw({ type: 'image/*', limit: MAX_IMAGE_BYTES })
const readImage = (req, res, next) => rawImage(req, res, (err) => {
  if (err?.type === 'entity.too.large') return res.status(413).json({ error: 'La imagen debe pesar menos de 1 MB' })
  if (err) return res.status(400).json({ error: 'No se pudo leer la imagen' })
  next()
})

// Responde una imagen guardada en la BD. Su URL lleva ?v=, así que se puede cachear para siempre.
const sendImage = (res, { data, mimeType }) => {
  res.set({ 'Content-Type': mimeType, 'Cache-Control': 'public, max-age=31536000, immutable' })
  res.send(data)
}

module.exports = { MAX_IMAGE_BYTES, detectImageType, badRequest, validateImage, readImage, sendImage }
