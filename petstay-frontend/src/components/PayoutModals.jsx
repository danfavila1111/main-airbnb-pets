import { useEffect, useState } from 'react'
import { Building2, Smartphone, Lock, Mail, ShieldCheck, FlaskConical } from 'lucide-react'
import { Alert, Button, Input, Modal, PasswordInput, Select } from './ui'
import { savePayoutAccount, requestPayout, confirmPayout } from '../services/wallet.service'
import { PAYOUT_BANKS, PAYOUT_METHODS } from '../constants'
import { formatCOP, getErrorMessage, getFieldErrors } from '../utils/format'

const EMPTY_ACCOUNT = { method: 'SAVINGS', bankCode: '', accountNumber: '', password: '' }
const isBank = (method) => PAYOUT_METHODS.find(m => m.value === method)?.bank

// Validación básica en el cliente; el servidor valida todo (validations/wallet.validation.js)
const validateAccount = (form) => {
  const errors = {}
  const digits = form.accountNumber.replace(/[\s-]/g, '')
  if (isBank(form.method)) {
    if (!form.bankCode) errors.bankCode = 'Elige el banco'
    if (!/^\d{6,20}$/.test(digits)) errors.accountNumber = 'El número de cuenta debe tener entre 6 y 20 dígitos'
  } else if (!/^3\d{9}$/.test(digits)) {
    errors.accountNumber = 'Escribe el celular de 10 dígitos asociado a la cuenta (empieza por 3)'
  }
  if (!form.password) errors.password = 'Escribe tu contraseña'
  return errors
}

