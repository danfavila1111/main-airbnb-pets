// Arranca PetStay completo con un solo comando, desde la raíz del repo: npm run dev
//   1. Comprueba que PostgreSQL responda y que los puertos 3000 y 5173 estén libres.
//   2. Aplica las migraciones pendientes (migrate deploy, no borra datos) y regenera Prisma si cambió el esquema.
//   3. Levanta el backend (nodemon, puerto 3000) y el frontend (Vite, puerto 5173) en esta misma terminal.
// Ctrl+C detiene los dos (incluido el proceso hijo de nodemon, que en Windows suele quedar vivo).
// Opciones: --sin-correos  arranca el backend sin enviar correos reales (quedan en /dev/correos)
const fs = require('fs')
const crypto = require('crypto')
const net = require('net')
const path = require('path')
const { spawn, spawnSync, execSync } = require('child_process')

const ROOT = path.join(__dirname, '..')
const BACKEND = path.join(ROOT, 'petstay-backend')
const FRONTEND = path.join(ROOT, 'petstay-frontend')
const isWindows = process.platform === 'win32'
const noEmails = process.argv.includes('--sin-correos')

const color = (code, text) => (process.stdout.isTTY ? `\x1b[${code}m${text}\x1b[0m` : text)
const info = (msg) => console.log(color('35', '[petstay]'), msg)
const fail = (msg) => {
  console.error(color('31', '[petstay]'), msg)
  process.exit(1)
}

