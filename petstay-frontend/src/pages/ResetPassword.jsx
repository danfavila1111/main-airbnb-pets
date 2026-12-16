import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Lock, KeyRound, ArrowLeft, LinkIcon } from 'lucide-react'
import AuthLayout from '../components/layout/AuthLayout'
import { Alert, Button, FullPageSpinner, PasswordInput, PasswordStrength } from '../components/ui'
import { useToast } from '../context/ToastContext'
import { useAuth } from '../context/AuthContext'
import { checkResetToken, resetPassword } from '../services/password.service'
import { validateConfirm, validatePassword } from '../utils/validators'
import { getErrorMessage, getFieldErrors } from '../utils/format'

const ResetPassword = () => {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') || ''
  const navigate = useNavigate()
  const toast = useToast()
  const { isAuthenticated, logout } = useAuth()

  const [status, setStatus] = useState('checking') // checking | valid | invalid
  const [invalidReason, setInvalidReason] = useState('')
  const [email, setEmail] = useState('')
  const [form, setForm] = useState({ password: '', confirm: '' })
  const [submitted, setSubmitted] = useState(false)
  const [serverError, setServerError] = useState('')
  const [saving, setSaving] = useState(false)

  // Verificar el enlace al abrir la página (para no hacer escribir a alguien con un enlace vencido)
  useEffect(() => {
    if (!token) { setStatus('invalid'); setInvalidReason('Este enlace está incompleto.'); return }
    checkResetToken(token)
      .then(data => { setEmail(data.email); setStatus('valid') })
      .catch(err => {
        setStatus('invalid')
        setInvalidReason(err.response?.status === 400 ? getErrorMessage(err) : 'No pudimos verificar el enlace. Revisa tu conexión e inténtalo de nuevo.')
      })
  }, [token])

  const errors = {
    password: validatePassword(form.password),
    confirm: validateConfirm(form.password, form.confirm),
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSubmitted(true)
    if (errors.password || errors.confirm) return
    setSaving(true)
    setServerError('')
    try {
      await resetPassword(token, form.password)
      toast.success('¡Contraseña actualizada! Inicia sesión con la nueva.')
      // El servidor cerró todas las sesiones: cerrar también la de este navegador, si había
      if (isAuthenticated) logout()
      navigate('/login', { replace: true, state: { email } })
    } catch (err) {
      const fields = getFieldErrors(err)
      setServerError(fields.password || getErrorMessage(err, 'No se pudo cambiar la contraseña'))
      // Si el enlace venció mientras escribía, mostrar la pantalla de enlace inválido
      if (/enlace/i.test(getErrorMessage(err, ''))) { setStatus('invalid'); setInvalidReason(getErrorMessage(err)) }
    } finally {
      setSaving(false)
    }
  }

  if (status === 'checking') return <FullPageSpinner />

  return (
    <AuthLayout heading="Crea una" highlight="contraseña nueva" subheading="Elige una contraseña segura que no uses en otros sitios.">
      {status === 'invalid' ? (
        <div className="animate-fade-in">
          <span className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-red-500/10 text-red-400">
            <LinkIcon className="h-7 w-7" />
          </span>
          <h1 className="text-3xl font-bold tracking-tight text-fg">Enlace no válido</h1>
          <p className="mt-3 text-sm text-soft">{invalidReason}</p>
          <p className="mt-2 text-sm text-muted">Los enlaces vencen a los 30 minutos y solo sirven una vez.</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button to="/forgot-password">Pedir un enlace nuevo</Button>
            <Button to="/login" variant="ghost" leftIcon={ArrowLeft}>Volver a iniciar sesión</Button>
          </div>
        </div>
      ) : (
        <>
          <div className="mb-8">
            <h1 className="text-3xl font-bold tracking-tight text-fg">Nueva contraseña</h1>
            <p className="mt-2 text-sm text-muted">Para la cuenta <span className="font-semibold text-soft">{email}</span></p>
          </div>
          {serverError && <Alert className="mb-6">{serverError}</Alert>}
          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            <div>
              <PasswordInput
                label="Contraseña nueva"
                required
                icon={Lock}
                value={form.password}
                onChange={e => { setForm(f => ({ ...f, password: e.target.value })); setServerError('') }}
                error={submitted ? errors.password : null}
                placeholder="Mínimo 8 caracteres"
                autoComplete="new-password"
                autoFocus
              />
              <PasswordStrength password={form.password} />
            </div>
            <PasswordInput
              label="Confirmar contraseña"
              required
              icon={Lock}
              value={form.confirm}
              onChange={e => setForm(f => ({ ...f, confirm: e.target.value }))}
              error={submitted || form.confirm ? errors.confirm : null}
              placeholder="Repite la contraseña"
              autoComplete="new-password"
            />
            <Button type="submit" size="lg" fullWidth loading={saving} leftIcon={KeyRound}>
              {saving ? 'Guardando...' : 'Cambiar contraseña'}
            </Button>
            <p className="text-center text-xs text-muted">Por seguridad cerraremos tu sesión en todos los dispositivos.</p>
          </form>
          <Link to="/login" className="mt-8 inline-flex items-center gap-1.5 text-sm text-muted hover:text-soft">
            <ArrowLeft className="h-4 w-4" /> Volver a iniciar sesión
          </Link>
        </>
      )}
    </AuthLayout>
  )
}

export default ResetPassword
