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

// Estado de revisión de un perfil de cuidador por el administrador ('approved' | 'pending' | 'rejected')
export const reviewStatus = (profile) =>
  !profile ? null : profile.isApproved ? 'approved' : profile.rejectedAt ? 'rejected' : 'pending'

// Página de inicio de cada rol (el administrador no usa el panel de dueños/cuidadores)
export const homeFor = (role) => (role === 'ADMIN' ? '/admin' : '/dashboard')

export const ROLE_LABEL = {
  OWNER: 'Dueño de mascotas',
  CAREGIVER: 'Cuidador',
  ADMIN: 'Administrador',
}

// Por ahora AirbnPets opera solo en Bogotá (igual que src/config/location.js del backend)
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
