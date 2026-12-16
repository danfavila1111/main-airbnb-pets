import { useEffect, useState } from 'react'
import { Scale, MessageCircle, Clock } from 'lucide-react'
import { Alert, Badge, Button, Input, Modal, Select, Textarea } from './ui'
import { openClaim } from '../services/claims.service'
import { CLAIM_REASONS, CLAIM_REASON_LABEL, CLAIM_STATUS } from '../constants'
import { formatCOP, getErrorMessage, getFieldErrors } from '../utils/format'

const moment = (date) => new Date(date).toLocaleString('es-CO', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', timeZone: 'America/Bogota' })

// Lo que se puede reembolsar: lo pagado menos lo ya devuelto
export const refundableOf = (b) => (b.payment?.amount || 0) - (b.payment?.refundedAmount || 0)

/** Estado del reclamo dentro de la tarjeta de la reserva (lo ven el dueño y el cuidador). */
export const ClaimBox = ({ booking: b, isOwner, onWithdraw, onAccept, onEscalate }) => {
  const c = b.claim
  const st = CLAIM_STATUS[c.status]
  const other = isOwner ? b.caregiver : b.owner
  const negotiating = c.status === 'OPEN' && new Date(c.negotiationEndsAt) > new Date()
  const canEscalate = isOwner && c.status === 'OPEN' && !negotiating && new Date(c.escalationEndsAt) > new Date()
  return (
    <div className={`mt-4 rounded-xl border px-4 py-3 text-sm ${c.status === 'OPEN' ? 'border-amber-500/25 bg-amber-500/5' : 'border-line bg-tint/5'}`}>
      <div className="flex flex-wrap items-center gap-2">
        <Scale className="h-4 w-4 text-soft" />
        <span className="font-semibold text-fg">{isOwner ? 'Tu reclamo' : `Reclamo de ${other?.fullName?.split(' ')[0]}`}</span>
        <Badge tone={st.tone}>{st.label}</Badge>
      </div>
      <p className="mt-2 text-soft">
        <span className="font-medium">{CLAIM_REASON_LABEL[c.reason]}</span> · pide {formatCOP(c.requestedAmount)} de reembolso
      </p>
      <p className="mt-1 whitespace-pre-wrap break-words text-muted">"{c.description}"</p>

      {c.status === 'OPEN' && (
        <p className="mt-3 flex items-start gap-2 text-xs text-amber-300">
          <Clock className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
          {negotiating
            ? <span>Tienen hasta el {moment(c.negotiationEndsAt)} para arreglarlo en el chat. {isOwner
                ? `Si llegan a un acuerdo, retira el reclamo; ${other?.fullName?.split(' ')[0]} también puede aceptar tu reembolso.`
                : 'Mientras tanto tu ganancia de esta reserva está congelada.'}</span>
            : <span>Terminó el plazo para arreglarlo entre ustedes. {isOwner ? 'Si no llegaron a un acuerdo, lleva el caso a PetStay (necesitas haber enviado al menos una foto en el chat como prueba)' : 'El dueño puede llevar el caso a PetStay'}; si no {isOwner ? 'lo haces' : 'lo hace'} antes del {moment(c.escalationEndsAt)}, se cierra sin reembolso.</span>}
        </p>
      )}
      {c.status === 'ESCALATED' && (
        <p className="mt-3 text-xs text-sky-300">
          El equipo de PetStay está revisando la conversación y las fotos. {isOwner ? 'Te avisaremos la decisión por correo.' : 'Puedes explicar tu versión y enviar fotos en el chat; tu ganancia sigue congelada hasta la decisión.'}
        </p>
      )}
      {c.status === 'DECIDED' && (
        <div className="mt-3 rounded-lg bg-tint/5 px-3 py-2 text-xs text-soft">
          <p className="font-semibold text-fg">
            {c.refundAmount > 0
              ? `PetStay decidió devolver ${formatCOP(c.refundAmount)} al dueño (${c.ownerPercent} % de lo pagado).`
              : 'PetStay decidió que el pago se queda con el cuidador.'}
          </p>
          {c.resolution && <p className="mt-1 whitespace-pre-wrap">"{c.resolution}"</p>}
        </div>
      )}
      {c.status === 'ACCEPTED' && <p className="mt-2 text-xs text-emerald-300">{isOwner ? `Te devolvimos ${formatCOP(c.refundAmount)} a tu tarjeta.` : `Aceptaste devolver ${formatCOP(c.refundAmount)}; tu ganancia se ajustó.`}</p>}
      {c.status === 'WITHDRAWN' && <p className="mt-2 text-xs text-muted">{isOwner ? 'Retiraste el reclamo.' : 'El dueño retiró el reclamo.'} El pago siguió su curso normal.</p>}
      {c.status === 'EXPIRED' && <p className="mt-2 text-xs text-muted">Se cerró sin reembolso porque no se llevó a PetStay a tiempo.</p>}

      {['OPEN', 'ESCALATED'].includes(c.status) && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button to={`/messages/${b.id}`} size="sm" variant="secondary" leftIcon={MessageCircle}>Ir al chat</Button>
          {canEscalate && <Button size="sm" leftIcon={Scale} onClick={() => onEscalate(b)}>Llevar a PetStay</Button>}
          {isOwner && <Button size="sm" variant="ghost" onClick={() => onWithdraw(b)}>Retirar reclamo</Button>}
          {!isOwner && negotiating && <Button size="sm" variant="outline" onClick={() => onAccept(b)}>Aceptar reembolso de {formatCOP(c.requestedAmount)}</Button>}
        </div>
      )}
    </div>
  )
}