// Registrar o cambiar la cuenta donde el cuidador recibe sus retiros
export const PayoutAccountModal = ({ open, onClose, onSaved, current, holderName }) => {
  const [form, setForm] = useState(EMPTY_ACCOUNT)
  const [errors, setErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) {
      setForm(current ? { ...EMPTY_ACCOUNT, method: current.method, bankCode: current.bankCode || '' } : EMPTY_ACCOUNT)
      setErrors({})
      setSubmitError('')
    }
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const set = (key) => (e) => {
    const value = e.target.value
    setForm(f => ({ ...f, [key]: value }))
    if (errors[key]) setErrors(({ [key]: _, ...rest }) => rest)
    setSubmitError('')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const found = validateAccount(form)
    setErrors(found)
    if (Object.keys(found).length) return
    setSaving(true)
    try {
      const { bankCode, ...rest } = form
      onSaved(await savePayoutAccount({ ...rest, ...(isBank(form.method) && { bankCode }) }))
    } catch (err) {
      setErrors(getFieldErrors(err))
      setSubmitError(getErrorMessage(err, 'No se pudo guardar la cuenta'))
      setForm(f => ({ ...f, password: '' }))
    } finally {
      setSaving(false)
    }
  }

  const bank = isBank(form.method)

  return (
    <Modal
      open={open}
      onClose={onClose}
      closeDisabled={saving}
      title={current ? 'Cambiar cuenta para retiros' : 'Cuenta para recibir tu dinero'}
      description={`Debe estar a tu nombre: ${holderName}.`}
      footer={
        <>
          <Button variant="secondary" fullWidth onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button type="submit" form="payout-account-form" fullWidth loading={saving} leftIcon={ShieldCheck}>Guardar cuenta</Button>
        </>
      }
    >
      <form id="payout-account-form" onSubmit={handleSubmit} noValidate className="space-y-4">
        {current && (
          <Alert tone="warning">Por seguridad, la cuenta nueva podrá recibir retiros 24 horas después del cambio, y te avisaremos por correo.</Alert>
        )}
        {submitError && <Alert>{submitError}</Alert>}

        <div>
          <p className="mb-1.5 text-xs font-semibold text-soft">Tipo de cuenta<span className="ml-0.5 text-brand-400">*</span></p>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Tipo de cuenta">
            {PAYOUT_METHODS.map(m => {
              const Icon = m.bank ? Building2 : Smartphone
              const active = form.method === m.value
              return (
                <button
                  key={m.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => set('method')({ target: { value: m.value } })}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-sm transition ${active ? 'border-brand-500 bg-brand-500/10 text-fg' : 'border-line text-soft hover:border-line-strong'}`}
                >
                  <Icon className={`h-4 w-4 flex-shrink-0 ${active ? 'text-brand-400' : 'text-muted'}`} />{m.label}
                </button>
              )
            })}
          </div>
        </div>

        {bank && (
          <Select label="Banco" required value={form.bankCode} onChange={set('bankCode')} error={errors.bankCode}>
            <option value="">Elige tu banco</option>
            {Object.entries(PAYOUT_BANKS).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </Select>
        )}
        <Input
          label={bank ? 'Número de cuenta' : `Celular registrado en ${form.method === 'NEQUI' ? 'Nequi' : 'Daviplata'}`}
          required
          inputMode="numeric"
          autoComplete="off"
          placeholder={bank ? 'Solo números' : '3001234567'}
          maxLength={bank ? 24 : 12}
          value={form.accountNumber}
          onChange={set('accountNumber')}
          error={errors.accountNumber}
          hint={bank ? 'Lo guardamos de forma privada; solo mostramos los últimos 4 dígitos.' : undefined}
        />
        <PasswordInput
          label="Tu contraseña de PetStay"
          required
          autoComplete="current-password"
          value={form.password}
          onChange={set('password')}
          error={errors.password}
          hint="Para confirmar que eres tú."
        />
      </form>
    </Modal>
  )
}

// Retirar: paso 1 monto + contraseña, paso 2 código de 6 dígitos que llega por correo
export const WithdrawModal = ({ open, onClose, onDone, available, minPayout, destination }) => {
  const [step, setStep] = useState('amount')
  const [amount, setAmount] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [pending, setPending] = useState(null)
  const [errors, setErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (open) {
      setStep('amount')
      setAmount(String(available))
      setPassword('')
      setCode('')
      setPending(null)
      setErrors({})
      setSubmitError('')
    }
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const value = Number(amount.replace(/\D/g, '')) || 0

  const handleRequest = async (e) => {
    e.preventDefault()
    const found = {}
    if (value < minPayout) found.amount = `El retiro mínimo es ${formatCOP(minPayout)}`
    else if (value > available) found.amount = `Tu saldo disponible es ${formatCOP(available)}`
    if (!password) found.password = 'Escribe tu contraseña'
    setErrors(found)
    if (Object.keys(found).length) return
    setBusy(true)
    setSubmitError('')
    try {
      setPending(await requestPayout({ amount: value, password }))
      setStep('code')
      setErrors({})
    } catch (err) {
      setErrors(getFieldErrors(err))
      setSubmitError(getErrorMessage(err, 'No se pudo pedir el retiro'))
    } finally {
      setPassword('')
      setBusy(false)
    }
  }

  const handleConfirm = async (e) => {
    e.preventDefault()
    if (!/^\d{6}$/.test(code)) { setErrors({ code: 'El código tiene 6 dígitos' }); return }
    setBusy(true)
    setSubmitError('')
    try {
      await confirmPayout(pending.id, code)
      onDone(pending)
    } catch (err) {
      const fields = getFieldErrors(err)
      setErrors(fields)
      // Vencido, anulado o sin saldo: hay que volver a empezar
      if (!fields.code) { setStep('amount'); setSubmitError(getErrorMessage(err, 'No se pudo confirmar el retiro')) }
      setCode('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      closeDisabled={busy}
      title="Retirar mi dinero"
      description={step === 'amount' ? `A ${destination}. Disponible: ${formatCOP(available)}.` : `Te enviamos un código a tu correo para confirmar el retiro de ${formatCOP(pending?.amount)}.`}
      footer={
        <>
          <Button variant="secondary" fullWidth onClick={onClose} disabled={busy}>Cancelar</Button>
          {step === 'amount'
            ? <Button type="submit" form="withdraw-form" fullWidth loading={busy} leftIcon={Mail}>Enviarme el código</Button>
            : <Button type="submit" form="withdraw-code-form" fullWidth loading={busy} leftIcon={Lock}>Confirmar retiro</Button>}
        </>
      }
    >
      {step === 'amount' ? (
        <form id="withdraw-form" onSubmit={handleRequest} noValidate className="space-y-4">
          {submitError && <Alert>{submitError}</Alert>}
          <Input
            label="Monto"
            required
            inputMode="numeric"
            prefix="$"
            value={value ? value.toLocaleString('es-CO') : ''}
            onChange={(e) => { setAmount(e.target.value); setErrors(({ amount: _, ...r }) => r); setSubmitError('') }}
            error={errors.amount}
            hint={`Mínimo ${formatCOP(minPayout)} · máximo ${formatCOP(available)}`}
          />
          <PasswordInput
            label="Tu contraseña de PetStay"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => { setPassword(e.target.value); setErrors(({ password: _, ...r }) => r); setSubmitError('') }}
            error={errors.password}
          />
          <p className="flex items-start gap-2 rounded-xl border border-sky-500/20 bg-sky-500/5 p-3 text-xs text-sky-200">
            <FlaskConical className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
            Modo de prueba: no se mueve dinero real. Una cuenta terminada en 0000 simula una transferencia rechazada.
          </p>
        </form>
      ) : (
        <form id="withdraw-code-form" onSubmit={handleConfirm} noValidate className="space-y-4">
          <Input
            label="Código de confirmación"
            required
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="000000"
            maxLength={6}
            className="[&_input]:text-center [&_input]:font-mono [&_input]:text-lg [&_input]:tracking-[0.4em]"
            value={code}
            onChange={(e) => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setErrors({}) }}
            error={errors.code}
            hint={`Vence en 10 minutos. Va a ${pending?.destination}.`}
          />
          <p className="text-xs text-muted">Nunca compartas este código. PetStay no te lo pedirá por chat ni por teléfono.</p>
        </form>
      )}
    </Modal>
  )
}
