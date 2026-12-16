import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowRight, Ban, CalendarDays, Check, Mail, RefreshCw, UserX, X } from 'lucide-react'
import AppLayout, { PageHeader } from '../../components/layout/AppLayout'
import { Alert, Avatar, Badge, Button, Card, ConfirmDialog, EmptyState, Modal, Skeleton, Textarea } from '../../components/ui'
import SuspendCaregiverModal from '../../components/admin/SuspendCaregiverModal'
import { useToast } from '../../context/ToastContext'
import { useSocketEvent } from '../../context/SocketContext'
import { getAdminReports, resolveReport, setUserActive } from '../../services/admin.service'
import { BOOKING_STATUS, REPORT_REASON_LABEL, REPORT_STATUS, ROLE_LABEL, SPECIES_MAP, STRIKE_LIMIT, reviewStatus } from '../../constants'
import { firstName, formatDate, getErrorMessage, getFieldErrors } from '../../utils/format'

const TABS = [
  { key: 'open', label: 'Abiertos', empty: 'No hay reportes por revisar.' },
  { key: 'closed', label: 'Cerrados', empty: 'Todavía no hay reportes cerrados.' },
]

// Estado del perfil del cuidador reportado (para saber si se puede suspender)
const PROFILE_BADGE = {
  approved: { tone: 'success', label: 'Publicado' },
  suspended: { tone: 'danger', label: 'Suspendido' },
  pending: { tone: 'warning', label: 'En revisión' },
  rejected: { tone: 'danger', label: 'Rechazado' },
  draft: { tone: 'neutral', label: 'Sin enviar' },
}

const Person = ({ title, user, children }) => (
  <div className="min-w-0 flex-1 rounded-xl bg-surface px-4 py-3">
    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">{title}</p>
    <div className="flex items-center gap-3">
      <Avatar name={user.fullName} src={user.avatarUrl} size="sm" />
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-fg">{user.fullName}</p>
        <p className="flex items-center gap-1 truncate text-xs text-muted"><Mail className="h-3 w-3 shrink-0" />{user.email}</p>
      </div>
    </div>
    {children}
  </div>
)

const ReportCard = ({ report: r, onResolve, onSuspend, onDeactivate, onFilter }) => {
  const st = REPORT_STATUS[r.status]
  // Solo los cuidadores tienen perfil que suspender; a un dueño se le desactiva la cuenta
  const profileStatus = r.reported.caregiverProfile ? reviewStatus(r.reported.caregiverProfile) : null
  const reportedIsOwner = r.reported.role === 'OWNER'
  const pet = r.booking.pet
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="danger">{REPORT_REASON_LABEL[r.reason]}</Badge>
        <Badge tone={st.tone} dot>{st.label}</Badge>
        <span className="ml-auto flex items-center gap-1.5 text-xs text-muted"><CalendarDays className="h-3.5 w-3.5" />Reportado el {formatDate(r.createdAt)}</span>
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <Person title={`Lo reporta · ${ROLE_LABEL[r.reporter.role]}`} user={r.reporter} />
        <Person title={`Reportado · ${ROLE_LABEL[r.reported.role]}`} user={r.reported}>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {profileStatus && <Badge tone={PROFILE_BADGE[profileStatus].tone}>{PROFILE_BADGE[profileStatus].label}</Badge>}
            {!r.reported.isActive && <Badge tone="danger">Cuenta desactivada</Badge>}
            <Badge tone={r.reported.activeStrikes ? 'warning' : 'neutral'}>{r.reported.activeStrikes || 0} de {STRIKE_LIMIT} faltas</Badge>
            <button type="button" onClick={() => onFilter(r.reported)} className="text-xs font-semibold text-brand-300 hover:underline">
              Ver todos sus reportes
            </button>
          </div>
        </Person>
      </div>

      <p className="mt-4 text-sm text-soft">
        Reserva de <span className="font-semibold text-fg">{SPECIES_MAP[pet.species]?.emoji} {pet.name}</span>{' '}
        del {formatDate(r.booking.startDate, { day: 'numeric', month: 'short' })} al {formatDate(r.booking.endDate, { day: 'numeric', month: 'short', year: 'numeric' })}
        {' · '}<span className="text-muted">{BOOKING_STATUS[r.booking.status]?.label}</span>
      </p>
      <p className="mt-2 whitespace-pre-wrap rounded-xl border border-line px-4 py-3 text-sm leading-relaxed text-soft">{r.description}</p>

      {r.status !== 'OPEN' && (
        <p className="mt-4 rounded-xl bg-surface px-4 py-3 text-sm text-soft">
          <span className="font-semibold text-fg">{r.status === 'RESOLVED' ? 'Resuelto' : 'Descartado'} el {formatDate(r.resolvedAt)}.</span>{' '}
          Respuesta a quien reportó: {r.resolution}
          {r.strike && (
            <span className="mt-2 block text-amber-300">
              {r.strike.revokedAt ? 'Falta de conducta confirmada y luego anulada' : 'Falta de conducta confirmada'}: {r.strike.note}
            </span>
          )}
        </p>
      )}

      {r.status === 'OPEN' && (
        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
          <Button variant="success" size="sm" leftIcon={Check} onClick={() => onResolve(r, 'RESOLVED')}>Resolver</Button>
          <Button variant="ghost" size="sm" leftIcon={X} onClick={() => onResolve(r, 'DISMISSED')}>Descartar</Button>
          {profileStatus === 'approved' && (
            <Button variant="danger-ghost" size="sm" leftIcon={Ban} onClick={() => onSuspend(r)}>Suspender cuidador</Button>
          )}
          {reportedIsOwner && r.reported.isActive && (
            <Button variant="danger-ghost" size="sm" leftIcon={UserX} onClick={() => onDeactivate(r)}>Desactivar cuenta del dueño</Button>
          )}
        </div>
      )}
    </Card>
  )
}

