import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { MailCheck, MailX, ArrowRight } from 'lucide-react'
import AuthLayout from '../components/layout/AuthLayout'
import { Button, FullPageSpinner } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { verifyEmail } from '../services/verification.service'
import { getErrorMessage } from '../utils/format'
import { homeFor } from '../constants'

// Página del enlace "Confirmar mi correo". Funciona con o sin sesión abierta.
const VerifyEmail = () => {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') || ''
  const { user, updateUser, loading: authLoading } = useAuth()
  const [status, setStatus] = useState('checking') // checking | ok | error
  const [message, setMessage] = useState('')
  const [email, setEmail] = useState('')
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    if (!token) { setStatus('error'); setMessage('Este enlace está incompleto.'); return }
    verifyEmail(token)
      .then(data => { setEmail(data.email); setStatus('ok') })
      .catch(err => {
        setStatus('error')
        setMessage(err.response?.status === 400 ? getErrorMessage(err) : 'No pudimos confirmar el correo. Revisa tu conexión e inténtalo de nuevo.')
      })
  }, [token])

  // Si la cuenta confirmada es la de la sesión abierta, quitar el aviso sin recargar
  useEffect(() => {
    if (status === 'ok' && user && user.email?.toLowerCase() === email.toLowerCase() && !user.isVerified) {
      updateUser({ isVerified: true })
    }
  }, [status, user, email, updateUser])

  if (status === 'checking' || authLoading) return <FullPageSpinner />

  const ok = status === 'ok'
  return (
    <AuthLayout heading="Confirma" highlight="tu correo" subheading="Así nos aseguramos de que los avisos de tus reservas te lleguen a ti.">
      <div className="animate-fade-in">
        <span className={`mb-6 flex h-14 w-14 items-center justify-center rounded-2xl ${ok ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400'}`}>
          {ok ? <MailCheck className="h-7 w-7" /> : <MailX className="h-7 w-7" />}
        </span>
        <h1 className="text-3xl font-bold tracking-tight text-fg">{ok ? '¡Correo confirmado!' : 'No pudimos confirmarlo'}</h1>
        <p className="mt-3 text-sm text-soft">
          {ok
            ? <>Confirmaste <span className="font-semibold text-fg">{email}</span>. Ya puedes usar AirbnPets por completo.</>
            : message}
        </p>
        {!ok && <p className="mt-2 text-sm text-muted">Entra a tu cuenta y usa el botón “Reenviar correo” para recibir un enlace nuevo.</p>}
        <div className="mt-8">
          {user
            ? <Button to={homeFor(user.role)} rightIcon={ArrowRight}>Ir a mi cuenta</Button>
            : <Button to="/login" state={{ email }} rightIcon={ArrowRight}>Iniciar sesión</Button>}
        </div>
      </div>
    </AuthLayout>
  )
}

export default VerifyEmail
