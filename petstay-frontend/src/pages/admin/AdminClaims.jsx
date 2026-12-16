import { useEffect, useMemo, useState } from 'react'
import { CalendarDays, Mail, MessageCircle, RefreshCw, Scale } from 'lucide-react'
import AppLayout, { PageHeader } from '../../components/layout/AppLayout'
import { Alert, Avatar, Badge, Button, Card, EmptyState, Input, Modal, Skeleton, Spinner, Textarea } from '../../components/ui'
import ChatPhoto from '../../components/ChatPhoto'
import { useToast } from '../../context/ToastContext'
import { useSocketEvent } from '../../context/SocketContext'
import { decideClaim, fetchAdminClaimPhoto, getAdminClaim, getAdminClaims } from '../../services/admin.service'
import { CLAIM_REASON_LABEL, SPECIES_MAP } from '../../constants'
import { firstName, formatCOP, formatDate, getErrorMessage, getFieldErrors } from '../../utils/format'

// Reclamos que los dueños llevaron a PetStay porque no se arreglaron con el cuidador en 72 h.
// El admin lee la conversación de la reserva (solo en estos casos) y decide qué % de lo pagado vuelve al dueño.
const TABS = [
  { key: 'escalated', label: 'Por decidir', empty: 'No hay reclamos esperando una decisión.' },
  { key: 'decided', label: 'Decididos', empty: 'Todavía no has decidido reclamos.' },
]
const FEE = 0.15
const moment = (d) => new Date(d).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/Bogota' })
const refundableOf = (c) => c.booking.payment.amount - c.booking.payment.refundedAmount

const Party = ({ title, user }) => (
  <div className="min-w-0 flex-1 rounded-xl bg-surface px-4 py-3">
    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">{title}</p>
    <div className="flex items-center gap-3">
      <Avatar name={user.fullName} src={user.avatarUrl} size="sm" />
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-fg">{user.fullName}</p>
        <p className="flex items-center gap-1 truncate text-xs text-muted"><Mail className="h-3 w-3 shrink-0" />{user.email}</p>
      </div>
    </div>
  </div>
)

const ClaimCard = ({ claim: c, onOpen }) => {
  const pet = c.booking.pet
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="warning">{CLAIM_REASON_LABEL[c.reason]}</Badge>
        {c.status === 'DECIDED' ? <Badge tone="neutral">Decidido</Badge> : <Badge tone="info" dot>Por decidir</Badge>}
        <span className="ml-auto flex items-center gap-1.5 text-xs text-muted">
          <CalendarDays className="h-3.5 w-3.5" />
          {c.status === 'DECIDED' ? `Decidido el ${formatDate(c.resolvedAt)}` : `Llegó el ${moment(c.escalatedAt)}`}
        </span>
      </div>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <Party title="Reclama · Dueño" user={c.owner} />
        <Party title="Cuidador" user={c.caregiver} />
      </div>
      <p className="mt-4 text-sm text-soft">
        Reserva de <span className="font-semibold text-fg">{SPECIES_MAP[pet.species]?.emoji} {pet.name}</span>{' '}
        del {formatDate(c.booking.startDate, { day: 'numeric', month: 'short' })} al {formatDate(c.booking.endDate, { day: 'numeric', month: 'short', year: 'numeric' })}
        {' · '}pagó <span className="font-semibold text-fg">{formatCOP(c.booking.payment.amount)}</span>
        {' · '}pide <span className="font-semibold text-fg">{formatCOP(c.requestedAmount)}</span>
      </p>
      <p className="mt-2 whitespace-pre-wrap rounded-xl border border-line px-4 py-3 text-sm leading-relaxed text-soft">{c.description}</p>
      {c.status === 'DECIDED' && (
        <p className="mt-4 rounded-xl bg-surface px-4 py-3 text-sm text-soft">
          <span className="font-semibold text-fg">
            {c.refundAmount > 0 ? `${c.ownerPercent} % al dueño (${formatCOP(c.refundAmount)}).` : 'Todo al cuidador.'}
          </span>{' '}
          {c.resolution}
          {c.decidedBy && <span className="block pt-1 text-xs text-muted">Decidió {c.decidedBy.fullName}</span>}
        </p>
      )}
      <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
        {c.status === 'ESCALATED'
          ? <Button size="sm" leftIcon={Scale} onClick={() => onOpen(c)}>Revisar y decidir</Button>
          : <Button size="sm" variant="secondary" leftIcon={MessageCircle} onClick={() => onOpen(c)}>Ver conversación</Button>}
      </div>
    </Card>
  )
}

