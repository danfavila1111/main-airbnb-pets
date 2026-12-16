// Copias de seguridad de la base de datos de PetStay (la de DATABASE_URL en .env).
//
//   npm run db:respaldo [-- nota]        → respaldos/petstay_2026-12-15_22-40[_nota].dump
//   npm run db:restaurar [-- archivo]    → sin archivo, muestra la lista para elegir
//        --si                            → no pide confirmación
//
// Usa pg_dump y pg_restore de PostgreSQL (los busca en el PATH y en C:\Program Files\PostgreSQL\<versión>\bin).
// La contraseña va por la variable PGPASSWORD, nunca en la línea de comandos.
// Restaurar: exige la app detenida, respalda primero el estado actual (por si acaso), vacía la base, carga la
// copia en una sola transacción y aplica las migraciones que la copia no tenga. Si algo falla, vuelve a cargar
// el respaldo automático.
require('dotenv').config({ quiet: true })
const fs = require('fs')
const net = require('net')
const path = require('path')
const readline = require('readline')
const { spawnSync } = require('child_process')

const BACKUP_DIR = path.join(__dirname, '..', 'respaldos')
const BACKEND_DIR = path.join(__dirname, '..')

const fail = (message) => {
  console.error(`\n✖ ${message}\n`)
  process.exit(1)
}

// Datos de conexión de DATABASE_URL (libpq no entiende el parámetro ?schema= de Prisma: se pasan por separado)
const connection = () => {
  if (!process.env.DATABASE_URL) fail('Falta DATABASE_URL en petstay-backend/.env')
  const url = new URL(process.env.DATABASE_URL)
  return {
    host: url.hostname || 'localhost',
    port: url.port || '5432',
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.slice(1))
  }
}

// pg_dump / pg_restore / psql: del PATH o de la instalación de PostgreSQL más nueva en Windows
const findTool = (name) => {
  const exe = process.platform === 'win32' ? `${name}.exe` : name
  const inPath = spawnSync(process.platform === 'win32' ? 'where' : 'which', [exe], { encoding: 'utf8' })
  if (inPath.status === 0) return inPath.stdout.split(/\r?\n/)[0].trim()
  if (process.platform === 'win32') {
    const root = path.join(process.env.ProgramFiles || 'C:\\Program Files', 'PostgreSQL')
    const versions = fs.existsSync(root)
      ? fs.readdirSync(root).filter(v => /^\d+/.test(v)).sort((a, b) => parseFloat(b) - parseFloat(a))
      : []
    for (const v of versions) {
      const candidate = path.join(root, v, 'bin', exe)
      if (fs.existsSync(candidate)) return candidate
    }
  }
  fail(`No encontré ${name}. Instala PostgreSQL (trae ${name}) o agrega su carpeta bin al PATH.`)
}

const run = (tool, args, db) => {
  const r = spawnSync(findTool(tool), ['-h', db.host, '-p', db.port, '-U', db.user, ...args], {
    env: { ...process.env, PGPASSWORD: db.password },
    encoding: 'utf8'
  })
  if (r.error) fail(`No se pudo ejecutar ${tool}: ${r.error.message}`)
  return r
}

