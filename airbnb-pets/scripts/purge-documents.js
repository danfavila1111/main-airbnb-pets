// Borra ya los documentos de verificación cuyo plazo de retención venció (el servidor también lo hace
// solo, al arrancar y cada 6 horas). Plazo: DOCUMENT_RETENTION_DAYS en .env (30 días por defecto).
// Uso: npm run documents:purge
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env'), quiet: true })
const prisma = require('../src/config/db')
const { purgeExpiredDocuments, retentionDays } = require('../src/services/documentRetention.service')

purgeExpiredDocuments()
  .then(n => console.log(`Plazo de retención: ${retentionDays()} días. Perfiles con documentos borrados: ${n}.`))
  .catch((error) => { console.error(error.message); process.exitCode = 1 })
  .finally(() => prisma.$disconnect())
