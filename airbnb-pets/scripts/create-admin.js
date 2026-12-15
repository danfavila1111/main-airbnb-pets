// Crea una cuenta de administrador o convierte en administrador una cuenta existente.
// Uso: npm run admin:create -- correo@dominio.com [--nombre "Nombre Apellido"]
//
// - Si la cuenta no existe, se crea sin contraseña utilizable y se imprime un enlace de un solo uso
//   (30 min) para que el administrador fije la suya en /reset-password.
// - Si existe, se le da el rol ADMIN y conserva su contraseña. No se permite con cuentas que tengan
//   perfil de cuidador, mascotas o reservas: un administrador no participa en el servicio.
// El seed (incluido --reset) no toca estas cuentas.
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env'), quiet: true })
const crypto = require('crypto')
const prisma = require('../src/config/db')
const { hashPassword } = require('../src/utils/hash')
const { createResetLink, TOKEN_TTL_MIN } = require('../src/services/passwordReset.service')

const args = process.argv.slice(2)
const nameIndex = args.indexOf('--nombre')
const fullName = nameIndex >= 0 ? (args[nameIndex + 1] || '').trim() : 'Administrador AirbnPets'
const positional = args.filter((a, i) => !a.startsWith('--') && (nameIndex < 0 || i !== nameIndex + 1))
const email = (positional[0] || '').trim().toLowerCase()

const fail = (message) => {
  console.error(message)
  process.exitCode = 1
}

const main = async () => {
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return fail('Uso: npm run admin:create -- correo@dominio.com [--nombre "Nombre Apellido"]')
  }
  if (fullName.length < 2) return fail('El nombre debe tener al menos 2 caracteres.')

  const existing = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true, role: true, fullName: true,
      caregiverProfile: { select: { id: true } },
      _count: { select: { pets: true, bookingsAsOwner: true, bookingsAsCaregiver: true } }
    }
  })

  if (existing) {
    const { pets, bookingsAsOwner, bookingsAsCaregiver } = existing._count
    if (existing.role !== 'ADMIN' && (existing.caregiverProfile || pets || bookingsAsOwner || bookingsAsCaregiver)) {
      return fail(`${email} ya se usa como dueño o cuidador (tiene mascotas, reservas o perfil de cuidador). Usa otro correo para el administrador.`)
    }
    await prisma.user.update({ where: { id: existing.id }, data: { role: 'ADMIN', isActive: true, isVerified: true } })
    console.log(existing.role === 'ADMIN'
      ? `${email} ya era administrador (cuenta activa y verificada).`
      : `${email} ahora es administrador. Inicia sesión con tu contraseña de siempre.`)
    return
  }

  // Contraseña aleatoria que nadie conoce: la real se fija con el enlace
  const passwordHash = await hashPassword(crypto.randomBytes(32).toString('base64url'))
  const user = await prisma.user.create({
    data: { email, fullName, role: 'ADMIN', passwordHash, isVerified: true }
  })
  const url = await createResetLink(user.id)

  console.log(`Cuenta de administrador creada: ${email} (${fullName}).`)
  console.log(`Abre este enlace para crear tu contraseña (un solo uso, vence en ${TOKEN_TTL_MIN} minutos):`)
  console.log(url)
  console.log('Si vence, usa "¿Olvidaste tu contraseña?" en la página de inicio de sesión.')
}

main()
  .catch((error) => fail(error.message))
  .finally(() => prisma.$disconnect())
