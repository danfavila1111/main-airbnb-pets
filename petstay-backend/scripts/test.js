// Pruebas automáticas del backend: npm test (o npm test -- test/reports.test.js para un archivo)
// - Usan una base de datos aparte: la de DATABASE_URL con el nombre terminado en _test
//   (o TEST_DATABASE_URL). Se crea si no existe y se le aplican las migraciones; no se borra: cada
//   prueba crea sus propios usuarios con correos únicos, así que no choca con datos anteriores.
// - Nunca envían correos: quedan en petstay-backend/.outbox-test/.
// - No necesitan el servidor de desarrollo corriendo: cada archivo levanta la app en un puerto libre.
require('dotenv').config({ quiet: true })
const path = require('path')
const fs = require('fs')
const { spawnSync } = require('child_process')

const ROOT = path.join(__dirname, '..')

const testDatabaseUrl = () => {
  if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL
  const url = new URL(process.env.DATABASE_URL)
  url.pathname = `${url.pathname.replace(/^\//, '').replace(/_test$/, '')}_test`
  return url.toString()
}

const databaseUrl = testDatabaseUrl()
const dbName = new URL(databaseUrl).pathname.slice(1)
// Salvaguarda: las pruebas nunca deben correr contra la base de desarrollo
if (!dbName.endsWith('_test')) {
  console.error(`La base de pruebas debe terminar en _test (es "${dbName}")`)
  process.exit(1)
}

const env = {
  ...process.env,
  DATABASE_URL: databaseUrl,
  NODE_ENV: 'test',
  SMTP_HOST: '',
  SMTP_PASS: '',
  GROQ_API_KEY: '',
  OUTBOX_DIR: '.outbox-test',
  FRONTEND_URL: 'http://localhost:5173',
  // Los retiros de prueba se procesan al instante (services/wallet.service.js)
  PAYOUT_PROCESS_SECONDS: '0',
}

const run = (cmd, args, opts = {}) => {
  const r = spawnSync(cmd, args, { cwd: ROOT, env, stdio: 'inherit', shell: process.platform === 'win32', ...opts })
  if (r.status !== 0) process.exit(r.status || 1)
}

console.log(`Base de pruebas: ${dbName}`)
run('npx', ['prisma', 'migrate', 'deploy'], { stdio: ['inherit', 'ignore', 'inherit'] })
fs.rmSync(path.join(ROOT, '.outbox-test'), { recursive: true, force: true })

const files = process.argv.slice(2)
run(process.execPath, ['--test', '--test-concurrency=1', ...(files.length ? files : ['test/**/*.test.js'])], { shell: false })
