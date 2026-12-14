import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Mail, ArrowLeft, Send, Inbox } from 'lucide-react'
import AuthLayout from '../components/layout/AuthLayout'
import { Alert, Button, Input } from '../components/ui'
import { requestPasswordReset } from '../services/password.service'
import { validateEmail } from '../utils/validators'
import { getErrorMessage } from '../utils/format'

const ForgotPassword = () => {
  const location = useLocation()
  const [email, setEmail] = useState(location.state?.email || '')
  const [error, setError] = useState('')
  const [serverError, setServerError] = useState('')
  const [loading, setLoading] = useState(false)
  const [sentTo, setSentTo] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    const found = validateEmail(email)
    setError(found || '')
    if (found) return
    setLoading(true)
    setServerError('')
    try {
      await requestPasswordReset(email.trim().toLowerCase())
      setSentTo(email.trim().toLowerCase())
    } catch (err) {
      setServerError(getErrorMessage(err, 'No pudimos procesar la solicitud'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout
      heading="¿Olvidaste tu"
      highlight="contraseña?"
      subheading="Te enviamos un enlace a tu correo para que crees una nueva. Tus mascotas y reservas siguen intactas."
    >
      {sentTo ? (
        <div className="animate-fade-in">
          <span className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-400">
            <Inbox className="h-7 w-7" />
          </span>
          <h1 className="text-3xl font-bold tracking-tight text-fg">Revisa tu correo</h1>
          <p className="mt-3 text-sm leading-relaxed text-soft">
            Si existe una cuenta con <span className="font-semibold text-fg">{sentTo}</span>, te enviamos un enlace para
            crear una contraseña nueva. El enlace vence en 30 minutos.
          </p>
          <p className="mt-3 text-sm text-muted">¿No llega? Revisa la carpeta de spam o vuelve a intentarlo en un minuto.</p>
          {import.meta.env.DEV && (
            <Alert tone="info" className="mt-6">
              Modo desarrollo: los correos de las cuentas de prueba (@prueba.com) no salen del equipo.{' '}
              <Link to="/dev/correos" className="font-semibold text-brand-300 hover:underline">Abrir el buzón de prueba</Link>
            </Alert>
          )}
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button variant="secondary" onClick={() => setSentTo('')}>Usar otro correo</Button>
            <Button to="/login" leftIcon={ArrowLeft} variant="ghost">Volver a iniciar sesión</Button>
          </div>
        </div>
      ) : (
        <>
          <div className="mb-8">
            <h1 className="text-3xl font-bold tracking-tight text-fg">Recuperar contraseña</h1>
            <p className="mt-2 text-sm text-muted">Escribe el correo con el que te registraste.</p>
          </div>
          {serverError && <Alert className="mb-6">{serverError}</Alert>}
          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            <Input
              label="Correo electrónico"
              type="email"
              icon={Mail}
              value={email}
              onChange={e => { setEmail(e.target.value); setError(''); setServerError('') }}
              error={error}
              placeholder="tu@correo.com"
              autoComplete="email"
              autoFocus
            />
            <Button type="submit" size="lg" fullWidth loading={loading} leftIcon={Send}>
              {loading ? 'Enviando...' : 'Enviar enlace'}
            </Button>
          </form>
          <Link to="/login" className="mt-8 inline-flex items-center gap-1.5 text-sm text-muted hover:text-soft">
            <ArrowLeft className="h-4 w-4" /> Volver a iniciar sesión
          </Link>
        </>
      )}
    </AuthLayout>
  )
}

export default ForgotPassword
