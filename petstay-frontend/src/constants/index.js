export const SPECIES = [
  { value: 'DOG', emoji: '🐶', label: 'Perro', plural: 'Perros' },
  { value: 'CAT', emoji: '🐱', label: 'Gato', plural: 'Gatos' },
  { value: 'RABBIT', emoji: '🐰', label: 'Conejo', plural: 'Conejos' },
  { value: 'BIRD', emoji: '🦜', label: 'Ave', plural: 'Aves' },
  { value: 'OTHER', emoji: '🐾', label: 'Otro', plural: 'Otros' },
]

export const SPECIES_MAP = Object.fromEntries(SPECIES.map(s => [s.value, s]))

// Qué campos del formulario de mascota aplican a cada especie
export const SPECIES_FORM = {
  DOG: { breedLabel: 'Raza', breedPlaceholder: 'Labrador, Criollo, Bulldog...', showWeight: true },
  CAT: { breedLabel: 'Raza', breedPlaceholder: 'Siamés, Persa, Criollo...', showWeight: true },
  RABBIT: { breedLabel: 'Raza', breedPlaceholder: 'Cabeza de león, Belier...', showWeight: true },
  BIRD: { breedLabel: 'Especie de ave', breedPlaceholder: 'Canario, Loro, Periquito...', showWeight: false },
  OTHER: { breedLabel: 'Tipo de animal', breedPlaceholder: 'Tortuga, Hámster, Hurón...', showWeight: false },
}

export const BOOKING_STATUS = {
  PENDING: { label: 'Pendiente', tone: 'warning' },
  CONFIRMED: { label: 'Confirmada', tone: 'info' },
  ACTIVE: { label: 'En curso', tone: 'success' },
  COMPLETED: { label: 'Completada', tone: 'brand' },
  CANCELLED: { label: 'Cancelada', tone: 'danger' },
}

// Estado de revisión de un perfil de cuidador ('draft' | 'pending' | 'approved' | 'rejected' | 'suspended').
// draft = guardado pero sin enviar a revisión; suspended = retirado por el administrador después de aprobado
// (mismo criterio que el backend: caregiverRequirements.service.js)
export const reviewStatus = (profile) =>
  !profile ? null
    : profile.suspendedAt ? 'suspended'
      : profile.isApproved ? 'approved'
        : profile.rejectedAt ? 'rejected'
          : profile.submittedAt ? 'pending' : 'draft'

// Requisitos para ser cuidador (mismos tipos y orden que el backend: caregiverRequirements.service.js)
export const CAREGIVER_DOCUMENTS = [
  { type: 'ID_FRONT', label: 'Documento de identidad (frente)', hint: 'Foto o PDF donde se lean tu nombre, número y foto.', required: true },
  { type: 'ID_BACK', label: 'Documento de identidad (reverso)', hint: 'Foto o PDF del reverso del mismo documento.', required: true },
  { type: 'SELFIE', label: 'Selfie con tu documento', hint: 'Una foto tuya sosteniendo el documento junto a tu cara.', required: true, imageOnly: true },
  { type: 'BACKGROUND_CHECK', label: 'Certificado de antecedentes judiciales', hint: 'Descárgalo gratis en la página de la Policía Nacional (PDF o captura).', required: true, link: 'https://antecedentes.policia.gov.co:7005/WebJudicial/' },
  { type: 'CERTIFICATE', label: 'Certificado de cursos o estudios', hint: 'Opcional: primeros auxilios veterinarios, adiestramiento, veterinaria…', required: false },
]

// Lo que el admin puede marcar al rechazar una solicitud (backend: REJECTION_ISSUES en
// services/caregiverRequirements.service.js). Los documentos marcados se deben subir de nuevo.
export const REJECTION_ISSUES = [
  { key: 'PHONE', label: 'Teléfono de contacto' },
  { key: 'IDENTITY', label: 'Tipo o número de documento' },
  { key: 'EXPERIENCE', label: 'Experiencia con mascotas' },
  { key: 'PROFILE', label: 'Descripción, fotos o tarifa' },
  ...CAREGIVER_DOCUMENTS.map(d => ({ key: d.type, label: d.label, document: true })),
]
export const REJECTION_ISSUE_LABEL = Object.fromEntries(REJECTION_ISSUES.map(i => [i.key, i.label]))
// ¿Este documento marcado al rechazar sigue sin subirse de nuevo? (el backend exige uno posterior al rechazo)
export const needsReupload = (profile, type) => {
  if (!profile?.rejectedAt || !profile.rejectionIssues?.includes(type)) return false
  const doc = profile.documents?.find(d => d.type === type)
  return !!doc && new Date(doc.uploadedAt) <= new Date(profile.rejectedAt)
}