// DATABASE_URL del .env del backend, sin cargar dotenv
const databaseUrl = () => {
  const envFile = path.join(BACKEND, '.env')
  if (!fs.existsSync(envFile)) fail('Falta petstay-backend/.env (copia la configuración del backend antes de arrancar).')
  const line = fs.readFileSync(envFile, 'utf8').split(/\r?\n/).find(l => /^\s*DATABASE_URL\s*=/.test(l))
  if (!line) fail('petstay-backend/.env no tiene DATABASE_URL.')
  return new URL(line.split('=').slice(1).join('=').trim().replace(/^["']|["']$/g, ''))
}

// ¿Alguien escucha en ese puerto? Se prueba IPv4 e IPv6: Vite escucha en "localhost", que en
// Windows suele ser solo ::1
const portInUse = async (port) => (await canConnect(port, '127.0.0.1')) || canConnect(port, '::1')

const canConnect = (port, host) => new Promise(resolve => {
  const socket = net.connect({ port, host })
  socket.setTimeout(1500)
  socket.once('connect', () => { socket.destroy(); resolve(true) })
  socket.once('timeout', () => { socket.destroy(); resolve(false) })
  socket.once('error', () => resolve(false))
})

// Qué proceso ocupa un puerto (solo Windows, para dar una pista útil)
const portOwner = (port) => {
  if (!isWindows) return ''
  try {
    const out = execSync(`powershell -NoProfile -Command "$c = Get-NetTCPConnection -State Listen -LocalPort ${port} -EA SilentlyContinue | Select -First 1; if ($c) { $p = Get-CimInstance Win32_Process -Filter \\"ProcessId=$($c.OwningProcess)\\"; \\"$($p.ProcessId) $($p.CommandLine)\\" }"`, { encoding: 'utf8' }).trim()
    return out ? ` (proceso ${out})` : ''
  } catch {
    return ''
  }
}

const checkDependencies = () => {
  for (const [dir, name] of [[BACKEND, 'petstay-backend'], [FRONTEND, 'petstay-frontend']]) {
    if (!fs.existsSync(path.join(dir, 'node_modules'))) fail(`Faltan las dependencias de ${name}: ejecuta "npm install" en esa carpeta.`)
  }
}

const checkDatabase = async () => {
  const url = databaseUrl()
  const host = url.hostname
  const port = Number(url.port) || 5432
  if (await canConnect(port, host)) return
  fail([
    `PostgreSQL no responde en ${host}:${port}.`,
    isWindows
      ? '  Inícialo en una PowerShell como administrador:  Start-Service postgresql-x64-17'
      : '  Inicia el servicio de PostgreSQL y vuelve a intentarlo.',
  ].join('\n'))
}

const checkPorts = async () => {
  for (const [port, what] of [[3000, 'backend'], [5173, 'frontend']]) {
    if (await portInUse(port)) {
      fail(`El puerto ${port} (${what}) ya está en uso${portOwner(port)}.\n  ¿Ya está corriendo PetStay en otra terminal? Detenlo con Ctrl+C y vuelve a intentarlo.`)
    }
  }
}

const runPrisma = (args) => {
  const r = spawnSync(process.execPath, [path.join(BACKEND, 'node_modules', 'prisma', 'build', 'index.js'), ...args], { cwd: BACKEND, encoding: 'utf8' })
  if (r.status !== 0) fail(`Falló "prisma ${args.join(' ')}":\n${r.stdout}${r.stderr}`)
  return r.stdout
}

const prepareDatabase = () => {
  const out = runPrisma(['migrate', 'deploy'])
  info(/No pending migrations/.test(out) ? 'Base de datos al día.' : 'Se aplicaron las migraciones pendientes.')

  // Regenerar el cliente si el esquema cambió desde la última vez (huella guardada junto al cliente;
  // Prisma guarda su copia del esquema reformateada, así que no sirve para comparar)
  const schema = fs.readFileSync(path.join(BACKEND, 'prisma', 'schema.prisma'))
  const hash = crypto.createHash('sha256').update(schema).digest('hex')
  const marker = path.join(BACKEND, 'node_modules', '.prisma', 'client', '.schema-hash')
  if (!fs.existsSync(marker) || fs.readFileSync(marker, 'utf8') !== hash) {
    info('Generando el cliente de Prisma para el esquema actual…')
    runPrisma(['generate'])
    fs.writeFileSync(marker, hash)
  }
}

// Antepone el nombre del proceso a cada línea de su salida
const pipe = (stream, label, out) => {
  let buffer = ''
  stream.setEncoding('utf8')
  stream.on('data', chunk => {
    buffer += chunk
    const lines = buffer.split(/\r?\n/)
    buffer = lines.pop()
    for (const line of lines) out.write(`${label} ${line}\n`)
  })
  stream.on('end', () => buffer && out.write(`${label} ${buffer}\n`))
}

const children = []
// restartable: si el proceso se cae solo, se vuelve a arrancar (hasta 3 veces por minuto). Es para
// Vite: en Windows, Node 24 a veces aborta (código 3221226505) cuando el proxy del socket escribe en
// una conexión que el navegador ya cerró. Vite no guarda estado y el navegador se reconecta solo.
const start = (name, code, cwd, args, env = {}, { restartable = false } = {}) => {
  const restarts = []
  const launch = () => {
    const child = spawn(process.execPath, args, { cwd, env: { ...process.env, FORCE_COLOR: '1', ...env } })
    const label = color(code, `[${name}]`)
    pipe(child.stdout, label, process.stdout)
    pipe(child.stderr, label, process.stderr)
    child.on('exit', (status) => {
      if (stopping) return
      const now = Date.now()
      while (restarts.length && now - restarts[0] > 60_000) restarts.shift()
      if (restartable && status !== 0 && restarts.length < 3) {
        restarts.push(now)
        console.error(color('33', '[petstay]'), `El ${name} se cayó (código ${status}). Reiniciándolo…`)
        children.splice(children.indexOf(child), 1)
        launch()
        return
      }
      console.error(color('31', '[petstay]'), `El ${name} se detuvo (código ${status}). Deteniendo todo…`)
      stopAll(1)
    })
    children.push(child)
  }
  launch()
}

let stopping = false
const stopAll = (exitCode = 0) => {
  if (stopping) return
  stopping = true
  for (const child of children) {
    if (child.exitCode !== null) continue
    // En Windows hay que cerrar el árbol completo: nodemon deja vivo su proceso hijo
    if (isWindows) spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
    else child.kill('SIGTERM')
  }
  process.exit(exitCode)
}

const main = async () => {
  checkDependencies()
  await checkDatabase()
  await checkPorts()
  prepareDatabase()

  start('backend', '36', BACKEND, [path.join(BACKEND, 'node_modules', 'nodemon', 'bin', 'nodemon.js'), 'src/index.js'],
    noEmails ? { SMTP_HOST: '' } : {})
  // --strictPort: si 5173 se ocupa a última hora, falla en vez de cambiar de puerto (el proxy y los
  // enlaces de los correos asumen 5173)
  start('frontend', '32', FRONTEND, [path.join(FRONTEND, 'node_modules', 'vite', 'bin', 'vite.js'), '--strictPort'], {}, { restartable: true })
  info(`Abre http://localhost:5173  ·  Ctrl+C para detener todo${noEmails ? '  ·  sin correos reales' : ''}`)

  process.on('SIGINT', () => stopAll(0))
  process.on('SIGTERM', () => stopAll(0))
}

main()
