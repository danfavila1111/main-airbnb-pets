import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ShieldCheck, Users, PawPrint, Sparkles, CalendarDays, Wallet, Undo2, Percent, ArrowRight, RefreshCw, UserX, Landmark, HandCoins, ArrowDownToLine } from 'lucide-react'
import AppLayout, { PageHeader } from '../../components/layout/AppLayout'
import { Alert, Avatar, Badge, Button, Card, CardHeader, Skeleton } from '../../components/ui'
import { getAdminStats, getAdminPayouts } from '../../services/admin.service'
import { BOOKING_STATUS, PAYOUT_STATUS, payoutDestination } from '../../constants'
import { formatCOP, getErrorMessage, plural } from '../../utils/format'

const Stat = ({ icon: Icon, label, value, hint, tone, to }) => {
  const content = (
    <Card className={`flex h-full items-center gap-4 ${to ? 'transition hover:border-line-strong' : ''}`}>
      <span className={`flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl ${tone}`}>
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-2xl font-bold text-fg">{value}</p>
        <p className="text-sm text-muted">{label}</p>
        {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
      </div>
    </Card>
  )
  return to ? <Link to={to} className="block">{content}</Link> : content
}

const BOOKING_ORDER = ['PENDING', 'CONFIRMED', 'ACTIVE', 'COMPLETED', 'CANCELLED']

const AdminDashboard = () => {
  const [stats, setStats] = useState(null)
  const [payouts, setPayouts] = useState([])
  const [error, setError] = useState('')

  const load = async () => {
    setError('')
    try {
      const [s, p] = await Promise.all([getAdminStats(), getAdminPayouts()])
      setStats(s)
      setPayouts(p)
    } catch (err) {
      setError(getErrorMessage(err, 'No pudimos cargar el resumen'))
    }
  }

  useEffect(() => { load() }, [])

  const totalBookings = stats ? BOOKING_ORDER.reduce((sum, k) => sum + stats.bookings[k], 0) : 0

  return (
    <AppLayout>
      <PageHeader
        title="Panel de administración"
        description="Resumen de la plataforma y tareas pendientes."
        action={<Button to="/admin/caregivers" leftIcon={ShieldCheck}>Revisar cuidadores</Button>}
      />

      {error ? (
        <Alert title="Algo salió mal">
          <p>{error}</p>
          <Button variant="secondary" size="sm" className="mt-3" leftIcon={RefreshCw} onClick={load}>Reintentar</Button>
        </Alert>
      ) : !stats ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-24" />)}
        </div>
      ) : (
        <div className="space-y-8">
          {stats.reports?.open > 0 && (
            <Alert tone="error">
              {plural(stats.reports.open, 'reporte espera', 'reportes esperan')} respuesta.{' '}
              <Link to="/admin/reports" className="font-semibold text-red-300 hover:underline">Revisar reportes</Link>
            </Alert>
          )}
          {stats.claims?.escalated > 0 && (
            <Alert tone="warning">
              {plural(stats.claims.escalated, 'reclamo espera', 'reclamos esperan')} tu decisión.{' '}
              <Link to="/admin/claims" className="font-semibold hover:underline">Revisar reclamos</Link>
            </Alert>
          )}
          {stats.caregivers.pending > 0 && (
            <Alert tone="warning">
              {plural(stats.caregivers.pending, 'cuidador espera', 'cuidadores esperan')} revisión.{' '}
              <Link to="/admin/caregivers" className="font-semibold text-amber-300 hover:underline">Revisar ahora</Link>
            </Alert>
          )}

          <section>
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted">Usuarios</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Stat icon={PawPrint} label="Dueños de mascotas" value={stats.users.owners} tone="bg-brand-500/10 text-brand-300" to="/admin/users?role=OWNER" />
              <Stat icon={Sparkles} label="Cuidadores publicados" value={stats.caregivers.approved} hint={`${plural(stats.users.caregivers, 'cuenta', 'cuentas')} de cuidador`} tone="bg-emerald-500/10 text-emerald-400" to="/admin/caregivers?status=approved" />
              <Stat icon={ShieldCheck} label="En revisión" value={stats.caregivers.pending} hint={[stats.caregivers.drafts && `${stats.caregivers.drafts} sin enviar`, stats.caregivers.rejected && `${stats.caregivers.rejected} rechazados`, stats.caregivers.suspended && `${stats.caregivers.suspended} suspendidos`].filter(Boolean).join(' · ') || null} tone="bg-amber-500/10 text-amber-400" to="/admin/caregivers" />
              <Stat icon={UserX} label="Cuentas desactivadas" value={stats.users.inactive} tone="bg-red-500/10 text-red-400" to="/admin/users" />
            </div>
          </section>

          <section>
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted">Pagos (modo de prueba)</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Stat icon={Wallet} label="Cobrado" value={formatCOP(stats.payments.approvedAmount)} hint={plural(stats.payments.approvedCount, 'pago aprobado', 'pagos aprobados')} tone="bg-emerald-500/10 text-emerald-400" />
              <Stat icon={Percent} label="Comisión de la plataforma" value={formatCOP(stats.payments.platformFees)} hint="15% de lo cobrado" tone="bg-brand-500/10 text-brand-300" />
              <Stat icon={Undo2} label="Reembolsado" value={formatCOP(stats.payments.refundedAmount)} hint={plural(stats.payments.refundedCount, 'reembolso', 'reembolsos')} tone="bg-sky-500/10 text-sky-400" />
            </div>
          </section>

          <section>
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted">Dinero de los cuidadores</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Stat icon={Landmark} label="En custodia de PetStay" value={formatCOP(stats.wallet.custody)} hint="Pagos de los dueños que aún no salen" tone="bg-brand-500/10 text-brand-300" />
              <Stat icon={HandCoins} label="Por pagar a cuidadores" value={formatCOP(stats.wallet.owedToCaregivers)} hint="Ganancias en espera o disponibles" tone="bg-amber-500/10 text-amber-400" />
              <Stat icon={ArrowDownToLine} label="Pagado a cuidadores" value={formatCOP(stats.wallet.paidOut)} hint={stats.wallet.processing ? `${formatCOP(stats.wallet.processing)} en proceso` : 'Retiros enviados'} tone="bg-emerald-500/10 text-emerald-400" />
            </div>
          </section>

          <Card>
            <CardHeader title="Últimos retiros" description="Se procesan solos tras la confirmación del cuidador por correo" action={<ArrowDownToLine className="h-5 w-5 text-muted" />} />
            {payouts.length === 0 ? (
              <p className="text-sm text-muted">Todavía no hay retiros.</p>
            ) : (
              <ul className="divide-y divide-line">
                {payouts.slice(0, 8).map(p => (
                  <li key={p.id} className="flex flex-wrap items-center gap-3 py-3">
                    <Avatar name={p.user.fullName} src={p.user.avatarUrl} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-fg">{p.user.fullName}</p>
                      <p className="truncate text-xs text-muted">
                        {new Date(p.confirmedAt || p.createdAt).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
                        {p.accountLast4 && ` · ${payoutDestination(p)}`}{p.gatewayRef && ` · ${p.gatewayRef}`}
                      </p>
                    </div>
                    <span className="font-semibold tabular-nums text-fg">{formatCOP(p.amount)}</span>
                    <Badge tone={PAYOUT_STATUS[p.status].tone}>{PAYOUT_STATUS[p.status].label}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="Reservas" description={`${plural(totalBookings, 'reserva', 'reservas')} en total`} action={<CalendarDays className="h-5 w-5 text-muted" />} />
            {totalBookings === 0 ? (
              <p className="text-sm text-muted">Todavía no hay reservas.</p>
            ) : (
              <div className="space-y-3">
                {BOOKING_ORDER.map(k => {
                  const n = stats.bookings[k]
                  const pct = Math.round((n / totalBookings) * 100)
                  return (
                    <div key={k} className="flex items-center gap-3 text-sm">
                      <span className="w-24 flex-shrink-0 text-soft">{BOOKING_STATUS[k].label}</span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface">
                        <div className="h-full rounded-full bg-brand-500" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="w-8 text-right font-semibold tabular-nums text-fg">{n}</span>
                    </div>
                  )
                })}
              </div>
            )}
          </Card>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Link to="/admin/caregivers" className="flex items-center justify-between rounded-2xl border border-line bg-card p-5 transition hover:border-line-strong">
              <span className="flex items-center gap-3 font-semibold text-fg"><ShieldCheck className="h-5 w-5 text-brand-400" /> Revisión de cuidadores</span>
              <ArrowRight className="h-4 w-4 text-muted" />
            </Link>
            <Link to="/admin/users" className="flex items-center justify-between rounded-2xl border border-line bg-card p-5 transition hover:border-line-strong">
              <span className="flex items-center gap-3 font-semibold text-fg"><Users className="h-5 w-5 text-brand-400" /> Usuarios</span>
              <ArrowRight className="h-4 w-4 text-muted" />
            </Link>
          </div>
        </div>
      )}
    </AppLayout>
  )
}

export default AdminDashboard
