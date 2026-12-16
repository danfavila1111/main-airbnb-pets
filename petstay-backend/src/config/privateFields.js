// Datos privados del cuidador (identificación y autorización de datos): el cliente de Prisma
// (config/db.js) los omite en todas las consultas, así no se filtran por las rutas públicas
// (búsqueda, perfil público). Para leerlos, pedirlos con omit: SHOW_PRIVATE_PROFILE
// (solo para el propio cuidador y el administrador).
const PRIVATE_PROFILE_FIELDS = ['documentType', 'documentNumber', 'dataConsentAt']

const HIDE_PRIVATE_PROFILE = Object.fromEntries(PRIVATE_PROFILE_FIELDS.map(f => [f, true]))
const SHOW_PRIVATE_PROFILE = Object.fromEntries(PRIVATE_PROFILE_FIELDS.map(f => [f, false]))

module.exports = { HIDE_PRIVATE_PROFILE, SHOW_PRIVATE_PROFILE }
