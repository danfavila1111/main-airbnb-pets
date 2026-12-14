import { useEffect, useState } from 'react'
import { CreditCard, Lock, FlaskConical } from 'lucide-react'
import { Alert, Button, Input, Modal } from './ui'
import { payBooking } from '../services/bookings.service'
import { formatCOP, formatDate, getErrorMessage, getFieldErrors, plural, nightsBetween } from '../utils/format'

// Pasarela simulada: las mismas tarjetas están en validations/payment.validation.js (backend)
const TEST_CARDS = [
  { number: '4242 4242 4242 4242', label: 'Aprobada' },
  { number: '4000 0000 0000 0002', label: 'Rechazada' },
]

const EMPTY = { cardNumber: '', holderName: '', expiry: '', cvc: '' }

// "4242424242424242" -> "4242 4242 4242 4242"
const formatCardNumber = (v) => v.replace(/\D/g, '').slice(0, 19).replace(/(\d{4})(?=\d)/g, '$1 ')

// "1230" -> "12/30" (y permite borrar la barra)
const formatExpiry = (v, prev) => {
  const digits = v.replace(/\D/g, '').slice(0, 4)
  if (digits.length <= 2) return v.length < prev.length ? digits : digits.length === 2 ? `${digits}/` : digits
  return `${digits.slice(0, 2)}/${digits.slice(2)}`
}

// Validación básica en el cliente; el servidor valida todo (Luhn, vencimiento…)
const validate = (form) => {
  const errors = {}
  const digits = form.cardNumber.replace(/\s/g, '')
  if (!digits) errors.cardNumber = 'El número de tarjeta es requerido'
  else if (digits.length < 13) errors.cardNumber = 'El número de tarjeta está incompleto'
  if (form.holderName.trim().length < 3) errors.holderName = 'Escribe el nombre como aparece en la tarjeta'
  if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(form.expiry)) errors.expiry = 'Usa el formato MM/AA'
  if (!/^\d{3,4}$/.test(form.cvc)) errors.cvc = 'Debe tener 3 o 4 dígitos'
  return errors
}

/**
 * onPaid(booking): pago aprobado. onDeclined(booking): rechazado (la reserva trae el intento fallido).
 */
const PaymentModal = ({ booking, onClose, onPaid, onDeclined }) => {
  const [form, setForm] = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [paying, setPaying] = useState(false)

  useEffect(() => {
    if (booking) {
      setForm(EMPTY)
      setErrors({})
      setSubmitError('')
    }
  }, [booking?.id])

  const set = (key, transform = v => v) => (e) => {
    const value = transform(e.target.value, form[key])
    setForm(f => ({ ...f, [key]: value }))
    if (errors[key]) setErrors(({ [key]: _, ...rest }) => rest)
    setSubmitError('')
  }

  const fillTestCard = (number) => {
    setForm(f => ({ ...f, cardNumber: number, holderName: f.holderName || 'Titular de prueba', expiry: f.expiry || '12/30', cvc: f.cvc || '123' }))
    setErrors({})
    setSubmitError('')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const found = validate(form)
    setErrors(found)
    if (Object.keys(found).length) return

    setPaying(true)
    setSubmitError('')
    try {
      onPaid(await payBooking(booking.id, form))
    } catch (err) {
      if (err.response?.status === 402 && err.response.data?.booking) onDeclined(err.response.data.booking)
      setErrors(getFieldErrors(err))
      setSubmitError(getErrorMessage(err, 'No se pudo procesar el pago'))
    } finally {
      setPaying(false)
    }
  }

  const nights = booking ? nightsBetween(booking.startDate, booking.endDate) : 0

  return (
    <Modal
      open={!!booking}
      onClose={onClose}
      closeDisabled={paying}
      title="Pagar reserva"
      description={booking && `${booking.pet?.name} con ${booking.caregiver?.fullName} · ${formatDate(booking.startDate)} → ${formatDate(booking.endDate)}`}
      footer={
        <>
          <Button variant="secondary" fullWidth onClick={onClose} disabled={paying}>Cancelar</Button>
          <Button type="submit" form="payment-form" fullWidth loading={paying} leftIcon={Lock}>
            {paying ? 'Procesando…' : `Pagar ${booking ? formatCOP(booking.totalPrice) : ''}`}
          </Button>
        </>
      }
    >
      <form id="payment-form" onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="rounded-xl border border-sky-500/20 bg-sky-500/5 p-3 text-xs text-sky-200">
          <p className="mb-2 flex items-center gap-1.5 font-semibold"><FlaskConical className="h-3.5 w-3.5" /> Modo de prueba: no se hace ningún cobro real</p>
          <div className="flex flex-wrap gap-2">
            {TEST_CARDS.map(c => (
              <button
                key={c.number}
                type="button"
                onClick={() => fillTestCard(c.number)}
                className="rounded-lg border border-sky-500/30 px-2.5 py-1 font-mono text-[11px] hover:bg-sky-500/10 transition"
              >
                {c.number} · <span className="font-sans">{c.label}</span>
              </button>
            ))}
          </div>
        </div>

        {submitError && <Alert>{submitError}</Alert>}

        <Input
          label="Número de tarjeta"
          required
          icon={CreditCard}
          inputMode="numeric"
          autoComplete="cc-number"
          placeholder="1234 5678 9012 3456"
          value={form.cardNumber}
          onChange={set('cardNumber', formatCardNumber)}
          error={errors.cardNumber}
        />
        <Input
          label="Nombre del titular"
          required
          autoComplete="cc-name"
          placeholder="Como aparece en la tarjeta"
          maxLength={60}
          value={form.holderName}
          onChange={set('holderName')}
          error={errors.holderName}
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Vencimiento"
            required
            inputMode="numeric"
            autoComplete="cc-exp"
            placeholder="MM/AA"
            value={form.expiry}
            onChange={set('expiry', formatExpiry)}
            error={errors.expiry}
          />
          <Input
            label="CVC"
            required
            inputMode="numeric"
            autoComplete="cc-csc"
            placeholder="123"
            maxLength={4}
            value={form.cvc}
            onChange={set('cvc', v => v.replace(/\D/g, ''))}
            error={errors.cvc}
          />
        </div>

        {booking && (
          <dl className="space-y-1.5 rounded-xl bg-surface p-4 text-sm">
            <div className="flex justify-between text-soft">
              <dt>{plural(nights, 'noche')} de cuidado</dt>
              <dd>{formatCOP(booking.totalPrice)}</dd>
            </div>
            <div className="flex justify-between border-t border-line pt-1.5 font-semibold text-fg">
              <dt>Total a pagar</dt>
              <dd>{formatCOP(booking.totalPrice)}</dd>
            </div>
          </dl>
        )}
        <p className="flex items-center gap-1.5 text-xs text-muted">
          <Lock className="h-3.5 w-3.5" /> Si la reserva se cancela, el pago se reembolsa completo.
        </p>
      </form>
    </Modal>
  )
}

export default PaymentModal
