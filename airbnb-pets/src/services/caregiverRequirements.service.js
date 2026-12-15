const prisma = require('../config/db')
const { SHOW_PRIVATE_PROFILE } = require('../config/privateFields')
const { photosInclude, withPhotos } = require('../controllers/caregiverPhoto.controller')
const { withRetention } = require('./documentRetention.service')

// Requisitos para ser cuidador. Flujo del perfil:
//   borrador (draft) → el cuidador completa sus datos y sube los documentos
//   → "Enviar a revisión" (submit: exige todos los requisitos y la autorización de datos) → en revisión (pending)
//   → el administrador aprueba (approved) o rechaza con motivo (rejected)
//   → si lo rechazan, corrige y lo envía de nuevo.
//   Un perfil aprobado puede ser suspendido (suspended) por el administrador, que también lo reactiva.
//   Mientras está suspendido no aparece en las búsquedas (isApproved vuelve a false).
// Los documentos y los datos de identidad solo se pueden cambiar en borrador o rechazado.
// Los perfiles aprobados antes de existir los requisitos se conservan tal cual.
// Los documentos se borran un tiempo después de aprobar o rechazar (services/documentRetention.service.js).

// Mismo orden y textos en el frontend (constants/index.js: CAREGIVER_DOCUMENTS)
const DOCUMENTS = {
  ID_FRONT: { label: 'Foto de tu documento de identidad (frente)', required: true },
  ID_BACK: { label: 'Foto de tu documento de identidad (reverso)', required: true },
  SELFIE: { label: 'Selfie sosteniendo tu documento', required: true, imageOnly: true },
  BACKGROUND_CHECK: { label: 'Certificado de antecedentes judiciales', required: true },
  CERTIFICATE: { label: 'Certificado de cursos o estudios', required: false }
}
const DOCUMENT_TYPES = Object.keys(DOCUMENTS)

// Lo que el admin puede marcar al rechazar (además del motivo). Los documentos marcados deben
// subirse de nuevo antes de reenviar; los datos marcados se resaltan para que el cuidador los revise.
// Mismas claves y textos en el frontend (constants/index.js: REJECTION_ISSUES)
const REJECTION_ISSUES = {
  PHONE: 'Tu teléfono de contacto',
  IDENTITY: 'El tipo o número de tu documento',
  EXPERIENCE: 'Tu experiencia con mascotas',
  PROFILE: 'Tu descripción, fotos o tarifa',
  ...Object.fromEntries(Object.entries(DOCUMENTS).map(([type, doc]) => [type, doc.label]))
}

// Estado de revisión (no se guarda: se deriva de los campos)
const profileStatus = (p) => (p.suspendedAt ? 'suspended' : p.isApproved ? 'approved' : p.rejectedAt ? 'rejected' : p.submittedAt ? 'pending' : 'draft')
const canEditIdentity = (p) => ['draft', 'rejected'].includes(profileStatus(p))

const conflict = (message) => {
  const error = new Error(message)
  error.status = 400
  return error
}

const assertEditable = (profile) => {
  if (canEditIdentity(profile)) return
  const messages = {
    pending: 'Tus documentos están en revisión: no se pueden cambiar hasta que el administrador responda.',
    approved: 'Tu perfil ya fue aprobado: tus documentos no se pueden cambiar.',
    suspended: 'Tu perfil está suspendido: solo el equipo de AirbnPets puede reactivarlo.'
  }
  throw conflict(messages[profileStatus(profile)])
}

// Lo que falta para poder enviar a revisión (textos para mostrar al cuidador)
const missingRequirements = (profile, user) => {
  const present = new Set((profile.documents || []).map(d => d.type))
  const missing = []
  if (!user.phone) missing.push('Tu teléfono de contacto')
  if (!profile.documentType || !profile.documentNumber) missing.push('Tu documento de identidad')
  if (profile.experienceYears == null || !profile.experience) missing.push('Tu experiencia con mascotas')
  for (const [type, doc] of Object.entries(DOCUMENTS)) {
    if (doc.required && !present.has(type)) missing.push(doc.label)
  }
  // Rechazado con documentos marcados: hay que subirlos de nuevo (uno posterior al rechazo)
  if (profile.rejectedAt) {
    for (const type of profile.rejectionIssues || []) {
      if (!DOCUMENTS[type]) continue
      const doc = (profile.documents || []).find(d => d.type === type)
      if (doc && new Date(doc.uploadedAt) <= new Date(profile.rejectedAt)) missing.push(`${DOCUMENTS[type].label} (súbelo de nuevo)`)
    }
  }
  return missing
}

// Solo los datos de cada documento, nunca los bytes
const documentsInclude = {
  documents: { select: { type: true, mimeType: true, uploadedAt: true }, orderBy: { uploadedAt: 'asc' } }
}

// Perfil completo para su dueño: datos privados, fotos y documentos
const getOwnProfile = async (userId, db = prisma) => {
  const profile = await db.caregiverProfile.findUnique({
    where: { userId },
    omit: SHOW_PRIVATE_PROFILE,
    include: { ...photosInclude, ...documentsInclude }
  })
  return withRetention(withPhotos(profile))
}

module.exports = {
  DOCUMENTS,
  REJECTION_ISSUES,
  DOCUMENT_TYPES,
  profileStatus,
  canEditIdentity,
  assertEditable,
  missingRequirements,
  documentsInclude,
  getOwnProfile
}
