import { useState } from 'react'
import { MailWarning, Send } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { resendVerification } from '../services/verification.service'
import { getErrorMessage } from '../utils/format'
import { Button } from './ui'

// Aviso para cuentas con el correo sin confirmar (no pueden reservar ni publicar su perfil de cuidador)
const EmailVerificationBanner = () => {
  const { user } = useAuth()
  const toast = useToast()
  const [sending, setSending] = useState(false)

  if (!user || user.isVerified !== false || user.role === 'ADMIN') return null

  const resend = async () => {
    setSending(true)
    try {
      const { message } = await resendVerification()
      toast.success(message)
    } catch (err) {
      toast.error(getErrorMessage(err, 'No pudimos enviar el correo'))
    } finally {
      setSending(false)
    }
  }

  return (
    <div role="status" className="mb-6 flex flex-col gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 sm:flex-row sm:items-center">
      <MailWarning className="h-5 w-5 flex-shrink-0 text-amber-400" />
      <p className="flex-1 text-sm text-amber-100">
        <span className="font-semibold">Confirma tu correo.</span> Te enviamos un enlace a <span className="font-semibold">{user.email}</span>.
        {' '}Mientras tanto no podrás {user.role === 'CAREGIVER' ? 'publicar tu perfil de cuidador' : 'hacer reservas'} ni recibir avisos por correo.
      </p>
      <Button variant="secondary" size="sm" leftIcon={Send} loading={sending} onClick={resend} className="self-start sm:self-center">
        Reenviar correo
      </Button>
    </div>
  )
}

export default EmailVerificationBanner