// Reportes entre dueño y cuidador. roles: quién puede elegir el motivo
// (mismos que el backend: validations/report.validation.js, REPORT_REASONS_BY_ROLE)
export const REPORT_REASONS = [
  { value: 'MISTREATMENT', label: 'Maltrato o descuido de la mascota', roles: ['OWNER'] },
  { value: 'UNDISCLOSED_BEHAVIOR', label: 'La mascota era agresiva y no lo avisó', roles: ['CAREGIVER'] },
  { value: 'PET_HEALTH', label: 'No avisó de un problema de salud de la mascota', roles: ['CAREGIVER'] },
  { value: 'LATE_PICKUP', label: 'No recogió a la mascota a tiempo', roles: ['CAREGIVER'] },
  { value: 'NO_SHOW', label: 'No se presentó o canceló a última hora', roles: ['OWNER', 'CAREGIVER'] },
  { value: 'SAFETY', label: 'El lugar no era seguro', roles: ['OWNER'] },
  { value: 'MISCONDUCT', label: 'Comportamiento inapropiado', roles: ['OWNER', 'CAREGIVER'] },
  { value: 'OUTSIDE_PAYMENT', label: 'Pidió pagos por fuera de PetStay', roles: ['OWNER', 'CAREGIVER'] },
  { value: 'OTHER', label: 'Otro problema', roles: ['OWNER', 'CAREGIVER'] },
]
export const REPORT_REASON_LABEL = Object.fromEntries(REPORT_REASONS.map(r => [r.value, r.label]))
export const reportReasonsFor = (role) => REPORT_REASONS.filter(r => r.roles.includes(role))
export const REPORT_STATUS = {
  OPEN: { label: 'En revisión', tone: 'warning' },
  RESOLVED: { label: 'Resuelto', tone: 'success' },
  DISMISSED: { label: 'Descartado', tone: 'neutral' },
}
// Historial de una solicitud de cuidador (backend: services/caregiverHistory.service.js)
export const CAREGIVER_ACTIONS = {
  SUBMITTED: { label: 'Envió la solicitud', tone: 'info' },
  RESUBMITTED: { label: 'Corrigió y reenvió la solicitud', tone: 'info' },
  APPROVED: { label: 'Aprobado', tone: 'success' },
  REJECTED: { label: 'Rechazado', tone: 'danger' },
  SUSPENDED: { label: 'Suspendido', tone: 'danger' },
  REACTIVATED: { label: 'Reactivado', tone: 'success' },
  DOCUMENTS_PURGED: { label: 'Se borraron sus documentos', tone: 'neutral' },
}

// Hasta cuántos días después de terminar una reserva se puede reportar (backend: report.service.js)
export const REPORT_WINDOW_DAYS = 30

// Mismos tipos que valida el backend (validations/caregiver.validation.js)
export const ID_DOCUMENT_TYPES = [
  { value: 'CC', label: 'Cédula de ciudadanía' },
  { value: 'CE', label: 'Cédula de extranjería' },
  { value: 'PPT', label: 'Permiso por Protección Temporal (PPT)' },
  { value: 'PA', label: 'Pasaporte' },
]
export const ID_DOCUMENT_LABEL = Object.fromEntries(ID_DOCUMENT_TYPES.map(t => [t.value, t.label]))

// Página de inicio de cada rol (el administrador no usa el panel de dueños/cuidadores)
export const homeFor = (role) => (role === 'ADMIN' ? '/admin' : '/dashboard')

export const ROLE_LABEL = {
  OWNER: 'Dueño de mascotas',
  CAREGIVER: 'Cuidador',
  ADMIN: 'Administrador',
}

// Por ahora PetStay opera solo en Bogotá (igual que src/config/location.js del backend)
export const SERVICE_CITY = 'Bogotá'

export const LOCALITIES = [
  'Usaquén', 'Chapinero', 'Santa Fe', 'San Cristóbal', 'Usme',
  'Tunjuelito', 'Bosa', 'Kennedy', 'Fontibón', 'Engativá',
  'Suba', 'Barrios Unidos', 'Teusaquillo', 'Los Mártires', 'Antonio Nariño',
  'Puente Aranda', 'La Candelaria', 'Rafael Uribe Uribe', 'Ciudad Bolívar', 'Sumapaz',
]

// Localidades en orden alfabético para los selectores
export const LOCALITIES_SORTED = [...LOCALITIES].sort((a, b) => a.localeCompare(b, 'es'))

