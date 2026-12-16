import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { User, Mail, Lock, ArrowRight, ArrowLeft, Check, Home as HomeIcon, PawPrint, Pencil } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import AuthLayout from '../components/layout/AuthLayout'
import { Alert, Button, Input, PasswordInput, PasswordStrength } from '../components/ui'
import {
  validateEmail, validateFullName, validatePhone, validatePassword, validateConfirm, hasErrors,
} from '../utils/validators'
import { firstName, getErrorMessage, getFieldErrors } from '../utils/format'
import FlagCO from '../components/FlagCO'

const ROLES = [
  { value: 'OWNER', icon: HomeIcon, label: 'Dueño de mascota', desc: 'Busco quién cuide a mi mascota' },
  { value: 'CAREGIVER', icon: PawPrint, label: 'Cuidador', desc: 'Quiero cuidar mascotas' },
]

const STEP_FIELDS = {
  1: ['fullName', 'phone', 'email'],
  2: ['password', 'confirmPassword', 'terms'],
}

const validate = (f) => ({
  fullName: validateFullName(f.fullName),
  phone: validatePhone(f.phone),
  email: validateEmail(f.email),
  password: validatePassword(f.password),
  confirmPassword: validateConfirm(f.password, f.confirmPassword),
  terms: f.terms ? null : 'Debes aceptar los términos para continuar',
})

const pick = (obj, keys) => Object.fromEntries(keys.map(k => [k, obj[k]]))