// Conversación de la reserva, de solo lectura
const Transcript = ({ claim }) => {
  const fetcher = useMemo(() => (photoId) => fetchAdminClaimPhoto(claim.id, photoId), [claim.id])
  if (!claim.messages.length) return <p className="py-6 text-center text-sm text-muted">No escribieron nada en el chat de esta reserva.</p>
  return (
    <div className="max-h-[45vh] space-y-2 overflow-y-auto rounded-xl border border-line bg-surface p-3">
      {claim.messages.map(m => {
        const fromOwner = m.senderId === claim.owner.id
        return (
          <div key={m.id} className={`flex ${fromOwner ? 'justify-start' : 'justify-end'}`}>
            <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${fromOwner ? 'bg-card text-fg' : 'bg-brand-600 text-white'}`}>
              <p className={`mb-0.5 text-[11px] font-semibold ${fromOwner ? 'text-muted' : 'text-white/80'}`}>
                {firstName((fromOwner ? claim.owner : claim.caregiver).fullName)} · {fromOwner ? 'dueño' : 'cuidador'} · {moment(m.sentAt)}
              </p>
              {m.photo && <ChatPhoto photoId={m.photo.id} fetcher={fetcher} />}
              {m.content && <p className="whitespace-pre-wrap break-words">{m.content}</p>}
            </div>
          </div>
        )
      })}
    </div>
  )
}

const OPTIONS = [
  { key: 'caregiver', label: 'Todo al cuidador', percent: 0 },
  { key: 'owner', label: 'Todo al dueño', percent: 100 },
  { key: 'split', label: 'Dividir', percent: null },
]

const DecideModal = ({ target, onClose, onDecided }) => {
  const toast = useToast()
  const [claim, setClaim] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [option, setOption] = useState('')
  const [percent, setPercent] = useState('')
  const [resolution, setResolution] = useState('')
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!target) return
    setClaim(null); setLoadError(''); setOption(''); setPercent(''); setResolution(''); setErrors({})
    getAdminClaim(target.id).then(setClaim).catch(err => setLoadError(getErrorMessage(err, 'No pudimos cargar la conversación')))
  }, [target])

  const deciding = target?.status === 'ESCALATED'
  const ownerPercent = option === 'split' ? Number(percent) : OPTIONS.find(o => o.key === option)?.percent
  const refundable = claim ? refundableOf(claim) : 0
  const toOwner = Number.isFinite(ownerPercent) ? Math.round(refundable * ownerPercent / 100) : null
  const kept = toOwner === null ? null : refundable - toOwner

  const submit = async (e) => {
    e.preventDefault()
    const errs = {}
    if (!option) errs.option = 'Elige cómo se reparte el pago'
    else if (option === 'split' && !(ownerPercent >= 1 && ownerPercent <= 99)) errs.ownerPercent = 'Escribe un porcentaje entre 1 y 99'
    if (resolution.trim().length < 20) errs.resolution = 'Explica la decisión en al menos 20 caracteres (la reciben el dueño y el cuidador)'
    setErrors(errs)
    if (Object.keys(errs).length) return
    setSaving(true)
    try {
      const decided = await decideClaim(claim.id, ownerPercent, resolution.trim())
      toast.success('Decisión registrada. Les avisamos al dueño y al cuidador.')
      onDecided(decided)
    } catch (err) {
      setErrors({ ...getFieldErrors(err), form: getErrorMessage(err, 'No se pudo registrar la decisión') })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={!!target}
      onClose={onClose}
      closeDisabled={saving}
      size="xl"
      title={deciding ? 'Revisar y decidir el reclamo' : 'Conversación del reclamo'}
      description={target && `${target.owner.fullName} (dueño) y ${target.caregiver.fullName} (cuidador) · reserva de ${target.booking.pet.name}`}
      footer={deciding && claim && (
        <>
          <Button variant="secondary" fullWidth onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button type="submit" form="decide-form" fullWidth loading={saving}>Confirmar decisión</Button>
        </>
      )}
    >
      {loadError ? <Alert>{loadError}</Alert> : !claim ? (
        <div className="flex justify-center py-10"><Spinner className="h-6 w-6" /></div>
      ) : (
        <div className="space-y-5">
          <div className="rounded-xl border border-line px-4 py-3 text-sm text-soft">
            <p><span className="font-semibold text-fg">{CLAIM_REASON_LABEL[claim.reason]}</span> · pide {formatCOP(claim.requestedAmount)} de {formatCOP(claim.booking.payment.amount)} pagados</p>
            <p className="mt-1 whitespace-pre-wrap">"{claim.description}"</p>
          </div>
          <div>
            <p className="mb-2 text-sm font-semibold text-fg">Conversación de la reserva</p>
            <Transcript claim={claim} />
          </div>

          {deciding && (
            <form id="decide-form" onSubmit={submit} noValidate className="space-y-4 border-t border-line pt-5">
              {errors.form && <Alert>{errors.form}</Alert>}
              <fieldset>
                <legend className="mb-2 text-sm font-semibold text-fg">¿Cómo se reparte el pago? <span className="text-brand-300">*</span></legend>
                <div className="grid gap-2 sm:grid-cols-3">
                  {OPTIONS.map(o => (
                    <label key={o.key} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-sm transition ${option === o.key ? 'border-brand-500 bg-brand-500/10 text-fg' : 'border-line text-soft hover:bg-tint/5'}`}>
                      <input type="radio" name="option" value={o.key} checked={option === o.key} onChange={() => { setOption(o.key); setErrors(er => ({ ...er, option: null })) }} className="accent-brand-600" />
                      {o.label}
                    </label>
                  ))}
                </div>
                {errors.option && <p className="mt-1.5 text-xs text-red-400">{errors.option}</p>}
              </fieldset>
              {option === 'split' && (
                <Input
                  label="Porcentaje que vuelve al dueño"
                  required
                  inputMode="numeric"
                  suffix="%"
                  value={percent}
                  onChange={e => { setPercent(e.target.value.replace(/\D/g, '').slice(0, 2)); setErrors(er => ({ ...er, ownerPercent: null })) }}
                  placeholder="Ej. 30"
                  error={errors.ownerPercent}
                />
              )}
              {toOwner !== null && (
                <p className="rounded-xl bg-surface px-4 py-3 text-sm text-soft">
                  Al dueño: <span className="font-semibold text-fg">{formatCOP(toOwner)}</span>
                  {' · '}Al cuidador: <span className="font-semibold text-fg">{formatCOP(kept - Math.round(kept * FEE))}</span>
                  <span className="text-muted"> ({formatCOP(kept)} menos la comisión del 15 %)</span>
                </p>
              )}
              <Textarea
                label="Explicación de la decisión"
                required
                value={resolution}
                onChange={e => { setResolution(e.target.value); setErrors(er => ({ ...er, resolution: null })) }}
                placeholder="Ej. Las fotos muestran que la jaula quedó sucia, pero el resto del cuidado se cumplió."
                rows={3}
                maxLength={1000}
                error={errors.resolution}
                hint="La reciben el dueño y el cuidador. La decisión es definitiva."
              />
            </form>
          )}
        </div>
      )}
    </Modal>
  )
}

