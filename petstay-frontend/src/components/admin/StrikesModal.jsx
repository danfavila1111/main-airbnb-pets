import { useEffect, useState } from 'react'
import { Alert, Badge, Button, Modal, Spinner, Textarea } from '../ui'
import { useToast } from '../../context/ToastContext'
import { getUserStrikes, revokeStrike } from '../../services/admin.service'
import { REPORT_REASON_LABEL } from '../../constants'
import { formatDate, getErrorMessage, getFieldErrors } from '../../utils/format'

const STATE = {
  active: { label: 'Vigente', tone: 'danger' },
  expired: { label: 'Vencida', tone: 'neutral' },
  revoked: { label: 'Anulada', tone: 'neutral' },
}

/** Historial de faltas de conducta de un usuario; el admin puede anular las vigentes con un motivo. */
const StrikesModal = ({ user, onClose, onChanged }) => {
  const toast = useToast()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [revoking, setRevoking] = useState(null)
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState('')
  const [saving, setSaving] = useState(false)

  const load = () => {
    setError('')
    getUserStrikes(user.id).then(setData).catch(err => setError(getErrorMessage(err, 'No pudimos cargar las faltas')))
  }
  useEffect(() => {
    if (!user) return
    setData(null); setRevoking(null)
    load()
  }, [user])

  const submit = async () => {
    if (reason.trim().length < 10) { setReasonError('Explica por qué anulas la falta en al menos 10 caracteres'); return }
    setSaving(true)
    try {
      await revokeStrike(revoking.id, reason.trim())
      toast.success('Falta anulada')
      setRevoking(null)
      load()
      onChanged?.()
    } catch (err) {
      setReasonError(getFieldErrors(err).reason || getErrorMessage(err, 'No se pudo anular la falta'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open={!!user} onClose={onClose} closeDisabled={saving} title={`Faltas de conducta de ${user?.fullName || ''}`}
      description={data && `${data.count} de ${data.limit} vigentes. Con ${data.limit} la cuenta se bloquea automáticamente; cada falta vence a los 12 meses.`}>
      {error ? <Alert>{error}</Alert> : !data ? (
        <div className="flex justify-center py-8"><Spinner className="h-6 w-6" /></div>
      ) : data.strikes.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">No tiene faltas de conducta.</p>
      ) : (
        <ul className="space-y-3">
          {data.strikes.map(s => (
            <li key={s.id} className="rounded-xl border border-line px-4 py-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={STATE[s.state].tone}>{STATE[s.state].label}</Badge>
                {s.report && <span className="text-xs text-muted">{REPORT_REASON_LABEL[s.report.reason]} · {s.report.booking?.pet?.name}</span>}
              </div>
              <p className="mt-2 text-soft">{s.note}</p>
              <p className="mt-1 text-xs text-muted">
                Confirmada el {formatDate(s.createdAt)}{s.createdBy ? ` por ${s.createdBy.fullName}` : ''} · {s.state === 'expired' ? 'venció' : 'vence'} el {formatDate(s.expiresAt)}
              </p>
              {s.state === 'revoked' && <p className="mt-1 text-xs text-muted">Anulada el {formatDate(s.revokedAt)}{s.revokedBy ? ` por ${s.revokedBy.fullName}` : ''}: {s.revokeReason}</p>}
              {s.state === 'active' && revoking?.id !== s.id && (
                <Button size="sm" variant="ghost" className="mt-2" onClick={() => { setRevoking(s); setReason(''); setReasonError('') }}>Anular falta</Button>
              )}
              {revoking?.id === s.id && (
                <div className="mt-3 space-y-2">
                  <Textarea label="Motivo de la anulación" required rows={2} maxLength={300} value={reason}
                    onChange={e => { setReason(e.target.value); setReasonError('') }} error={reasonError}
                    placeholder="Ej. Revisamos de nuevo el caso y la falta no se sostiene." />
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setRevoking(null)} disabled={saving}>Cancelar</Button>
                    <Button size="sm" variant="danger" loading={saving} onClick={submit}>Anular</Button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {data && data.count < data.limit && (user?.isActive === false || user?.suspended) && (
        <Alert tone="info" className="mt-4">La cuenta sigue bloqueada: reactívala con el botón de siempre si corresponde.</Alert>
      )}
    </Modal>
  )
}

export default StrikesModal