const stamp = () => {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`
}
const sizeLabel = (bytes) => (bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)

const backup = (db, note) => {
  fs.mkdirSync(BACKUP_DIR, { recursive: true })
  const tag = note ? `_${note.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '-').slice(0, 40)}` : ''
  const file = path.join(BACKUP_DIR, `${db.database}_${stamp()}${tag}.dump`)
  // -F c: formato propio de PostgreSQL, comprimido (se restaura con pg_restore)
  const r = run('pg_dump', ['-F', 'c', '--no-owner', '--no-privileges', '-d', db.database, '-f', file], db)
  if (r.status !== 0) {
    fs.rmSync(file, { force: true })
    fail(`pg_dump falló:\n${r.stderr.trim()}`)
  }
  return file
}

const listBackups = () => (fs.existsSync(BACKUP_DIR) ? fs.readdirSync(BACKUP_DIR) : [])
  .filter(f => f.endsWith('.dump'))
  .map(f => ({ file: path.join(BACKUP_DIR, f), name: f, stat: fs.statSync(path.join(BACKUP_DIR, f)) }))
  .sort((a, b) => b.stat.mtimeMs - a.stat.mtimeMs)

const ask = (question) => new Promise(resolve => {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  rl.question(question, answer => { rl.close(); resolve(answer.trim()) })
})

// ¿Está corriendo el backend? (restaurar con la app abierta dejaría conexiones usando la base)
const portInUse = (port) => new Promise(resolve => {
  const socket = net.connect({ host: '127.0.0.1', port }, () => { socket.destroy(); resolve(true) })
  socket.on('error', () => resolve(false))
  socket.setTimeout(1000, () => { socket.destroy(); resolve(false) })
})

// Vacía la base y carga el archivo en una sola transacción
const loadDump = (db, file) => {
  const reset = run('psql', ['-d', db.database, '-v', 'ON_ERROR_STOP=1', '-q', '-c', 'DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;'], db)
  if (reset.status !== 0) return reset.stderr.trim()
  const r = run('pg_restore', ['--no-owner', '--no-privileges', '--single-transaction', '--exit-on-error', '-d', db.database, file], db)
  return r.status === 0 ? null : r.stderr.trim()
}

const restore = async (db, arg, yes) => {
  if (await portInUse(Number(process.env.PORT) || 3000)) {
    fail('La app está corriendo. Detén npm run dev (Ctrl+C) antes de restaurar y vuelve a intentarlo.')
  }

  let file
  if (arg) {
    file = [arg, path.join(BACKUP_DIR, arg)].find(f => fs.existsSync(f) && fs.statSync(f).isFile())
    if (!file) fail(`No encontré el archivo "${arg}" (ni en ${BACKUP_DIR}).`)
  } else {
    const backups = listBackups()
    if (!backups.length) fail(`No hay respaldos en ${BACKUP_DIR}. Crea uno con: npm run db:respaldo`)
    console.log('\nRespaldos disponibles (el más reciente primero):\n')
    backups.slice(0, 20).forEach((b, i) => console.log(`  ${String(i + 1).padStart(2)}. ${b.name}  (${sizeLabel(b.stat.size)}, ${b.stat.mtime.toLocaleString('es-CO')})`))
    const choice = await ask('\n¿Cuál quieres restaurar? Escribe el número (Enter = cancelar): ')
    const picked = backups[Number(choice) - 1]
    if (!picked) { console.log('Cancelado. No se cambió nada.'); return }
    file = picked.file
  }

  console.log(`\nVas a reemplazar TODO el contenido de la base "${db.database}" por:\n  ${file}`)
  console.log('Primero guardaré un respaldo del estado actual, por si quieres volver atrás.')
  if (!yes) {
    const answer = await ask('Escribe RESTAURAR para continuar: ')
    if (answer !== 'RESTAURAR') { console.log('Cancelado. No se cambió nada.'); return }
  }

  const safety = backup(db, 'antes-de-restaurar')
  console.log(`\n✔ Respaldo del estado actual: ${safety}`)

  const error = loadDump(db, file)
  if (error) {
    console.error(`\n✖ No se pudo restaurar:\n${error}\n\nVolviendo a dejar la base como estaba…`)
    const rollback = loadDump(db, safety)
    fail(rollback
      ? `Tampoco se pudo recuperar el estado anterior:\n${rollback}\nTu respaldo está en ${safety}`
      : 'La base quedó como estaba antes. No se cambió nada.')
  }
  console.log('✔ Copia cargada.')

  // Si la copia es de una versión anterior de la app, le faltan migraciones: se aplican
  const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx'
  const migrate = spawnSync(npx, ['prisma', 'migrate', 'deploy'], { cwd: BACKEND_DIR, encoding: 'utf8', shell: process.platform === 'win32' })
  if (migrate.status !== 0) fail(`La copia se cargó, pero no se pudieron aplicar las migraciones:\n${(migrate.stderr || migrate.stdout).trim()}`)
  const applied = /Applying migration/.test(migrate.stdout)
  console.log(applied ? '✔ Se aplicaron las migraciones que le faltaban a la copia.' : '✔ La estructura ya estaba al día.')
  console.log(`\nListo: la base "${db.database}" quedó como en ${path.basename(file)}.\n`)
}

const main = async () => {
  const [command, ...rest] = process.argv.slice(2)
  const yes = rest.includes('--si')
  const arg = rest.filter(a => a !== '--si').join(' ').trim()
  const db = connection()

  if (command === 'respaldo') {
    const file = backup(db, arg)
    console.log(`\n✔ Respaldo de "${db.database}" guardado (${sizeLabel(fs.statSync(file).size)}):\n  ${file}`)
    console.log('\nContiene todos los datos (correos, documentos de cuidadores…): guárdalo en un lugar seguro.')
    console.log('Para volver a este punto: npm run db:restaurar\n')
  } else if (command === 'restaurar') {
    await restore(db, arg, yes)
  } else {
    fail('Uso: node scripts/db.js respaldo [nota] | restaurar [archivo] [--si]')
  }
}

main().catch(err => fail(err.message))
