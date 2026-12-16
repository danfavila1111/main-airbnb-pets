// Mismas reglas que valida el backend (src/validations/auth.validation.js)
export const PASSWORD_RULES = [
  { id: 'length', label: 'Mínimo 8 caracteres', test: p => p.length >= 8 },
  { id: 'lower', label: 'Una minúscula', test: p => /[a-z]/.test(p) },
  { id: 'upper', label: 'Una mayúscula', test: p => /[A-Z]/.test(p) },
  { id: 'number', label: 'Un número', test: p => /[0-9]/.test(p) },
  { id: 'special', label: 'Un carácter especial', test: p => /[^A-Za-z0-9]/.test(p) },
]

export const passwordScore = (password = '') => PASSWORD_RULES.filter(r => r.test(password)).length

export const validatePassword = (password = '') => {
  if (!password) return 'La contraseña es requerida'
  if (password.length > 72) return 'La contraseña no puede superar 72 caracteres'
  const failed = PASSWORD_RULES.find(r => !r.test(password))
  return failed ? `La contraseña necesita: ${failed.label.toLowerCase()}` : null
}

export const validateConfirm = (password, confirm) => {
  if (!confirm) return 'Confirma tu contraseña'
  return password === confirm ? null : 'Las contraseñas no coinciden'
}

export const validateEmail = (email = '') => {
  const value = email.trim()
  if (!value) return 'El correo es requerido'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) return 'Ingresa un correo válido'
  if (value.length > 120) return 'El correo es demasiado largo'
  return null
}

export const validateFullName = (name = '') => {
  const value = name.trim()
  if (!value) return 'El nombre es requerido'
  if (value.length < 3) return 'El nombre debe tener al menos 3 caracteres'
  if (value.length > 80) return 'El nombre no puede superar 80 caracteres'
  if (!/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ' ]+$/.test(value)) return 'Solo se permiten letras y espacios'
  if (value.split(/\s+/).length < 2) return 'Ingresa nombre y apellido'
  return null
}

// Teléfono colombiano: 10 dígitos sin el indicativo
export const validatePhone = (digits = '', { required = true } = {}) => {
  if (!digits) return required ? 'El teléfono es requerido' : null
  if (!/^\d{10}$/.test(digits)) return 'El teléfono debe tener 10 dígitos'
  if (!/^[36]/.test(digits)) return 'Debe empezar por 3 (celular) o 60 (fijo)'
  return null
}

// Quita los campos sin error para saber si el formulario es válido
export const compactErrors = (errors) =>
  Object.fromEntries(Object.entries(errors).filter(([, v]) => v))

export const hasErrors = (errors) => Object.values(errors).some(Boolean)