export const PRICE_LIMITS = { min: 10000, max: 1000000 }
export const MAX_NIGHTS = 60
export const PLATFORM_FEE_PERCENT = 0.15
// Una reserva en curso se finaliza sola estos días después de la entrega (AUTO_COMPLETE_DAYS en booking.service.js)
export const AUTO_COMPLETE_DAYS = 2

// Billetera del cuidador. Bancos duplicados de validations/wallet.validation.js (backend): cambiar los dos.
export const PAYOUT_BANKS = {
  BANCOLOMBIA: 'Bancolombia',
  BOGOTA: 'Banco de Bogotá',
  DAVIVIENDA: 'Davivienda',
  BBVA: 'BBVA Colombia',
  OCCIDENTE: 'Banco de Occidente',
  POPULAR: 'Banco Popular',
  AV_VILLAS: 'Banco AV Villas',
  CAJA_SOCIAL: 'Banco Caja Social',
  COLPATRIA: 'Scotiabank Colpatria',
  AGRARIO: 'Banco Agrario',
  ITAU: 'Itaú',
  FALABELLA: 'Banco Falabella',
  PICHINCHA: 'Banco Pichincha',
  GNB_SUDAMERIS: 'Banco GNB Sudameris',
  BANCOOMEVA: 'Bancoomeva',
  FINANDINA: 'Banco Finandina',
  LULO: 'Lulo Bank',
  NU: 'Nu Colombia',
}
export const PAYOUT_METHODS = [
  { value: 'SAVINGS', label: 'Cuenta de ahorros', bank: true },
  { value: 'CHECKING', label: 'Cuenta corriente', bank: true },
  { value: 'NEQUI', label: 'Nequi', bank: false },
  { value: 'DAVIPLATA', label: 'Daviplata', bank: false },
]
export const PAYOUT_METHOD_LABEL = Object.fromEntries(PAYOUT_METHODS.map(m => [m.value, m.label]))
export const PAYOUT_STATUS = {
  PROCESSING: { label: 'En proceso', tone: 'info' },
  PAID: { label: 'Enviado', tone: 'success' },
  FAILED: { label: 'Rechazado por el banco', tone: 'danger' },
  CANCELLED: { label: 'Anulado', tone: 'neutral' },
}
// Estado de cada ganancia en la billetera
export const EARNING_STATE = {
  pending: { label: 'En espera', tone: 'warning' },
  held: { label: 'Retenida por un reporte', tone: 'danger' },
  claim: { label: 'Congelada por un reclamo', tone: 'danger' },
  available: { label: 'Disponible', tone: 'success' },
}
// "Bancolombia ···7890" o "Nequi ···1234"
export const payoutDestination = (a) => `${a.bankName || PAYOUT_METHOD_LABEL[a.method]} ···${a.accountLast4}`

// Reclamos del dueño sobre una reserva finalizada (mismos motivos en el backend: validations/claim.validation.js).
// Maltrato, peligro o conducta inapropiada no son reclamos: van por "Reportar un problema".
export const CLAIM_REASONS = [
  { value: 'NOT_AS_AGREED', label: 'El cuidado no fue como lo acordamos' },
  { value: 'PET_UNWELL', label: 'Mi mascota volvió enferma, herida o descuidada' },
  { value: 'SHORTENED_STAY', label: 'El cuidado duró menos de lo pagado' },
  { value: 'POOR_COMMUNICATION', label: 'No me mantuvo informado' },
  { value: 'OTHER', label: 'Otro motivo' },
]
export const CLAIM_REASON_LABEL = Object.fromEntries(CLAIM_REASONS.map(r => [r.value, r.label]))
export const CLAIM_STATUS = {
  OPEN: { label: 'Reclamo abierto', tone: 'warning' },
  ESCALATED: { label: 'En revisión por PetStay', tone: 'info' },
  WITHDRAWN: { label: 'Reclamo retirado', tone: 'neutral' },
  ACCEPTED: { label: 'Reembolso aceptado', tone: 'success' },
  EXPIRED: { label: 'Reclamo cerrado', tone: 'neutral' },
  DECIDED: { label: 'Decidido por PetStay', tone: 'neutral' },
}
export const isClaimActive = (claim) => ['OPEN', 'ESCALATED'].includes(claim?.status)

// Faltas de conducta (backend: services/strike.service.js): 3 vigentes bloquean la cuenta; cada una vence a los 12 meses
export const STRIKE_LIMIT = 3
export const STRIKE_MONTHS = 12
