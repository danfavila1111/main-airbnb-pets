const express = require('express')
const prisma = require('../config/db')
const { handleError } = require('../utils/errors')
const { badRequest, detectImageType } = require('../utils/image')
const { DOCUMENTS, DOCUMENT_TYPES, assertEditable } = require('../services/caregiverRequirements.service')

// Documentos de verificación del cuidador (cédula, selfie, antecedentes, certificados).
// Son privados: solo los ven el propio cuidador y el administrador, y nunca se guardan en caché.
// Cuerpo = el archivo tal cual (imagen JPG/PNG/WEBP o PDF), sin multipart; el tipo se valida por contenido.
const MAX_DOCUMENT_BYTES = 2 * 1024 * 1024

const rawDocument = express.raw({ type: ['image/*', 'application/pdf'], limit: MAX_DOCUMENT_BYTES })
const readDocument = (req, res, next) => rawDocument(req, res, (err) => {
  if (err?.type === 'entity.too.large') return res.status(413).json({ error: 'El archivo debe pesar menos de 2 MB' })
  if (err) return res.status(400).json({ error: 'No se pudo leer el archivo' })
  next()
})

const isPdf = (buf) => buf.length > 5 && buf.toString('ascii', 0, 5) === '%PDF-'

const validateDocument = (type, data) => {
  if (!Buffer.isBuffer(data) || data.length === 0) throw badRequest('Envía una imagen (JPG, PNG o WEBP) o un PDF')
  const imageType = detectImageType(data)
  if (imageType) return imageType
  if (DOCUMENTS[type].imageOnly) throw badRequest('La selfie debe ser una foto JPG, PNG o WEBP')
  if (isPdf(data)) return 'application/pdf'
  throw badRequest('El archivo debe ser una imagen (JPG, PNG o WEBP) o un PDF')
}

const parseType = (value) => {
  const type = String(value || '').toUpperCase()
  if (!DOCUMENT_TYPES.includes(type)) {
    const error = new Error('Tipo de documento inválido')
    error.status = 404
    throw error
  }
  return type
}

const findOwnProfile = async (userId) => {
  const profile = await prisma.caregiverProfile.findUnique({ where: { userId } })
  if (!profile) throw Object.assign(new Error('Primero crea tu perfil de cuidador'), { status: 404 })
  return profile
}

const documentSelect = { type: true, mimeType: true, uploadedAt: true }

// PUT: sube o reemplaza el documento de ese tipo
const uploadDocument = async (req, res) => {
  try {
    const type = parseType(req.params.type)
    const profile = await findOwnProfile(req.user.id)
    assertEditable(profile)
    const mimeType = validateDocument(type, req.body)
    const document = await prisma.caregiverDocument.upsert({
      where: { profileId_type: { profileId: profile.id, type } },
      update: { data: req.body, mimeType, uploadedAt: new Date() },
      create: { profileId: profile.id, type, data: req.body, mimeType },
      select: documentSelect
    })
    // Si sus documentos se habían borrado por el plazo de retención, ya está subiendo otros
    if (profile.documentsPurgedAt) await prisma.caregiverProfile.update({ where: { id: profile.id }, data: { documentsPurgedAt: null } })
    res.json(document)
  } catch (error) {
    handleError(res, error, error.status || 500)
  }
}

const deleteDocument = async (req, res) => {
  try {
    const type = parseType(req.params.type)
    const profile = await findOwnProfile(req.user.id)
    assertEditable(profile)
    await prisma.caregiverDocument.deleteMany({ where: { profileId: profile.id, type } })
    res.status(204).end()
  } catch (error) {
    handleError(res, error, error.status || 500)
  }
}

const sendDocument = async (res, profileId, type) => {
  const document = await prisma.caregiverDocument.findUnique({
    where: { profileId_type: { profileId, type } },
    select: { data: true, mimeType: true }
  })
  if (!document) return res.status(404).json({ error: 'Documento no encontrado' })
  res.set({ 'Content-Type': document.mimeType, 'Cache-Control': 'private, no-store', 'Content-Disposition': 'inline' })
  res.send(document.data)
}

// El cuidador ve sus propios documentos
const serveOwnDocument = async (req, res) => {
  try {
    const type = parseType(req.params.type)
    const profile = await findOwnProfile(req.user.id)
    await sendDocument(res, profile.id, type)
  } catch (error) {
    handleError(res, error, error.status || 500)
  }
}

// El administrador ve los de cualquier perfil (ruta en admin.routes.js)
const serveDocumentForAdmin = async (req, res) => {
  try {
    const type = parseType(req.params.type)
    await sendDocument(res, String(req.params.id), type)
  } catch (error) {
    handleError(res, error, error.status || 500)
  }
}

module.exports = { readDocument, uploadDocument, deleteDocument, serveOwnDocument, serveDocumentForAdmin }