const AdminClaims = () => {
  const [tab, setTab] = useState('escalated')
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [target, setTarget] = useState(null)

  const load = async (quiet = false) => {
    if (!quiet) setLoading(true)
    setError('')
    try {
      setItems(await getAdminClaims(tab))
    } catch (err) {
      setError(getErrorMessage(err, 'No pudimos cargar los reclamos'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [tab])
  useSocketEvent('claim_escalated', () => { if (tab === 'escalated') load(true) })

  const current = TABS.find(t => t.key === tab)

  return (
    <AppLayout>
      <PageHeader title="Reclamos" description="Casos que un dueño llevó a PetStay porque no se arregló con el cuidador. Solo aquí puedes leer el chat de la reserva; tu decisión reparte el pago y no bloquea cuentas." />

      <div role="tablist" className="mb-6 inline-flex gap-1 rounded-xl border border-line bg-card p-1">
        {TABS.map(t => (
          <button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-medium transition ${tab === t.key ? 'bg-brand-600 text-white shadow-glow' : 'text-soft hover:bg-tint/5 hover:text-fg'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error ? (
        <Alert title="Algo salió mal">
          <p>{error}</p>
          <Button variant="secondary" size="sm" className="mt-3" leftIcon={RefreshCw} onClick={() => load()}>Reintentar</Button>
        </Alert>
      ) : loading ? (
        <div className="space-y-4">{[0, 1].map(i => <Skeleton key={i} className="h-64" />)}</div>
      ) : items.length === 0 ? (
        <EmptyState icon={tab === 'escalated' ? '✅' : '🗂️'} title={tab === 'escalated' ? '¡Todo al día!' : 'Nada por aquí'} description={current.empty} />
      ) : (
        <div className="space-y-4">
          {items.map(c => <ClaimCard key={c.id} claim={c} onOpen={setTarget} />)}
        </div>
      )}

      <DecideModal
        target={target}
        onClose={() => setTarget(null)}
        onDecided={(decided) => { setTarget(null); setItems(list => list.filter(c => c.id !== decided.id)) }}
      />
    </AppLayout>
  )
}

export default AdminClaims
