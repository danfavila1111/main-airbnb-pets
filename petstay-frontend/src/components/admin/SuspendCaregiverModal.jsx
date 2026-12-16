import { useEffect, useState } from 'react'
import { Alert, Button, Modal, Spinner, Textarea } from '../ui'
import { useToast } from '../../context/ToastContext'
import { getSuspensionImpact, suspendCaregiver } from '../../services/admin.service'
import { firstName, getErrorMessage, getFieldErrors } from '../../utils/format'

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`

// Texto con lo que pasará con las reservas al suspender
const impactText = ({ pending, confirmed, paid, active }) => {
  const cancel = pending + confirmed
  const parts = [cancel
    ? `Se cancelarán ${plural(cancel, 'reserva', 'reservas')} (${plural(pending, 'pendiente', 'pendientes')}, ${plural(confirmed, 'confirmada', 'confirmadas')})${paid ? ` y se reembolsarán ${plural(paid, 'pago', 'pagos')}` : ''}. Avisaremos a los dueños.`
    : 'No tiene reservas pendientes ni confirmadas.']
  if (active) parts.push(`${plural(active, 'reserva en curso sigue', 'reservas en curso siguen')} hasta que entregue la mascota.`)
  return parts.join(' ')
}

// Suspender a un cuidador aprobado (desde "Revisión de cuidadores" o desde un reporte).
// target: { profileId, fullName } o null; initialReason: motivo sugerido;
// onSuspended(result): result = perfil actualizado + cancelledBookings
const SuspendCaregiverModal = ({ target, initialReason = '', onClose, onSuspended }) => {
  const toast = useToast()
  const [impact, setImpact] = useState(null)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!target) return
    setReason(initialReason)
    setError('')
    setImpact(null)
    getSuspensionImpact(target.profileId)
      .then(setImpact)
      .catch(err => setImpact({ error: getErrorMessage(err, 'No pudimos consultar sus reservas') }))
  }, [target])

  const handleSubmit = async (e) => {
    e.preventDefault()
    const text = reason.trim()
    if (text.length < 10) {
      setError('Explica el motivo en al menos 10 caracteres; el cuidador lo verá')
      return
    }
    setSaving(true)
    try {
      const result = await suspendCaregiver(target.profileId, text)
      const n = result.cancelledBookings
      toast.success(`${firstName(target.fullName)} fue suspendido${n ? ` y se cancelaron ${plural(n, 'reserva', 'reservas')}` : ''}`)
      onSuspended(result)
    } catch (err) {
      setError(getFieldErrors(err).reason || getErrorMessage(err, 'No se pudo suspender'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={!!target}
      onClose={onClose}
      closeDisabled={saving}
      title="Suspender cuidador"
      description={target && `${target.fullName} dejará de aparecer en las búsquedas y no podrá recibir reservas. Verá este motivo.`}
      size="sm"
      footer={
        <>
          <Button variant="secondary" fullWidth onClick={onClose} disabled={saving}>Volver</Button>
          <Button type="submit" form="suspend-form" variant="danger" fullWidth loading={saving} disabled={!impact || !!impact.error}>Suspender</Button>
        </>
      }
    >
      <form id="suspend-form" onSubmit={handleSubmit} noValidate className="space-y-4">
        {!impact ? (
          <div className="flex items-center gap-2 text-sm text-muted"><Spinner className="h-4 w-4" />Consultando sus reservas…</div>
        ) : impact.error ? (
          <Alert>{impact.error}</Alert>
        ) : (
          <Alert tone={impact.pending + impact.confirmed ? 'warning' : 'info'}>{impactText(impact)}</Alert>
        )}
        <Textarea
          label="Motivo de la suspensión"
          required
          value={reason}
          onChange={e => { setReason(e.target.value); setError('') }}
          placeholder="Ej. Recibimos varias quejas de dueños sobre el cuidado de sus mascotas."
          rows={4}
          maxLength={300}
          error={error}
        />
      </form>
    </Modal>
  )
}

export default SuspendCaregiverModal
