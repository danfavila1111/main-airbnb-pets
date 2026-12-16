const crypto = require('crypto')
const prisma = require('../config/db')
const { comparePassword } = require('../utils/hash')
const { sendEmailInBackground } = require('./email.service')
const { notifyWallet } = require('./notification.service')
const { PAYOUT_BANKS, BANK_METHODS } = require('../validations/wallet.validation')

// Billetera del cuidador (pagos de prueba, sin dinero real):
// 1. El dueño paga la reserva: el dinero queda en custodia de PetStay (tabla payments).
// 2. Al finalizar el cuidado nace la ganancia del cuidador (total - comisión) en caregiver_earnings,
//    en espera HOLD_DAYS días. Pasado ese plazo se libera, salvo que el dueño tenga un reporte abierto
//    o un reclamo activo sobre esa reserva: entonces espera hasta que se resuelva. Un reclamo con
//    reembolso parcial reduce la ganancia (claim.service.js: refundToOwner). Se libera al consultar
//    la billetera (releaseEarnings) y queda releasedAt: un reporte posterior ya no la retiene.
// 3. Saldo disponible = ganancias liberadas - retiros en proceso o pagados.
// 4. Retiro (automático, simulado): el cuidador lo pide con su contraseña, recibe un código de 6 dígitos
//    por correo y lo confirma; se valida otra vez el saldo con la fila del usuario bloqueada (sin retiros
//    dobles) y la transferencia se procesa sola a los PAYOUT_PROCESS_SECONDS segundos.
// Protecciones: correo verificado, cuenta a nombre del cuidador, contraseña para registrar o cambiar la
// cuenta y para retirar, código por correo, un retiro en proceso a la vez, una cuenta cambiada recibe
// retiros solo pasadas ACCOUNT_COOLDOWN_HOURS (con aviso por correo), y un perfil suspendido no retira.
// 5 días: caben el reclamo del dueño y sus 72 h para arreglarse (services/claim.service.js)
const HOLD_DAYS = 5
const MIN_PAYOUT = 50000
const ACCOUNT_COOLDOWN_HOURS = 24
const CODE_TTL_MIN = 10
const CODE_MAX_ATTEMPTS = 5
const CODE_REQUESTS_PER_HOUR = 5
const DAY_MS = 24 * 60 * 60 * 1000
// Reclamos que congelan la ganancia
const ACTIVE_CLAIM = ['OPEN', 'ESCALATED']
const processDelayMs = () => Number(process.env.PAYOUT_PROCESS_SECONDS ?? 5) * 1000
// Pasarela simulada: la "transferencia" a una cuenta terminada en 0000 la rechaza el banco
const FAILING_LAST4 = '0000'

const httpError = (status, message, fields) => Object.assign(new Error(message), { status, ...(fields && { fields }) })
const formatCOP = (n) => `$${Math.round(n).toLocaleString('es-CO')}`
const hashCode = (payoutId, code) => crypto.createHash('sha256').update(`${payoutId}:${code}`).digest('hex')
const sameHash = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b))

// Llamado dentro de la transacción que finaliza la reserva (ya pagada)
const createEarning = (tx, booking, completedAt) => tx.caregiverEarning.create({
  data: {
    bookingId: booking.id,
    caregiverId: booking.caregiverId,
    amount: booking.totalPrice - booking.platformFee,
    availableAt: new Date(completedAt.getTime() + HOLD_DAYS * DAY_MS)
  }
})

// Libera las ganancias cuya espera terminó y sin reporte abierto del dueño en esa reserva
const releaseEarnings = (db, userId) => db.caregiverEarning.updateMany({
  where: {
    caregiverId: userId,
    releasedAt: null,
    availableAt: { lte: new Date() },
    booking: {
      reports: { none: { status: 'OPEN', NOT: { reporterId: userId } } },
      OR: [{ claim: { is: null } }, { claim: { status: { notIn: ACTIVE_CLAIM } } }]
    }
  },
  data: { releasedAt: new Date() }
})

