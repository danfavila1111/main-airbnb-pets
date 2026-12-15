import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AlertTriangle, Ban, Check, RotateCcw, Trash2, X, ExternalLink, Eye, FileText, IdCard, MapPin, Mail, Phone, RefreshCw, CalendarDays, ShieldCheck } from 'lucide-react'
import AppLayout, { PageHeader } from '../../components/layout/AppLayout'
import { Alert, Avatar, Badge, Button, Card, ConfirmDialog, EmptyState, Modal, Skeleton, Spinner, Textarea } from '../../components/ui'
import { useSocketEvent } from '../../context/SocketContext'
import { useToast } from '../../context/ToastContext'
import { approveCaregiver, fetchAdminCaregiverDocument, getAdminCaregivers, getSuspensionImpact, reactivateCaregiver, rejectCaregiver, suspendCaregiver } from '../../services/admin.service'
import { CAREGIVER_DOCUMENTS, ID_DOCUMENT_LABEL, SPECIES_MAP } from '../../constants'
import PhotoGallery from '../../components/PhotoGallery'
import DocumentViewer from '../../components/DocumentViewer'
import { firstName, formatCOP, formatDate, getErrorMessage, getFieldErrors, locationLabel } from '../../utils/format'

const TABS = [
  { key: 'pending', label: 'En revisión', empty: 'No hay cuidadores esperando revisión.' },
  { key: 'approved', label: 'Aprobados', empty: 'Todavía no hay cuidadores aprobados.' },
  { key: 'rejected', label: 'Rechazados', empty: 'No hay perfiles rechazados.' },
  { key: 'suspended', label: 'Suspendidos', empty: 'No hay cuidadores suspendidos.' },
  { key: 'draft', label: 'Sin enviar', empty: 'Nadie tiene una solicitud a medio completar.' },
]

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`

// Texto con lo que pasará con las reservas al suspender
const impactText = ({ pending, confirmed, paid, active }) => {
  const cancel = pending + confirmed
  const parts = []
  parts.push(cancel
    ? `Se cancelarán ${plural(cancel, 'reserva', 'reservas')} (${plural(pending, 'pendiente', 'pendientes')}, ${plural(confirmed, 'confirmada', 'confirmadas')})${paid ? ` y se reembolsarán ${plural(paid, 'pago', 'pagos')}` : ''}. Avisaremos a los dueños.`
    : 'No tiene reservas pendientes ni confirmadas.')
  if (active) parts.push(`${plural(active, 'reserva en curso sigue', 'reservas en curso siguen')} hasta que entregue la mascota.`)
  return parts.join(' ')
}

const yearsLabel = (n) => (n === 0 ? 'menos de 1 año' : `${n}${n >= 30 ? '+' : ''} año${n === 1 ? '' : 's'}`)

// Datos de verificación: documento, experiencia, autorización y archivos (privados)
const Verification = ({ profile: p, onView }) => {
  const byType = Object.fromEntries((p.documents || []).map(d => [d.type, d]))
  // Si se borraron por el plazo de retención no se muestran como "faltantes"
  const purged = !!p.documentsPurgedAt && !(p.documents || []).length
  const missing = purged ? [] : CAREGIVER_DOCUMENTS.filter(d => d.required && !byType[d.type])
  return (
    <div className="mt-4 rounded-xl border border-line p-4">
      <p className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
        <ShieldCheck className="h-3.5 w-3.5" />Verificación (privado)
      </p>
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        <div className="flex items-center gap-2">
          <IdCard className="h-4 w-4 shrink-0 text-muted" />
          <dt className="sr-only">Documento</dt>
          <dd className="text-soft">
            {p.documentNumber
              ? <>{ID_DOCUMENT_LABEL[p.documentType] || p.documentType} <span className="font-semibold text-fg">{p.documentNumber}</span></>
              : <span className="italic text-muted">Sin documento registrado</span>}
          </dd>
        </div>
        <div className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 shrink-0 text-muted" />
          <dt className="sr-only">Autorización de datos</dt>
          <dd className="text-soft">
            {p.dataConsentAt ? <>Autorizó el tratamiento de datos el {formatDate(p.dataConsentAt)}</> : <span className="italic text-muted">Sin autorización de datos</span>}
          </dd>
        </div>
      </dl>

      <div className="mt-3">
        <p className="text-sm font-semibold text-fg">
          Experiencia{p.experienceYears != null && <span className="font-normal text-muted"> · {yearsLabel(p.experienceYears)}</span>}
        </p>
        {p.experience
          ? <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-soft">{p.experience}</p>
          : <p className="mt-1 text-sm italic text-muted">Sin descripción de experiencia.</p>}
      </div>

      {purged ? (
        <p className="mt-4 flex items-center gap-2 rounded-xl bg-surface px-3 py-2.5 text-sm text-muted">
          <Trash2 className="h-4 w-4 shrink-0" />
          Documentos borrados el {formatDate(p.documentsPurgedAt)} por el plazo de retención.
        </p>
      ) : (
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {CAREGIVER_DOCUMENTS.map(doc => {
          const current = byType[doc.type]
          if (!current && !doc.required) return null
          return (
            <li key={doc.type}>
              {current ? (
                <button
                  type="button"
                  onClick={() => onView(p, doc)}
                  className="flex w-full items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2.5 text-left text-sm transition hover:border-brand-500/50 hover:bg-tint/5"
                >
                  {current.mimeType === 'application/pdf' ? <FileText className="h-4 w-4 shrink-0 text-brand-300" /> : <Eye className="h-4 w-4 shrink-0 text-brand-300" />}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-fg">{doc.label}</span>
                    <span className="block text-xs text-muted">Subido el {formatDate(current.uploadedAt)}</span>
                  </span>
                </button>
              ) : (
                <div className="flex items-center gap-3 rounded-xl border border-dashed border-line px-3 py-2.5 text-sm text-muted">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                  <span className="truncate">{doc.label}: falta</span>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      )}
      {p.documentsDeleteAt && (p.documents || []).length > 0 && (
        <p className="mt-3 text-xs text-muted">Los documentos se borrarán automáticamente el {formatDate(p.documentsDeleteAt)}.</p>
      )}
      {missing.length > 0 && p.submittedAt && (
        <p className="mt-3 text-xs text-amber-300">
          Le faltan documentos obligatorios{p.isApproved ? ' (fue aprobado antes de que existieran los requisitos)' : ''}.
        </p>
      )}
    </div>
  )
}

const CaregiverCard = ({ profile: p, status, busy, onApprove, onReject, onView, onSuspend, onReactivate }) => (
  <Card>
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
      <Avatar name={p.user.fullName} src={p.user.avatarUrl} size="lg" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-base font-semibold text-fg">{p.user.fullName}</h3>
          {!p.user.isActive && <Badge tone="danger">Cuenta desactivada</Badge>}
        </div>
        <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
          <span className="flex items-center gap-1.5"><Mail className="h-3.5 w-3.5" />{p.user.email}</span>
          {p.user.phone
            ? <span className="flex items-center gap-1.5"><Phone className="h-3.5 w-3.5" />{p.user.phone}</span>
            : <span className="flex items-center gap-1.5 italic"><Phone className="h-3.5 w-3.5" />Sin teléfono</span>}
          <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" />{locationLabel(p)}{p.address ? ` · ${p.address}` : ''}</span>
          <span className="flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5" />{p.submittedAt ? `Enviado el ${formatDate(p.submittedAt)}` : `Creado el ${formatDate(p.createdAt)}, sin enviar`}</span>
        </div>
      </div>
      <div className="sm:text-right">
        <p className="text-lg font-bold text-fg">{formatCOP(p.pricePerNight)}</p>
        <p className="text-xs text-muted">por noche · hasta {p.maxPets} a la vez</p>
      </div>
    </div>

    <div className="mt-4 flex flex-wrap gap-1.5">
      {p.acceptedPetTypes.map(t => (
        <Badge key={t}>{SPECIES_MAP[t]?.emoji} {SPECIES_MAP[t]?.plural || t}</Badge>
      ))}
    </div>

    {p.bio
      ? <p className="mt-4 whitespace-pre-wrap rounded-xl bg-surface px-4 py-3 text-sm leading-relaxed text-soft">{p.bio}</p>
      : <p className="mt-4 text-sm italic text-muted">Sin descripción.</p>}

    <Verification profile={p} onView={onView} />

    {p.photos?.length > 0
      ? <div className="mt-4"><p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Fotos de su espacio ({p.photos.length})</p><PhotoGallery photos={p.photos} /></div>
      : <p className="mt-4 text-xs text-muted">Sin fotos de su espacio.</p>}

    {status === 'suspended' && (
      <p className="mt-4 rounded-xl border border-red-500/20 bg-red-500/5 px-3 py-2 text-sm text-red-300">
        <span className="font-semibold">Suspendido el {formatDate(p.suspendedAt)}:</span> {p.suspensionReason}
        <span className="mt-1 block text-xs text-muted">No aparece en las búsquedas ni recibe reservas. Al reactivarlo vuelve a publicarse sin pasar por revisión.</span>
      </p>
    )}

    {status === 'rejected' && (
      <p className="mt-4 rounded-xl border border-red-500/20 bg-red-500/5 px-3 py-2 text-sm text-red-300">
        <span className="font-semibold">Rechazado el {formatDate(p.rejectedAt)}:</span> {p.rejectionReason}
        <span className="mt-1 block text-xs text-muted">Volverá a "En revisión" cuando el cuidador corrija su perfil.</span>
      </p>
    )}

    <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
      {status === 'pending' && (
        <>
          <Button variant="success" size="sm" leftIcon={Check} loading={busy} onClick={() => onApprove(p)}>Aprobar</Button>
          <Button variant="danger-ghost" size="sm" leftIcon={X} disabled={busy} onClick={() => onReject(p)}>Rechazar</Button>
        </>
      )}
      {status === 'draft' && (
        <p className="text-xs text-muted">Aún no envía su solicitud: podrás aprobarla o rechazarla cuando la envíe.</p>
      )}
      {status === 'approved' && (
        <>
          <Button to={`/caregivers/${p.id}`} variant="secondary" size="sm" leftIcon={ExternalLink}>Ver perfil público</Button>
          <Button variant="danger-ghost" size="sm" leftIcon={Ban} disabled={busy} onClick={() => onSuspend(p)}>Suspender</Button>
        </>
      )}
      {status === 'suspended' && (
        <Button variant="secondary" size="sm" leftIcon={RotateCcw} loading={busy} onClick={() => onReactivate(p)}>Reactivar</Button>
      )}
    </div>
  </Card>
)

const AdminCaregivers = () => {
  const toast = useToast()
  const [searchParams, setSearchParams] = useSearchParams()
  const tab = TABS.some(t => t.key === searchParams.get('status')) ? searchParams.get('status') : 'pending'
  const setTab = (key) => setSearchParams(key === 'pending' ? {} : { status: key }, { replace: true })

  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)

  const [rejectTarget, setRejectTarget] = useState(null)
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState('')
  const [rejecting, setRejecting] = useState(false)
  const [viewing, setViewing] = useState(null)

  const [suspendTarget, setSuspendTarget] = useState(null)
  const [impact, setImpact] = useState(null)
  const [suspendReason, setSuspendReason] = useState('')
  const [suspendError, setSuspendError] = useState('')
  const [suspending, setSuspending] = useState(false)
  const [reactivateTarget, setReactivateTarget] = useState(null)

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      setItems(await getAdminCaregivers(tab))
    } catch (err) {
      setError(getErrorMessage(err, 'No pudimos cargar los cuidadores'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [tab])

  // Un cuidador envió su solicitud mientras el admin está en la página
  useSocketEvent('caregiver_submitted', () => {
    if (tab === 'pending') load()
    else toast.info('Llegó una nueva solicitud de cuidador')
  })

  const removeItem = (id) => setItems(list => list.filter(p => p.id !== id))

  const handleApprove = async (p) => {
    setBusyId(p.id)
    try {
      await approveCaregiver(p.id)
      removeItem(p.id)
      toast.success(`${firstName(p.user.fullName)} ya aparece en las búsquedas`)
    } catch (err) {
      toast.error(getErrorMessage(err, 'No se pudo aprobar'))
    } finally {
      setBusyId(null)
    }
  }

  const openReject = (p) => {
    setRejectTarget(p)
    setReason('')
    setReasonError('')
  }

  const handleReject = async (e) => {
    e.preventDefault()
    const text = reason.trim()
    if (text.length < 10) {
      setReasonError('Explica el motivo en al menos 10 caracteres; el cuidador lo verá')
      return
    }
    setRejecting(true)
    try {
      await rejectCaregiver(rejectTarget.id, text)
      removeItem(rejectTarget.id)
      toast.success('Perfil rechazado; le avisamos al cuidador')
      setRejectTarget(null)
    } catch (err) {
      setReasonError(getFieldErrors(err).reason || getErrorMessage(err, 'No se pudo rechazar'))
    } finally {
      setRejecting(false)
    }
  }

  const openSuspend = (p) => {
    setSuspendTarget(p)
    setSuspendReason('')
    setSuspendError('')
    setImpact(null)
    getSuspensionImpact(p.id)
      .then(setImpact)
      .catch(err => setImpact({ error: getErrorMessage(err, 'No pudimos consultar sus reservas') }))
  }

  const handleSuspend = async (e) => {
    e.preventDefault()
    const text = suspendReason.trim()
    if (text.length < 10) {
      setSuspendError('Explica el motivo en al menos 10 caracteres; el cuidador lo verá')
      return
    }
    setSuspending(true)
    try {
      const { cancelledBookings } = await suspendCaregiver(suspendTarget.id, text)
      removeItem(suspendTarget.id)
      toast.success(`${firstName(suspendTarget.user.fullName)} fue suspendido${cancelledBookings ? ` y se cancelaron ${plural(cancelledBookings, 'reserva', 'reservas')}` : ''}`)
      setSuspendTarget(null)
    } catch (err) {
      setSuspendError(getFieldErrors(err).reason || getErrorMessage(err, 'No se pudo suspender'))
    } finally {
      setSuspending(false)
    }
  }

  const handleReactivate = async () => {
    const p = reactivateTarget
    setBusyId(p.id)
    try {
      await reactivateCaregiver(p.id)
      removeItem(p.id)
      toast.success(`${firstName(p.user.fullName)} vuelve a aparecer en las búsquedas`)
      setReactivateTarget(null)
    } catch (err) {
      toast.error(getErrorMessage(err, 'No se pudo reactivar'))
    } finally {
      setBusyId(null)
    }
  }

  const current = TABS.find(t => t.key === tab)

  return (
    <AppLayout>
      <PageHeader title="Revisión de cuidadores" description="Solo los cuidadores aprobados aparecen en las búsquedas y pueden recibir reservas." />

      <div className="-mx-4 mb-6 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <div role="tablist" className="inline-flex gap-1 rounded-xl border border-line bg-card p-1">
          {TABS.map(t => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={`whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-medium transition ${
                tab === t.key ? 'bg-brand-600 text-white shadow-glow' : 'text-soft hover:bg-tint/5 hover:text-fg'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <Alert title="Algo salió mal">
          <p>{error}</p>
          <Button variant="secondary" size="sm" className="mt-3" leftIcon={RefreshCw} onClick={load}>Reintentar</Button>
        </Alert>
      ) : loading ? (
        <div className="space-y-4">{[0, 1].map(i => <Skeleton key={i} className="h-56" />)}</div>
      ) : items.length === 0 ? (
        <EmptyState icon={tab === 'pending' ? '✅' : '🗂️'} title={tab === 'pending' ? '¡Todo al día!' : 'Nada por aquí'} description={current.empty} />
      ) : (
        <div className="space-y-4">
          {items.map(p => (
            <CaregiverCard key={p.id} profile={p} status={tab} busy={busyId === p.id} onApprove={handleApprove} onReject={openReject} onView={(profile, doc) => setViewing({ profile, doc })} onSuspend={openSuspend} onReactivate={setReactivateTarget} />
          ))}
        </div>
      )}

      <DocumentViewer
        open={!!viewing}
        onClose={() => setViewing(null)}
        title={viewing && `${viewing.doc.label} · ${viewing.profile.user.fullName}`}
        load={() => fetchAdminCaregiverDocument(viewing.profile.id, viewing.doc.type)}
      />

      <Modal
        open={!!suspendTarget}
        onClose={() => setSuspendTarget(null)}
        closeDisabled={suspending}
        title="Suspender cuidador"
        description={suspendTarget && `${suspendTarget.user.fullName} dejará de aparecer en las búsquedas y no podrá recibir reservas. Verá este motivo.`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" fullWidth onClick={() => setSuspendTarget(null)} disabled={suspending}>Volver</Button>
            <Button type="submit" form="suspend-form" variant="danger" fullWidth loading={suspending} disabled={!impact || !!impact.error}>Suspender</Button>
          </>
        }
      >
        <form id="suspend-form" onSubmit={handleSuspend} noValidate className="space-y-4">
          {!impact ? (
            <div className="flex items-center gap-2 text-sm text-muted"><Spinner className="h-4 w-4" />Consultando sus reservas…</div>
          ) : impact.error ? (
            <Alert>{impact.error}</Alert>
          ) : (
            <Alert tone={impact.pending + impact.confirmed ? 'warning' : 'info'}>{impactText(impact)}</Alert>
          )}
          <Textarea
            label="Motivo de la suspensión"
            required
            value={suspendReason}
            onChange={e => { setSuspendReason(e.target.value); setSuspendError('') }}
            placeholder="Ej. Recibimos varias quejas de dueños sobre el cuidado de sus mascotas."
            rows={4}
            maxLength={300}
            error={suspendError}
          />
        </form>
      </Modal>

      <ConfirmDialog
        open={!!reactivateTarget}
        onClose={() => setReactivateTarget(null)}
        onConfirm={handleReactivate}
        loading={!!reactivateTarget && busyId === reactivateTarget.id}
        tone="primary"
        title="¿Reactivar a este cuidador?"
        description={reactivateTarget && `${reactivateTarget.user.fullName} volverá a aparecer en las búsquedas y podrá recibir reservas. Le avisaremos por correo.`}
        confirmLabel="Reactivar"
      />

      <Modal
        open={!!rejectTarget}
        onClose={() => setRejectTarget(null)}
        closeDisabled={rejecting}
        title="Rechazar perfil"
        description={rejectTarget && `${rejectTarget.user.fullName} verá este motivo y podrá corregir su perfil para enviarlo de nuevo.`}
        size="sm"
        footer={
          <>
            <Button variant="secondary" fullWidth onClick={() => setRejectTarget(null)} disabled={rejecting}>Volver</Button>
            <Button type="submit" form="reject-form" variant="danger" fullWidth loading={rejecting}>Rechazar perfil</Button>
          </>
        }
      >
        <form id="reject-form" onSubmit={handleReject} noValidate>
          <Textarea
            label="Motivo del rechazo"
            required
            value={reason}
            onChange={e => { setReason(e.target.value); setReasonError('') }}
            placeholder="Ej. La foto de tu cédula no se lee bien; sube una más nítida."
            rows={4}
            maxLength={300}
            error={reasonError}
          />
        </form>
      </Modal>
    </AppLayout>
  )
}

export default AdminCaregivers
