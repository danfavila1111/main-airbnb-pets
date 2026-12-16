const DAY_MS = 86400000

export const formatCOP = (value) =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(Number(value) || 0)

export const formatDate = (date, opts = { day: 'numeric', month: 'short', year: 'numeric' }) =>
  new Date(date).toLocaleDateString('es-CO', { timeZone: 'UTC', ...opts })

export const nightsBetween = (start, end) => {
  if (!start || !end) return 0
  return Math.max(0, Math.ceil((new Date(end) - new Date(start)) / DAY_MS))
}

// Fecha local en formato YYYY-MM-DD (para inputs type="date")
export const toISODate = (date) => {
  const d = new Date(date)
  const offset = d.getTimezoneOffset() * 60000
  return new Date(d - offset).toISOString().slice(0, 10)
}

export const addDays = (isoDate, days) => {
  const d = new Date(`${isoDate}T00:00:00`)
  d.setDate(d.getDate() + days)
  return toISODate(d)
}

export const todayISO = () => toISODate(new Date())

export const firstName = (fullName = '') => fullName.trim().split(/\s+/)[0] || ''

export const initials = (fullName = '') => {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  return (parts[0][0] + (parts[1]?.[0] || '')).toUpperCase()
}

// "Chapinero, Bogotá" (o solo "Bogotá" si el cuidador aún no tiene localidad)
export const locationLabel = (profile) =>
  profile?.locality ? `${profile.locality}, ${profile.city || 'Bogotá'}` : (profile?.city || 'Bogotá')

export const plural = (n, singular, pluralForm = `${singular}s`) => `${n} ${n === 1 ? singular : pluralForm}`

export const memberSince = (date) =>
  new Date(date).toLocaleDateString('es-CO', { month: 'long', year: 'numeric' })

// Sin respuesta, o una respuesta del proxy de Vite / pasarela sin cuerpo (el backend siempre manda
// { error } en sus 500): el servidor no está disponible
const serverUnreachable = (error) => {
  const res = error?.response
  if (!res) return true
  const data = res.data
  const empty = data == null || data === '' || (data instanceof Blob ? data.size === 0 : typeof data === 'object' && !data.error)
  return [502, 503, 504].includes(res.status) || (res.status === 500 && empty)
}

// Extrae el mensaje de error que devuelve el backend
// Error del propio navegador pensado para el usuario (p. ej. un archivo que no es una imagen):
// getErrorMessage lo muestra tal cual en vez de culpar a la conexión
export const userError = (message) => Object.assign(new Error(message), { userMessage: message })

export const getErrorMessage = (error, fallback = 'Ocurrió un error inesperado') => {
  if (error?.userMessage) return error.userMessage
  if (serverUnreachable(error)) return 'No se pudo conectar con el servidor. Revisa tu conexión o inténtalo en un momento.'
  return error.response.data?.error || fallback
}

export const getFieldErrors = (error) => error?.response?.data?.fields || {}

// "hace 5 min", "hace 3 h", "ayer", "12 dic"
export const timeAgo = (date) => {
  const diff = Math.max(0, Date.now() - new Date(date).getTime()) / 1000
  if (diff < 60) return 'ahora'
  if (diff < 3600) return `hace ${Math.floor(diff / 60)} min`
  if (diff < 86400) return `hace ${Math.floor(diff / 3600)} h`
  if (diff < 172800) return 'ayer'
  if (diff < 604800) return `hace ${Math.floor(diff / 86400)} días`
  return formatDate(date, { day: 'numeric', month: 'short' })
}
