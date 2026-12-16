import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Mail, Lock, ArrowRight } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import AuthLayout from '../components/layout/AuthLayout'
import DevQuickLogin from '../components/DevQuickLogin'
import { Alert, Button, Input, PasswordInput } from '../components/ui'
import { validateEmail, hasErrors } from '../utils/validators'
import { firstName, getErrorMessage } from '../utils/format'
import { homeFor } from '../constants'

const Login = () => {
  const { login } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const [form, setForm] = useState({ email: location.state?.email || '', password: '' })
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (sessionStorage.getItem('session_expired')) {
      sessionStorage.removeItem('session_expired')
      setNotice('Tu sesión expiró. Inicia sesión de nuevo para continuar.')
    }
  }, [])

  const validate = (values) => ({
    email: validateEmail(values.email),
    password: values.password ? null : 'La contraseña es requerida',
  })

  const update = (field) => (e) => {
    const next = { ...form, [field]: e.target.value }
    setForm(next)
    setServerError('')
    if (errors[field]) setErrors(validate(next))
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    const nextErrors = validate(form)
    setErrors(nextErrors)
    if (hasErrors(nextErrors)) return
    doLogin(form.email, form.password)
  }

  const quickLogin = (email, password) => {
    setForm({ email, password })
    setErrors({})
    doLogin(email, password)
  }

  const doLogin = async (email, password) => {
    setLoading(true)
    setServerError('')
    try {
      const user = await login(email, password)
      toast.success(`¡Hola de nuevo, ${firstName(user.fullName)}!`)
      navigate(location.state?.from || homeFor(user.role), { replace: true })
    } catch (err) {
      setServerError(getErrorMessage(err, 'Correo o contraseña incorrectos'))
      setForm(f => ({ ...f, password: '' }))
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout
      heading="Bienvenido"
      highlight="de vuelta"
      subheading="Accede a tu cuenta para gestionar tus reservas y encontrar el cuidador perfecto para tu mascota."
    >
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight text-fg">Iniciar sesión</h1>
        <p className="mt-2 text-sm text-muted">Ingresa tus credenciales para acceder a tu panel</p>
      </div>

      {notice && <Alert tone="warning" className="mb-6">{notice}</Alert>}
      {serverError && <Alert tone="error" className="mb-6">{serverError}</Alert>}

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <Input
          label="Correo electrónico"
          type="email"
          icon={Mail}
          value={form.email}
          onChange={update('email')}
          onBlur={() => form.email && setErrors(er => ({ ...er, email: validateEmail(form.email) }))}
          error={errors.email}
          placeholder="tu@correo.com"
          autoComplete="email"
          autoFocus
        />
        <PasswordInput
          label="Contraseña"
          icon={Lock}
          value={form.password}
          onChange={update('password')}
          error={errors.password}
          placeholder="Tu contraseña"
          autoComplete="current-password"
        />
        <div className="-mt-2 text-right">
          <Link to="/forgot-password" state={{ email: form.email }} className="text-xs font-medium text-brand-300 hover:text-brand-200 hover:underline">
            ¿Olvidaste tu contraseña?
          </Link>
        </div>

        <Button type="submit" size="lg" fullWidth loading={loading} rightIcon={ArrowRight}>
          {loading ? 'Iniciando sesión...' : 'Iniciar sesión'}
        </Button>
      </form>

      <div className="my-8 flex items-center gap-4">
        <div className="h-px flex-1 bg-line" />
        <span className="text-xs text-muted">¿Aún no tienes cuenta?</span>
        <div className="h-px flex-1 bg-line" />
      </div>

      <Button to="/register" variant="secondary" size="lg" fullWidth>
        Crear cuenta gratis
      </Button>

      {import.meta.env.DEV && <DevQuickLogin onPick={quickLogin} disabled={loading} />}

      <p className="mt-8 text-center text-xs text-muted">
        <Link to="/" className="hover:text-soft transition">← Volver al inicio</Link>
      </p>
    </AuthLayout>
  )
}

export default Login
