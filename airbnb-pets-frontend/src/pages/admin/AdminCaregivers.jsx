import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Check, X, ExternalLink, MapPin, Mail, Phone, RefreshCw, CalendarDays } from 'lucide-react'
import AppLayout, { PageHeader } from '../../components/layout/AppLayout'
import { Alert, Avatar, Badge, Button, Card, EmptyState, Modal, Skeleton, Textarea } from '../../components/ui'
import { useToast } from '../../context/ToastContext'
import { approveCaregiver, getAdminCaregivers, rejectCaregiver } from '../../services/admin.service'
import { SPECIES_MAP } from '../../constants'
import PhotoGallery from '../../components/PhotoGallery'
import { firstName, formatCOP, formatDate, getErrorMessage, getFieldErrors, locationLabel } from '../../utils/format'

const TABS = [
  { key: 'pending', label: 'En revisión', empty: 'No hay cuidadores esperando revisión.' },
  { key: 'approved', label: 'Aprobados', empty: 'Todavía no hay cuidadores aprobados.' },
  { key: 'rejected', label: 'Rechazados', empty: 'No hay perfiles rechazados.' },
]

const CaregiverCard = ({ profile: p, status, busy, onApprove, onReject }) => (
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
          {p.user.phone && <span className="flex items-center gap-1.5"><Phone className="h-3.5 w-3.5" />{p.user.phone}</span>}
          <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" />{locationLabel(p)}{p.address ? ` · ${p.address}` : ''}</span>
          <span className="flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5" />Enviado el {formatDate(p.createdAt)}</span>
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

    {p.photos?.length > 0
      ? <div className="mt-4"><p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Fotos de su espacio ({p.photos.length})</p><PhotoGallery photos={p.photos} /></div>
      : <p className="mt-4 text-xs text-muted">Sin fotos de su espacio.</p>}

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
      {status === 'approved' && (
        <Button to={`/caregivers/${p.id}`} variant="secondary" size="sm" leftIcon={ExternalLink}>Ver perfil público</Button>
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
                tab === t.key ? 'bg-brand-600 text-white shadow-glow' : 'text-soft hover:bg-white/5 hover:text-fg'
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
            <CaregiverCard key={p.id} profile={p} status={tab} busy={busyId === p.id} onApprove={handleApprove} onReject={openReject} />
          ))}
        </div>
      )}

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
            placeholder="Ej. Describe mejor el espacio donde recibirás a las mascotas."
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
