import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ShieldCheck, Users, PawPrint, Sparkles, CalendarDays, Wallet, Undo2, Percent, ArrowRight, RefreshCw, UserX } from 'lucide-react'
import AppLayout, { PageHeader } from '../../components/layout/AppLayout'
import { Alert, Button, Card, CardHeader, Skeleton } from '../../components/ui'
import { getAdminStats } from '../../services/admin.service'
import { BOOKING_STATUS } from '../../constants'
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
  const [error, setError] = useState('')

  const load = async () => {
    setError('')
    try {
      setStats(await getAdminStats())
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
              {plural(stats.reports.open, 'reporte de un dueño espera', 'reportes de dueños esperan')} respuesta.{' '}
              <Link to="/admin/reports" className="font-semibold text-red-300 hover:underline">Revisar reportes</Link>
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