/** Formulario para abrir un reclamo (solo el dueño, sobre una reserva finalizada con la ganancia aún retenida). */
export const OpenClaimModal = ({ booking, onClose, onOpened }) => {
  const [form, setForm] = useState({ reason: '', description: '', amount: '' })
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const max = booking ? refundableOf(booking) : 0

  useEffect(() => {
    if (booking) { setForm({ reason: '', description: '', amount: '' }); setErrors({}) }
  }, [booking])

  const set = (key) => (e) => {
    const value = key === 'amount' ? e.target.value.replace(/\D/g, '').slice(0, 9) : e.target.value
    setForm(f => ({ ...f, [key]: value }))
    setErrors(er => ({ ...er, [key === 'amount' ? 'requestedAmount' : key]: null, form: null }))
  }

  const submit = async (e) => {
    e.preventDefault()
    const description = form.description.trim()
    const amount = Number(form.amount)
    const errs = {}
    if (!form.reason) errs.reason = 'Selecciona el motivo'
    if (description.length < 20) errs.description = `Cuenta qué pasó en al menos 20 caracteres (faltan ${20 - description.length})`
    if (!amount) errs.requestedAmount = 'Indica cuánto pides de reembolso'
    else if (amount > max) errs.requestedAmount = `No puede superar lo que pagaste (${formatCOP(max)})`
    setErrors(errs)
    if (Object.keys(errs).length) return
    setSaving(true)
    try {
      onOpened(await openClaim({ bookingId: booking.id, reason: form.reason, description, requestedAmount: amount }))
    } catch (err) {
      setErrors({ ...getFieldErrors(err), form: getErrorMessage(err, 'No se pudo abrir el reclamo') })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={!!booking}
      onClose={onClose}
      closeDisabled={saving}
      title="Abrir un reclamo"
      description={booking && `Sobre el cuidado de ${booking.pet?.name} con ${booking.caregiver?.fullName}.`}
      size="sm"
      footer={
        <>
          <Button variant="secondary" fullWidth onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button type="submit" form="claim-form" fullWidth loading={saving}>Abrir reclamo</Button>
        </>
      }
    >
      <form id="claim-form" onSubmit={submit} noValidate className="space-y-4">
        {errors.form && <Alert>{errors.form}</Alert>}
        <Alert tone="info">
          {booking?.caregiver?.fullName?.split(' ')[0]} verá tu reclamo y el pago quedará congelado. Tendrán 72 horas para arreglarlo en el chat, donde puedes enviar fotos.
          Si hubo maltrato o peligro, usa mejor "Reportar un problema": va directo a PetStay.
        </Alert>
        <Select label="Motivo" required value={form.reason} onChange={set('reason')} error={errors.reason}>
          <option value="">Selecciona el motivo</option>
          {CLAIM_REASONS.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
        </Select>
        <Textarea
          label="¿Qué pasó?"
          required
          value={form.description}
          onChange={set('description')}
          placeholder="Cuenta qué no salió como esperabas y qué te gustaría que pasara."
          rows={4}
          maxLength={1000}
          error={errors.description}
        />
        <Input
          label="Reembolso que pides"
          required
          inputMode="numeric"
          prefix="$"
          value={form.amount ? Number(form.amount).toLocaleString('es-CO') : ''}
          onChange={set('amount')}
          placeholder="0"
          hint={`Hasta ${formatCOP(max)}, lo que pagaste.`}
          error={errors.requestedAmount}
        />
      </form>
    </Modal>
  )
}