const Register = () => {
  const { register } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [step, setStep] = useState(1)
  const [serverError, setServerError] = useState('')
  const [loading, setLoading] = useState(false)
  const [touched, setTouched] = useState({})
  const [form, setForm] = useState({
    fullName: '',
    phone: '',
    email: '',
    password: '',
    confirmPassword: '',
    role: searchParams.get('role') === 'CAREGIVER' ? 'CAREGIVER' : 'OWNER',
    terms: false,
  })
  const [serverFieldErrors, setServerFieldErrors] = useState({})

  const allErrors = validate(form)
  // Solo mostramos el error de un campo si el usuario ya lo tocó
  const errorFor = (field) => serverFieldErrors[field] || (touched[field] ? allErrors[field] : null)

  const set = (field, value) => {
    setForm(f => ({ ...f, [field]: value }))
    setServerError('')
    if (serverFieldErrors[field]) setServerFieldErrors(e => ({ ...e, [field]: null }))
  }
  const touch = (field) => () => setTouched(t => ({ ...t, [field]: true }))

  const touchStep = (n) => setTouched(t => ({ ...t, ...Object.fromEntries(STEP_FIELDS[n].map(k => [k, true])) }))

  const goToStep2 = (e) => {
    e.preventDefault()
    touchStep(1)
    if (hasErrors(pick(allErrors, STEP_FIELDS[1]))) return
    setStep(2)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    touchStep(2)
    if (hasErrors(pick(allErrors, STEP_FIELDS[2]))) return

    setLoading(true)
    setServerError('')
    try {
      const user = await register({
        fullName: form.fullName.trim().replace(/\s+/g, ' '),
        phone: `+57${form.phone}`,
        email: form.email.trim().toLowerCase(),
        password: form.password,
        role: form.role,
      })
      toast.success(`¡Bienvenido a PetStay, ${firstName(user.fullName)}! Te enviamos un correo para confirmar tu cuenta.`)
      navigate(user.role === 'CAREGIVER' ? '/caregiver-profile' : '/dashboard', { replace: true })
    } catch (err) {
      const message = getErrorMessage(err, 'No se pudo crear la cuenta')
      const fields = getFieldErrors(err)
      // Si el problema es del paso 1 (ej. correo ya registrado), regresamos allí
      if (/correo/i.test(message) && !fields.password) {
        setServerFieldErrors({ email: message })
        setStep(1)
      } else {
        setServerFieldErrors(fields)
        setServerError(message)
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout
      heading="Tu mascota merece"
      highlight="el mejor cuidado"
      subheading="Conectamos dueños de mascotas con cuidadores de confianza en Bogotá."
    >
      {/* Encabezado y progreso */}
      <div className="mb-8">
        <div className="mb-6 flex items-center gap-3">
          {[1, 2].map(n => (
            <div key={n} className="flex items-center gap-3 flex-1">
              <span className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full text-xs font-bold transition-colors ${
                n < step ? 'bg-emerald-500 text-white' : n === step ? 'bg-brand-600 text-white' : 'bg-card text-muted border border-line'
              }`}>
                {n < step ? <Check className="h-4 w-4" /> : n}
              </span>
              <span className={`text-xs font-medium ${n === step ? 'text-fg' : 'text-muted'}`}>
                {n === 1 ? 'Tus datos' : 'Seguridad'}
              </span>
              {n === 1 && <div className={`h-px flex-1 ${step > 1 ? 'bg-emerald-500/50' : 'bg-line'}`} />}
            </div>
          ))}
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-fg">
          {step === 1 ? 'Crea tu cuenta' : 'Elige tu contraseña'}
        </h1>
        <p className="mt-2 text-sm text-muted">
          {step === 1 ? 'Completa tus datos para comenzar. Es gratis.' : 'Crea una contraseña segura para proteger tu cuenta.'}
        </p>
      </div>

      {serverError && <Alert tone="error" className="mb-6">{serverError}</Alert>}

      {step === 1 && (
        <form onSubmit={goToStep2} noValidate className="space-y-5">
          {/* Tipo de cuenta */}
          <fieldset>
            <legend className="mb-2 text-xs font-semibold text-soft">¿Cómo usarás PetStay?</legend>
            <div className="grid grid-cols-2 gap-3">
              {ROLES.map(({ value, icon: Icon, label, desc }) => {
                const selected = form.role === value
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => set('role', value)}
                    aria-pressed={selected}
                    className={`relative rounded-2xl border p-4 text-left transition-all ${
                      selected ? 'border-brand-500 bg-brand-500/10 ring-4 ring-brand-500/10' : 'border-line bg-card hover:border-line-strong'
                    }`}
                  >
                    {selected && (
                      <span className="absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full bg-brand-600">
                        <Check className="h-3 w-3 text-white" />
                      </span>
                    )}
                    <Icon className={`h-6 w-6 mb-3 ${selected ? 'text-brand-400' : 'text-muted'}`} />
                    <p className="text-sm font-semibold text-fg">{label}</p>
                    <p className="mt-0.5 text-xs text-muted">{desc}</p>
                  </button>
                )
              })}
            </div>
          </fieldset>

          <Input
            label="Nombre completo"
            required
            icon={User}
            value={form.fullName}
            onChange={e => set('fullName', e.target.value)}
            onBlur={touch('fullName')}
            error={errorFor('fullName')}
            success={touched.fullName && !allErrors.fullName}
            placeholder="Ej. Laura Gómez"
            autoComplete="name"
            maxLength={80}
            autoFocus
          />

          <Input
            label="Teléfono celular"
            required
            type="tel"
            inputMode="numeric"
            prefix={<span className="flex items-center gap-1.5"><FlagCO />+57</span>}
            value={form.phone}
            onChange={e => set('phone', e.target.value.replace(/\D/g, '').slice(0, 10))}
            onBlur={touch('phone')}
            error={errorFor('phone')}
            success={touched.phone && !allErrors.phone}
            placeholder="300 123 4567"
            autoComplete="tel-national"
            counter={<span className={`text-xs tabular-nums ${form.phone.length === 10 ? 'text-emerald-400' : 'text-muted'}`}>{form.phone.length}/10</span>}
          />

          <Input
            label="Correo electrónico"
            required
            type="email"
            icon={Mail}
            value={form.email}
            onChange={e => set('email', e.target.value)}
            onBlur={touch('email')}
            error={errorFor('email')}
            success={touched.email && !allErrors.email && !serverFieldErrors.email}
            placeholder="tu@correo.com"
            autoComplete="email"
          />

          <Button type="submit" size="lg" fullWidth rightIcon={ArrowRight}>Continuar</Button>
        </form>
      )}

      {step === 2 && (
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          {/* Resumen del paso 1 */}
          <div className="flex items-center gap-3 rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4">
            <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-emerald-500/15">
              {form.role === 'OWNER' ? <HomeIcon className="h-5 w-5 text-emerald-400" /> : <PawPrint className="h-5 w-5 text-emerald-400" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-fg">{form.fullName.trim()}</p>
              <p className="truncate text-xs text-emerald-400/80">{form.email.trim()}</p>
            </div>
            <Button variant="ghost" size="sm" leftIcon={Pencil} onClick={() => setStep(1)}>Editar</Button>
          </div>

          <div>
            <PasswordInput
              label="Contraseña"
              required
              icon={Lock}
              value={form.password}
              onChange={e => set('password', e.target.value)}
              onBlur={touch('password')}
              error={errorFor('password')}
              placeholder="Crea una contraseña segura"
              autoComplete="new-password"
              maxLength={72}
              autoFocus
            />
            <PasswordStrength password={form.password} />
          </div>

          <PasswordInput
            label="Confirmar contraseña"
            required
            icon={Lock}
            value={form.confirmPassword}
            onChange={e => { set('confirmPassword', e.target.value); setTouched(t => ({ ...t, confirmPassword: true })) }}
            error={form.confirmPassword || touched.confirmPassword ? errorFor('confirmPassword') : null}
            success={!!form.confirmPassword && !allErrors.confirmPassword}
            hint={form.confirmPassword && !allErrors.confirmPassword ? '✓ Las contraseñas coinciden' : null}
            placeholder="Repite tu contraseña"
            autoComplete="new-password"
            maxLength={72}
          />

          <div>
            <label className="flex cursor-pointer items-start gap-3 text-sm text-soft">
              <input
                type="checkbox"
                checked={form.terms}
                onChange={e => { set('terms', e.target.checked); setTouched(t => ({ ...t, terms: true })) }}
                className="mt-0.5 h-4 w-4 flex-shrink-0 cursor-pointer rounded border-line bg-surface accent-brand-600"
              />
              <span>Acepto los términos y condiciones y la política de tratamiento de datos de PetStay.</span>
            </label>
            {errorFor('terms') && <p role="alert" className="mt-1.5 text-xs text-red-400">{errorFor('terms')}</p>}
          </div>

          <div className="flex gap-3 pt-1">
            <Button variant="secondary" size="lg" leftIcon={ArrowLeft} onClick={() => setStep(1)} disabled={loading}>
              Volver
            </Button>
            <Button type="submit" size="lg" fullWidth loading={loading}>
              {loading ? 'Creando cuenta...' : 'Crear cuenta'}
            </Button>
          </div>
        </form>
      )}

      <p className="mt-8 text-center text-sm text-muted">
        ¿Ya tienes cuenta?{' '}
        <Link to="/login" className="font-semibold text-brand-400 hover:text-brand-300 transition">Inicia sesión</Link>
      </p>
    </AuthLayout>
  )
}

export default Register