const RESOLVE_COPY = {
  RESOLVED: { title: 'Resolver reporte', button: 'Resolver', placeholder: 'Ej. Hablamos con el cuidador y le dimos una advertencia. Gracias por avisarnos.' },
  DISMISSED: { title: 'Descartar reporte', button: 'Descartar', placeholder: 'Ej. Revisamos la conversación de la reserva y no encontramos un incumplimiento.' },
}

const AdminReports = () => {
  const toast = useToast()
  const [searchParams, setSearchParams] = useSearchParams()
  const tab = TABS.some(t => t.key === searchParams.get('status')) ? searchParams.get('status') : 'open'
  const userId = searchParams.get('user') || ''
  const setParams = (next) => {
    const params = { ...(next.status !== 'open' && { status: next.status }), ...(next.user && { user: next.user }) }
    setSearchParams(params, { replace: true })
  }

  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [userName, setUserName] = useState('')
  const [deactivateTarget, setDeactivateTarget] = useState(null)
  const [deactivating, setDeactivating] = useState(false)

  const [resolveTarget, setResolveTarget] = useState(null)
  const [resolution, setResolution] = useState('')
  const [resolveError, setResolveError] = useState('')
  const [resolving, setResolving] = useState(false)
  const [strike, setStrike] = useState(false)
  const [strikeNote, setStrikeNote] = useState('')
  const [strikeError, setStrikeError] = useState('')
  const [suspendTarget, setSuspendTarget] = useState(null)

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const list = await getAdminReports(tab, userId)
      setItems(list)
      if (userId && list[0]) setUserName(list[0].reported.fullName)
    } catch (err) {
      setError(getErrorMessage(err, 'No pudimos cargar los reportes'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [tab, userId])

  // Llegó un reporte mientras el admin está en la página
  useSocketEvent('report_created', () => {
    if (tab === 'open') load()
    else toast.info('Llegó un nuevo reporte')
  })

  const openResolve = (report, outcome, text = '') => {
    setResolveTarget({ report, outcome })
    setResolution(text)
    setResolveError('')
    setStrike(false)
    setStrikeNote('')
    setStrikeError('')
  }

  const handleResolve = async (e) => {
    e.preventDefault()
    const text = resolution.trim()
    if (text.length < 10) {
      setResolveError('Escribe una respuesta de al menos 10 caracteres; el dueño la recibirá por correo')
      return
    }
    const note = strikeNote.trim()
    if (strike && note.length < 10) {
      setStrikeError('Explica la falta en al menos 10 caracteres (la verá la persona sancionada)')
      return
    }
    setResolving(true)
    try {
      await resolveReport(resolveTarget.report.id, resolveTarget.outcome, text, strike ? { strike: true, strikeNote: note } : {})
      if (strike) {
        const n = (resolveTarget.report.reported.activeStrikes || 0) + 1
        toast[n >= STRIKE_LIMIT ? 'error' : 'info'](n >= STRIKE_LIMIT
          ? `${firstName(resolveTarget.report.reported.fullName)} llegó a ${STRIKE_LIMIT} faltas: su cuenta se bloqueó automáticamente`
          : `Falta registrada: ${firstName(resolveTarget.report.reported.fullName)} lleva ${n} de ${STRIKE_LIMIT}`)
      }
      setItems(list => list.filter(r => r.id !== resolveTarget.report.id))
      toast.success(resolveTarget.outcome === 'RESOLVED' ? 'Reporte resuelto; le avisamos a quien reportó' : 'Reporte descartado; le avisamos a quien reportó')
      setResolveTarget(null)
    } catch (err) {
      setResolveError(getFieldErrors(err).resolution || getErrorMessage(err, 'No se pudo cerrar el reporte'))
    } finally {
      setResolving(false)
    }
  }

  // Al suspender desde un reporte, se propone cerrarlo como resuelto
  const handleSuspended = () => {
    const { report } = suspendTarget
    setSuspendTarget(null)
    setItems(list => list.map(r => (r.reported.id === report.reported.id
      ? { ...r, reported: { ...r.reported, caregiverProfile: { ...r.reported.caregiverProfile, isApproved: false, suspendedAt: new Date().toISOString() } } }
      : r)))
    openResolve(report, 'RESOLVED', `Suspendimos a ${firstName(report.reported.fullName)} de PetStay. Gracias por avisarnos.`)
  }

  // Desactivar la cuenta de un dueño reportado: cierra sus sesiones (y se propone cerrar el reporte)
  const handleDeactivate = async () => {
    const report = deactivateTarget
    setDeactivating(true)
    try {
      await setUserActive(report.reported.id, false)
      setItems(list => list.map(r => (r.reported.id === report.reported.id ? { ...r, reported: { ...r.reported, isActive: false } } : r)))
      toast.success(`Desactivamos la cuenta de ${firstName(report.reported.fullName)}`)
      setDeactivateTarget(null)
      openResolve(report, 'RESOLVED', `Desactivamos la cuenta de ${firstName(report.reported.fullName)} en PetStay. Gracias por avisarnos.`)
    } catch (err) {
      toast.error(getErrorMessage(err, 'No se pudo desactivar la cuenta'))
    } finally {
      setDeactivating(false)
    }
  }

  const current = TABS.find(t => t.key === tab)
  const copy = resolveTarget && RESOLVE_COPY[resolveTarget.outcome]

  return (
    <AppLayout>
      <PageHeader title="Reportes" description="Problemas que dueños y cuidadores reportaron sobre la otra persona de una reserva. El reportado no ve los reportes." />

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div role="tablist" className="inline-flex gap-1 rounded-xl border border-line bg-card p-1">
          {TABS.map(t => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setParams({ status: t.key, user: userId })}
              className={`whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-medium transition ${
                tab === t.key ? 'bg-brand-600 text-white shadow-glow' : 'text-soft hover:bg-tint/5 hover:text-fg'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {userId && (
          <span className="inline-flex items-center gap-2 rounded-full border border-line bg-card px-3 py-1.5 text-sm text-soft">
            Reportes sobre {userName || 'este usuario'}
            <button type="button" onClick={() => setParams({ status: tab })} aria-label="Quitar filtro" className="text-muted hover:text-fg">
              <X className="h-4 w-4" />
            </button>
          </span>
        )}
      </div>

      {error ? (
        <Alert title="Algo salió mal">
          <p>{error}</p>
          <Button variant="secondary" size="sm" className="mt-3" leftIcon={RefreshCw} onClick={load}>Reintentar</Button>
        </Alert>
      ) : loading ? (
        <div className="space-y-4">{[0, 1].map(i => <Skeleton key={i} className="h-64" />)}</div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={tab === 'open' ? '✅' : '🗂️'}
          title={tab === 'open' ? '¡Todo al día!' : 'Nada por aquí'}
          description={userId ? 'No tiene reportes en esta pestaña.' : current.empty}
          action={userId && <Button variant="secondary" size="sm" onClick={() => setParams({ status: tab })}>Ver todos los reportes</Button>}
        />
      ) : (
        <div className="space-y-4">
          {items.map(r => (
            <ReportCard
              key={r.id}
              report={r}
              onResolve={openResolve}
              onSuspend={(report) => setSuspendTarget({ profileId: report.reported.caregiverProfile.id, fullName: report.reported.fullName, report })}
              onDeactivate={setDeactivateTarget}
              onFilter={(user) => { setUserName(user.fullName); setParams({ status: tab, user: user.id }) }}
            />
          ))}
        </div>
      )}

      <p className="mt-6 text-xs text-muted">
        ¿Necesitas ver su perfil y documentos? Ve a <Link to="/admin/caregivers?status=approved" className="font-semibold text-brand-300 hover:underline">Revisión de cuidadores <ArrowRight className="inline h-3 w-3" /></Link>
      </p>

      <ConfirmDialog
        open={!!deactivateTarget}
        onClose={() => setDeactivateTarget(null)}
        onConfirm={handleDeactivate}
        loading={deactivating}
        tone="danger"
        title="¿Desactivar la cuenta de este dueño?"
        description={deactivateTarget && `${deactivateTarget.reported.fullName} no podrá iniciar sesión ni hacer reservas y se cerrarán sus sesiones abiertas. Puedes reactivarla desde Usuarios.`}
        confirmLabel="Desactivar cuenta"
      />

      <SuspendCaregiverModal
        target={suspendTarget}
        initialReason={suspendTarget ? `Reporte de un dueño: ${REPORT_REASON_LABEL[suspendTarget.report.reason].toLowerCase()}.` : ''}
        onClose={() => setSuspendTarget(null)}
        onSuspended={handleSuspended}
      />

      <Modal
        open={!!resolveTarget}
        onClose={() => setResolveTarget(null)}
        closeDisabled={resolving}
        title={copy?.title}
        description={resolveTarget && `${resolveTarget.report.reporter.fullName} recibirá esta respuesta por correo. ${resolveTarget.report.reported.fullName} no la ve.`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" fullWidth onClick={() => setResolveTarget(null)} disabled={resolving}>Volver</Button>
            <Button type="submit" form="resolve-form" variant={resolveTarget?.outcome === 'RESOLVED' ? 'success' : 'primary'} fullWidth loading={resolving}>{copy?.button}</Button>
          </>
        }
      >
        <form id="resolve-form" onSubmit={handleResolve} noValidate>
          <Textarea
            label="Respuesta para quien reportó"
            required
            value={resolution}
            onChange={e => { setResolution(e.target.value); setResolveError('') }}
            placeholder={copy?.placeholder}
            rows={4}
            maxLength={500}
            error={resolveError}
          />
          {resolveTarget?.outcome === 'RESOLVED' && (
            <div className="mt-4 rounded-xl border border-line px-4 py-3">
              <label className="flex cursor-pointer items-start gap-2.5 text-sm text-fg">
                <input type="checkbox" checked={strike} onChange={e => { setStrike(e.target.checked); setStrikeError('') }} className="mt-0.5 h-4 w-4 accent-brand-600" />
                <span>
                  <span className="font-semibold">Confirmar falta de conducta</span>
                  <span className="block text-xs text-muted">
                    {resolveTarget.report.reported.fullName} lleva {resolveTarget.report.reported.activeStrikes || 0} de {STRIKE_LIMIT}.
                    {(resolveTarget.report.reported.activeStrikes || 0) + 1 >= STRIKE_LIMIT
                      ? ' Con esta llega al límite y su cuenta se bloqueará automáticamente.'
                      : ' Con ' + STRIKE_LIMIT + ' vigentes su cuenta se bloquea sola; cada una vence a los 12 meses.'}
                  </span>
                </span>
              </label>
              {strike && (
                <Textarea
                  className="mt-3"
                  label="Motivo de la falta"
                  required
                  value={strikeNote}
                  onChange={e => { setStrikeNote(e.target.value); setStrikeError('') }}
                  placeholder="Ej. Dejó a la mascota sola sin avisar al dueño."
                  rows={2}
                  maxLength={500}
                  error={strikeError}
                  hint="Lo verá la persona sancionada, con cuántas faltas lleva."
                />
              )}
            </div>
          )}
        </form>
      </Modal>
    </AppLayout>
  )
}

export default AdminReports