const getBalance = async (db, userId) => {
  const [released, pending, reserved, paid, processing] = await Promise.all([
    db.caregiverEarning.aggregate({ where: { caregiverId: userId, releasedAt: { not: null } }, _sum: { amount: true } }),
    db.caregiverEarning.aggregate({ where: { caregiverId: userId, releasedAt: null }, _sum: { amount: true } }),
    db.payout.aggregate({ where: { userId, status: { in: ['PROCESSING', 'PAID'] } }, _sum: { amount: true } }),
    db.payout.aggregate({ where: { userId, status: 'PAID' }, _sum: { amount: true } }),
    db.payout.aggregate({ where: { userId, status: 'PROCESSING' }, _sum: { amount: true } })
  ])
  return {
    available: (released._sum.amount || 0) - (reserved._sum.amount || 0),
    pending: pending._sum.amount || 0,
    processing: processing._sum.amount || 0,
    withdrawn: paid._sum.amount || 0
  }
}

const accountView = (account) => account && {
  method: account.method,
  bankCode: account.bankCode,
  bankName: account.bankCode ? PAYOUT_BANKS[account.bankCode] : null,
  accountLast4: account.accountLast4,
  holderName: account.holderName,
  activeFrom: account.activeFrom,
  updatedAt: account.updatedAt
}

// Por qué no puede retirar ahora (null = puede)
const withdrawBlock = ({ profile, account, balance, inProcess }, { checkMinimum = true } = {}) => {
  if (profile?.suspendedAt) return 'Tu perfil está suspendido: los retiros quedan en pausa mientras se revisa tu caso.'
  if (!account) return 'Registra la cuenta donde quieres recibir tu dinero.'
  if (account.activeFrom > new Date()) {
    return `Por seguridad, tu cuenta nueva recibe retiros desde el ${account.activeFrom.toLocaleString('es-CO', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', timeZone: 'America/Bogota' })}.`
  }
  if (inProcess) return 'Tienes un retiro en proceso. Espera a que termine para pedir otro.'
  if (checkMinimum && balance.available < MIN_PAYOUT) return `El retiro mínimo es ${formatCOP(MIN_PAYOUT)}.`
  return null
}

const loadState = async (db, userId) => {
  const [profile, account, inProcess, balance] = await Promise.all([
    db.caregiverProfile.findUnique({ where: { userId }, select: { suspendedAt: true } }),
    db.payoutAccount.findUnique({ where: { userId } }),
    db.payout.count({ where: { userId, status: 'PROCESSING' } }),
    getBalance(db, userId)
  ])
  return { profile, account, inProcess, balance }
}

const earningState = (e, claimStatus) => {
  if (e.releasedAt) return 'available'
  if (ACTIVE_CLAIM.includes(claimStatus)) return 'claim'
  return e.availableAt <= new Date() ? 'held' : 'pending'
}

const getWallet = async (userId) => {
  await releaseEarnings(prisma, userId)
  const [state, earnings, payouts] = await Promise.all([
    loadState(prisma, userId),
    prisma.caregiverEarning.findMany({
      where: { caregiverId: userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        booking: {
          select: {
            id: true, startDate: true, endDate: true, totalPrice: true, platformFee: true,
            pet: { select: { name: true, species: true, photoUrl: true } },
            owner: { select: { fullName: true } },
            claim: { select: { status: true } },
            payment: { select: { refundedAmount: true } }
          }
        }
      }
    }),
    prisma.payout.findMany({
      where: { userId, status: { not: 'AWAITING_CODE' } },
      orderBy: { createdAt: 'desc' },
      take: 30,
      select: { id: true, amount: true, status: true, method: true, bankCode: true, accountLast4: true, gatewayRef: true, failureReason: true, confirmedAt: true, processedAt: true, createdAt: true }
    })
  ])
  return {
    balance: state.balance,
    rules: { holdDays: HOLD_DAYS, minPayout: MIN_PAYOUT, accountCooldownHours: ACCOUNT_COOLDOWN_HOURS },
    account: accountView(state.account),
    blockReason: withdrawBlock(state),
    earnings: earnings.map(({ booking, ...e }) => ({ ...e, state: earningState(e, booking.claim?.status), booking })),
    payouts: payouts.map(p => ({ ...p, bankName: p.bankCode ? PAYOUT_BANKS[p.bankCode] : null }))
  }
}

