import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownToLine, Building2, Clock, Info, Pencil, RefreshCw, Smartphone, Wallet, CheckCircle2, ShieldCheck } from 'lucide-react'
import AppLayout, { PageHeader } from '../components/layout/AppLayout'
import { Alert, Badge, Button, Card, CardHeader, EmptyState, PetAvatar, Skeleton } from '../components/ui'
import { PayoutAccountModal, WithdrawModal } from '../components/PayoutModals'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { getWallet } from '../services/wallet.service'
import { EARNING_STATE, PAYOUT_METHOD_LABEL, PAYOUT_STATUS, payoutDestination } from '../constants'
import { formatCOP, formatDate, getErrorMessage, plural } from '../utils/format'

const dateTime = (d) => new Date(d).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

const BalanceCard = ({ icon: Icon, label, value, hint, tone, highlight }) => (
  <Card className={`flex items-center gap-4 ${highlight ? 'border-brand-500/40' : ''}`}>
    <span className={`flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl ${tone}`}><Icon className="h-5 w-5" /></span>
    <div className="min-w-0">
      <p className="truncate text-2xl font-bold text-fg">{value}</p>
      <p className="text-sm text-muted">{label}</p>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
    </div>
  </Card>
)

// Billetera del cuidador: saldo, cuenta para retiros, retiros y de dónde sale cada peso
const Earnings = () => {
  const { user } = useAuth()
  const toast = useToast()
  const [wallet, setWallet] = useState(null)
  const [error, setError] = useState('')
  const [accountOpen, setAccountOpen] = useState(false)
  const [withdrawOpen, setWithdrawOpen] = useState(false)
  const poll = useRef(null)

  const load = () => getWallet()
    .then(w => { setWallet(w); setError('') })
    .catch(err => setError(getErrorMessage(err, 'No pudimos cargar tus ganancias')))
  useEffect(() => { load() }, [])

  // Mientras un retiro está en proceso (tarda unos segundos), se actualiza solo
  const processing = wallet?.payouts.some(p => p.status === 'PROCESSING')
  useEffect(() => {
    if (!processing) return undefined
    poll.current = setInterval(load, 3000)
    return () => clearInterval(poll.current)
  }, [processing])

  if (error && !wallet) {
    return (
      <AppLayout>
        <PageHeader title="Mis ganancias" />
        <Alert title="Algo salió mal">
          <p>{error}</p>
          <Button variant="secondary" size="sm" className="mt-3" leftIcon={RefreshCw} onClick={load}>Reintentar</Button>
        </Alert>
      </AppLayout>
    )
  }

  const { balance, rules, account, blockReason, earnings = [], payouts = [] } = wallet || {}
  const AccountIcon = account && !account.bankCode ? Smartphone : Building2

  return (
    <AppLayout>
      <PageHeader
        title="Mis ganancias"
        description="Tu saldo, tus retiros y lo que ganaste en cada cuidado."
        action={wallet && (
          <Button leftIcon={ArrowDownToLine} disabled={!!blockReason} onClick={() => setWithdrawOpen(true)}>Retirar dinero</Button>
        )}
      />

      {!wallet ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">{[0, 1, 2].map(i => <Skeleton key={i} className="h-24" />)}</div>
          <Skeleton className="h-40" />
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <BalanceCard highlight icon={Wallet} label="Disponible para retirar" value={formatCOP(balance.available)} hint={balance.processing ? `${formatCOP(balance.processing)} en proceso` : null} tone="bg-brand-500/10 text-brand-300" />
            <BalanceCard icon={Clock} label="En espera" value={formatCOP(balance.pending)} hint={`Se libera ${plural(rules.holdDays, 'día', 'días')} después de cada cuidado`} tone="bg-amber-500/10 text-amber-400" />
            <BalanceCard icon={CheckCircle2} label="Retirado" value={formatCOP(balance.withdrawn)} tone="bg-emerald-500/10 text-emerald-400" />
          </div>

          {blockReason && balance.available > 0 && (
            <Alert tone={/suspendido/.test(blockReason) ? 'error' : 'info'}>{blockReason}</Alert>
          )}

          <div className="grid gap-6 lg:grid-cols-5">
            <Card className="lg:col-span-2">
              <CardHeader title="Cuenta para retiros" description="Donde recibes tu dinero" />
              {account ? (
                <div className="space-y-4">
                  <div className="flex items-center gap-3 rounded-xl border border-line bg-surface p-4">
                    <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-brand-500/10 text-brand-300"><AccountIcon className="h-5 w-5" /></span>
                    <div className="min-w-0">
                      <p className="font-semibold text-fg">{account.bankName || PAYOUT_METHOD_LABEL[account.method]} ···{account.accountLast4}</p>
                      <p className="truncate text-xs text-muted">{account.bankCode ? `${PAYOUT_METHOD_LABEL[account.method]} · ` : ''}{account.holderName}</p>
                    </div>
                  </div>
                  {new Date(account.activeFrom) > new Date() && (
                    <p className="flex items-start gap-2 text-xs text-amber-300"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />Recibe retiros desde el {dateTime(account.activeFrom)} (24 h de seguridad tras el cambio).</p>
                  )}
                  <Button variant="secondary" size="sm" leftIcon={Pencil} onClick={() => setAccountOpen(true)}>Cambiar cuenta</Button>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-sm text-muted">Agrega una cuenta de ahorros, corriente, Nequi o Daviplata a tu nombre.</p>
                  <Button size="sm" leftIcon={Building2} onClick={() => setAccountOpen(true)}>Agregar cuenta</Button>
                </div>
              )}
            </Card>

            <Card className="lg:col-span-3">
              <CardHeader title="¿Cómo funciona?" action={<Info className="h-5 w-5 text-muted" />} />
              <ol className="space-y-2.5 text-sm text-soft">
                <li><span className="font-semibold text-fg">1.</span> El dueño paga al confirmar la reserva y PetStay guarda el dinero hasta que termina el cuidado.</li>
                <li><span className="font-semibold text-fg">2.</span> Cuando marcas "Finalizar cuidado", tu ganancia (el total menos la comisión del 15&nbsp;%) queda en espera {plural(rules.holdDays, 'día', 'días')}: en ese tiempo el dueño puede abrir un reclamo si algo no salió bien.</li>
                <li><span className="font-semibold text-fg">3.</span> Pasado ese plazo queda disponible. Si hay un reclamo o un reporte del dueño, se libera cuando se resuelva; si aceptas un reembolso, tu ganancia baja en esa proporción.</li>
                <li><span className="font-semibold text-fg">4.</span> Retiras desde {formatCOP(rules.minPayout)} con tu contraseña y un código que llega a tu correo. La transferencia se hace sola.</li>
              </ol>
            </Card>
          </div>

          <Card>
            <CardHeader title="Retiros" description={payouts.length ? plural(payouts.length, 'retiro', 'retiros') : null} />
            {payouts.length === 0 ? (
              <p className="text-sm text-muted">Aún no has hecho retiros.</p>
            ) : (
              <ul className="divide-y divide-line">
                {payouts.map(p => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-fg">{formatCOP(p.amount)}</p>
                      <p className="text-xs text-muted">
                        {dateTime(p.confirmedAt || p.createdAt)}{p.accountLast4 && ` · ${payoutDestination(p)}`}{p.gatewayRef && ` · Ref. ${p.gatewayRef}`}
                      </p>
                      {p.failureReason && <p className="mt-1 text-xs text-red-400">{p.failureReason}</p>}
                    </div>
                    <Badge tone={PAYOUT_STATUS[p.status].tone} dot={p.status === 'PROCESSING'}>{PAYOUT_STATUS[p.status].label}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="Ganancias por cuidado" description="Lo que recibes de cada reserva finalizada" />
            {earnings.length === 0 ? (
              <EmptyState
                icon="🐾"
                title="Aún no tienes ganancias"
                description="Cuando finalices tu primer cuidado pagado, tu ganancia aparecerá aquí."
                action={<Button to="/my-bookings" variant="secondary">Ver solicitudes</Button>}
              />
            ) : (
              <ul className="divide-y divide-line">
                {earnings.map(e => (
                  <li key={e.id} className="flex flex-wrap items-center gap-3 py-3">
                    <PetAvatar pet={e.booking.pet} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-fg">{e.booking.pet.name} · {e.booking.owner.fullName}</p>
                      <p className="text-xs text-muted">
                        {formatDate(e.booking.startDate, { day: 'numeric', month: 'short' })} → {formatDate(e.booking.endDate, { day: 'numeric', month: 'short', year: 'numeric' })}
                        {' · '}Total {formatCOP(e.booking.totalPrice)}{e.booking.payment?.refundedAmount > 0 && ` − reembolso al dueño ${formatCOP(e.booking.payment.refundedAmount)}`} − comisión {formatCOP(e.booking.platformFee)}
                      </p>
                      {e.state === 'pending' && <p className="mt-0.5 text-xs text-amber-300">Disponible desde el {dateTime(e.availableAt)}</p>}
                      {e.state === 'held' && <p className="mt-0.5 text-xs text-red-400">El dueño reportó un problema en esta reserva. Se libera cuando lo resolvamos.</p>}
                      {e.state === 'claim' && <p className="mt-0.5 text-xs text-red-400">El dueño abrió un reclamo sobre esta reserva. Se libera cuando se resuelva (míralo en Solicitudes).</p>}
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-fg">{formatCOP(e.amount)}</p>
                      <Badge tone={EARNING_STATE[e.state].tone}>{EARNING_STATE[e.state].label}</Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <p className="text-center text-xs text-muted">
            ¿Dudas con un pago? Revisa tus <Link to="/my-bookings?status=COMPLETED" className="text-brand-400 hover:underline">reservas completadas</Link>.
          </p>
        </div>
      )}

      <PayoutAccountModal
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        current={account}
        holderName={user?.fullName}
        onSaved={() => {
          setAccountOpen(false)
          toast.success(account ? 'Cambiaste tu cuenta. Por seguridad, recibe retiros en 24 horas.' : 'Guardaste tu cuenta para retiros')
          load()
        }}
      />
      {wallet && account && (
        <WithdrawModal
          open={withdrawOpen}
          onClose={() => setWithdrawOpen(false)}
          available={balance.available}
          minPayout={rules.minPayout}
          destination={payoutDestination(account)}
          onDone={(p) => {
            setWithdrawOpen(false)
            toast.success(`Retiro de ${formatCOP(p.amount)} en proceso. Te avisaremos cuando llegue.`)
            load()
          }}
        />
      )}
    </AppLayout>
  )
}

export default Earnings