const checkPassword = async (userId, password) => {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { passwordHash: true, fullName: true, email: true } })
  if (!user || !(await comparePassword(password, user.passwordHash))) {
    throw httpError(400, 'La contraseña no es correcta', { password: 'La contraseña no es correcta' })
  }
  return user
}

// Registra o cambia la cuenta. La primera queda activa enseguida; un cambio, pasadas 24 h.
const saveAccount = async (userId, { method, bankCode, accountNumber, password }) => {
  const user = await checkPassword(userId, password)
  const profile = await prisma.caregiverProfile.findUnique({ where: { userId }, select: { id: true } })
  if (!profile) throw httpError(400, 'Primero crea tu perfil de cuidador')

  const existing = await prisma.payoutAccount.findUnique({ where: { userId }, omit: { accountNumber: false } })
  if (existing && existing.method === method && existing.bankCode === bankCode && existing.accountNumber === accountNumber) {
    return accountView(existing)
  }
  const data = {
    method,
    bankCode,
    accountNumber,
    accountLast4: accountNumber.slice(-4),
    // A nombre del titular de la cuenta de PetStay (el que verificó el admin con su documento)
    holderName: user.fullName,
    activeFrom: existing ? new Date(Date.now() + ACCOUNT_COOLDOWN_HOURS * 60 * 60 * 1000) : new Date()
  }
  const account = await prisma.payoutAccount.upsert({ where: { userId }, create: { userId, ...data }, update: data })
  // Un retiro sin confirmar iba a la cuenta anterior: se anula
  await prisma.payout.updateMany({ where: { userId, status: 'AWAITING_CODE' }, data: { status: 'CANCELLED' } })

  notifyWallet(userId, existing ? 'accountChanged' : 'accountAdded', { account: accountView(account) })
  return accountView(account)
}

// Paso 1: contraseña y monto → código de 6 dígitos por correo (vence en 10 min)
const requestPayout = async (userId, { amount, password }) => {
  const user = await checkPassword(userId, password)

  const recent = await prisma.payout.count({ where: { userId, createdAt: { gt: new Date(Date.now() - 60 * 60 * 1000) } } })
  if (recent >= CODE_REQUESTS_PER_HOUR) throw httpError(429, 'Pediste demasiados códigos. Intenta de nuevo en una hora.')

  await releaseEarnings(prisma, userId)
  const state = await loadState(prisma, userId)
  const block = withdrawBlock(state)
  if (block) throw httpError(400, block)
  if (amount < MIN_PAYOUT) throw httpError(400, `El retiro mínimo es ${formatCOP(MIN_PAYOUT)}`, { amount: `Mínimo ${formatCOP(MIN_PAYOUT)}` })
  if (amount > state.balance.available) {
    throw httpError(400, `Tu saldo disponible es ${formatCOP(state.balance.available)}`, { amount: `Máximo ${formatCOP(state.balance.available)}` })
  }

  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0')
  const expiresAt = new Date(Date.now() + CODE_TTL_MIN * 60 * 1000)
  const payout = await prisma.$transaction(async (tx) => {
    await tx.payout.updateMany({ where: { userId, status: 'AWAITING_CODE' }, data: { status: 'CANCELLED' } })
    const created = await tx.payout.create({ data: { userId, amount, codeExpiresAt: expiresAt } })
    return tx.payout.update({ where: { id: created.id }, data: { codeHash: hashCode(created.id, code) } })
  })

  const { account } = state
  const destination = account.bankCode
    ? `tu cuenta de ${PAYOUT_BANKS[account.bankCode]} terminada en ${account.accountLast4}`
    : `tu ${account.method === 'NEQUI' ? 'Nequi' : 'Daviplata'} terminado en ${account.accountLast4}`
  sendEmailInBackground({
    to: user.email,
    subject: `Tu código para retirar ${formatCOP(amount)}: ${code}`,
    title: 'Confirma tu retiro',
    paragraphs: [
      `Hola ${user.fullName.split(' ')[0]}, pediste retirar ${formatCOP(amount)} a ${destination}.`,
      `Tu código de confirmación es ${code}. Vence en ${CODE_TTL_MIN} minutos.`
    ],
    footnote: 'Si no fuiste tú, no compartas este código y cambia tu contraseña de inmediato.'
  })

  return { id: payout.id, amount, expiresAt, destination }
}

// Paso 2: el código. Con la fila del usuario bloqueada se revalida todo y el retiro pasa a "en proceso".
const confirmPayout = async (userId, payoutId, code) => {
  const payout = await prisma.payout.findFirst({ where: { id: payoutId, userId } })
  if (!payout || payout.status !== 'AWAITING_CODE') throw httpError(400, 'Este retiro ya no está pendiente. Pide uno nuevo.')
  if (payout.codeExpiresAt < new Date()) {
    await prisma.payout.update({ where: { id: payoutId }, data: { status: 'CANCELLED' } })
    throw httpError(400, 'El código venció. Pide uno nuevo.')
  }
  if (!sameHash(hashCode(payoutId, code), payout.codeHash)) {
    const attempts = payout.codeAttempts + 1
    const left = CODE_MAX_ATTEMPTS - attempts
    await prisma.payout.update({
      where: { id: payoutId },
      data: { codeAttempts: attempts, ...(left <= 0 && { status: 'CANCELLED' }) }
    })
    if (left <= 0) throw httpError(400, 'Demasiados intentos. Pide un código nuevo.')
    throw httpError(400, 'Código incorrecto', { code: `Código incorrecto. Te queda${left === 1 ? '' : 'n'} ${left} intento${left === 1 ? '' : 's'}.` })
  }

  const confirmed = await prisma.$transaction(async (tx) => {
    // Un retiro a la vez por usuario: dos confirmaciones simultáneas no gastan el mismo saldo
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`
    const current = await tx.payout.findUnique({ where: { id: payoutId } })
    if (current.status !== 'AWAITING_CODE') throw httpError(400, 'Este retiro ya no está pendiente. Pide uno nuevo.')
    await releaseEarnings(tx, userId)
    const state = await loadState(tx, userId)
    // El saldo se compara abajo con el monto pedido (el mínimo ya se validó al pedirlo)
    const block = withdrawBlock(state, { checkMinimum: false })
    if (block) throw httpError(400, block)
    if (current.amount > state.balance.available) {
      throw httpError(400, `Tu saldo disponible cambió: ahora es ${formatCOP(state.balance.available)}. Pide un retiro nuevo.`)
    }
    const { account } = state
    return tx.payout.update({
      where: { id: payoutId },
      data: {
        status: 'PROCESSING',
        method: account.method,
        bankCode: account.bankCode,
        accountLast4: account.accountLast4,
        holderName: account.holderName,
        codeHash: null,
        confirmedAt: new Date()
      }
    })
  })

  setTimeout(() => processPayout(payoutId).catch(err => console.error('[retiros] no se pudo procesar:', err.message)), processDelayMs()).unref()
  return confirmed
}

// "Transferencia" simulada: la aprueba, salvo a cuentas terminadas en 0000. Solo actúa una vez por retiro.
const processPayout = async (payoutId) => {
  const payout = await prisma.payout.findUnique({ where: { id: payoutId } })
  if (!payout || payout.status !== 'PROCESSING') return null
  const failed = payout.accountLast4 === FAILING_LAST4
  const data = failed
    ? { status: 'FAILED', failureReason: 'El banco rechazó la transferencia. Revisa los datos de tu cuenta; el dinero volvió a tu saldo.', processedAt: new Date() }
    : { status: 'PAID', gatewayRef: `SIM-PO-${crypto.randomBytes(4).toString('hex').toUpperCase()}`, processedAt: new Date() }
  const { count } = await prisma.payout.updateMany({ where: { id: payoutId, status: 'PROCESSING' }, data })
  if (!count) return null
  const updated = await prisma.payout.findUnique({ where: { id: payoutId } })
  notifyWallet(payout.userId, failed ? 'payoutFailed' : 'payoutPaid', { payout: { ...updated, bankName: updated.bankCode ? PAYOUT_BANKS[updated.bankCode] : null } })
  return updated
}

// Retiros que quedaron en proceso (p. ej. si el servidor se reinició antes del setTimeout)
const processDuePayouts = async () => {
  const due = await prisma.payout.findMany({
    where: { status: 'PROCESSING', confirmedAt: { lte: new Date(Date.now() - processDelayMs()) } },
    select: { id: true }
  })
  for (const { id } of due) await processPayout(id)
  return due.length
}

const schedulePayoutProcessing = () => {
  const run = () => processDuePayouts().catch(err => console.error('[retiros] no se pudo procesar:', err.message))
  run()
  setInterval(run, 60 * 1000).unref()
}

// Panel del admin: dinero en custodia y lo que se debe a los cuidadores
const getPlatformWallet = async () => {
  const [paid, fees, earnings, payouts] = await Promise.all([
    prisma.payment.aggregate({ where: { status: 'APPROVED' }, _sum: { amount: true, refundedAmount: true } }),
    prisma.booking.aggregate({ where: { payment: { status: 'APPROVED' } }, _sum: { platformFee: true } }),
    prisma.caregiverEarning.aggregate({ _sum: { amount: true } }),
    prisma.payout.groupBy({ by: ['status'], where: { status: { in: ['PROCESSING', 'PAID'] } }, _sum: { amount: true } })
  ])
  const byStatus = Object.fromEntries(payouts.map(p => [p.status, p._sum.amount || 0]))
  const paidOut = byStatus.PAID || 0
  const processing = byStatus.PROCESSING || 0
  return {
    // Todo lo que pagaron los dueños (sin reembolsos) menos lo que ya salió a los cuidadores
    custody: (paid._sum.amount || 0) - (paid._sum.refundedAmount || 0) - paidOut,
    owedToCaregivers: (earnings._sum.amount || 0) - paidOut - processing,
    platformFees: fees._sum.platformFee || 0,
    paidOut,
    processing
  }
}

const listPayouts = () => prisma.payout.findMany({
  where: { status: { not: 'AWAITING_CODE' } },
  orderBy: { createdAt: 'desc' },
  take: 50,
  select: {
    id: true, amount: true, status: true, method: true, bankCode: true, accountLast4: true, holderName: true,
    gatewayRef: true, failureReason: true, confirmedAt: true, processedAt: true, createdAt: true,
    user: { select: { id: true, fullName: true, email: true, avatarUrl: true } }
  }
}).then(rows => rows.map(p => ({ ...p, bankName: p.bankCode ? PAYOUT_BANKS[p.bankCode] : null })))

module.exports = {
  HOLD_DAYS, MIN_PAYOUT, ACCOUNT_COOLDOWN_HOURS, BANK_METHODS,
  createEarning, releaseEarnings, getBalance, getWallet, saveAccount, requestPayout, confirmPayout,
  processPayout, processDuePayouts, schedulePayoutProcessing, getPlatformWallet, listPayouts
}
