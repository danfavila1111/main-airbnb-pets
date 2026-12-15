import { useEffect, useState } from 'react'
import { Ban, Check, FileX, RotateCcw, Send, X } from 'lucide-react'
import { Alert, Badge, Button, Modal, Skeleton } from '../ui'
import { getCaregiverHistory } from '../../services/admin.service'
import { CAREGIVER_ACTIONS, REJECTION_ISSUE_LABEL } from '../../constants'
import { getErrorMessage } from '../../utils/format'

const ICONS = { SUBMITTED: Send, RESUBMITTED: Send, APPROVED: Check, REJECTED: X, SUSPENDED: Ban, REACTIVATED: RotateCcw, DOCUMENTS_PURGED: FileX }
const TONES = {
  success: 'bg-emerald-500/15 text-emerald-300',
  danger: 'bg-red-500/15 text-red-300',
  info: 'bg-sky-500/15 text-sky-300',
  neutral: 'bg-tint/10 text-soft',
}

const when = (date) => new Date(date).toLocaleString('es-CO', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })

// Quién hizo la acción: el propio cuidador, un admin, o el sistema (borrado automático / registros previos)
const actorLabel = (entry) => {
  if (entry.action === 'DOCUMENTS_PURGED') return 'Automático (plazo de retención)'
  if (!entry.actor) return 'Registro anterior al historial'
  return entry.actor.role === 'ADMIN' ? `Por ${entry.actor.fullName} (admin)` : `Por ${entry.actor.fullName}`
}

// Línea de tiempo de una solicitud de cuidador. target: { profileId, fullName } o null
const CaregiverHistoryModal = ({ target, onClose }) => {
  const [entries, setEntries] = useState(null)
  const [error, setError] = useState('')

  const load = () => {
    setEntries(null)
    setError('')
    getCaregiverHistory(target.profileId)
      .then(setEntries)
      .catch(err => setError(getErrorMessage(err, 'No pudimos cargar el historial')))
  }

  useEffect(() => { if (target) load() }, [target])

  return (
    <Modal
      open={!!target}
      onClose={onClose}
      title="Historial de la solicitud"
      description={target && `Todo lo que pasó con la solicitud de ${target.fullName}, del más reciente al más antiguo.`}
      size="md"
      footer={<Button variant="secondary" fullWidth onClick={onClose}>Cerrar</Button>}
    >
      {error ? (
        <Alert title="Algo salió mal">
          <p>{error}</p>
          <Button variant="secondary" size="sm" className="mt-3" onClick={load}>Reintentar</Button>
        </Alert>
      ) : !entries ? (
        <div className="space-y-3">{[0, 1, 2].map(i => <Skeleton key={i} className="h-14" />)}</div>
      ) : entries.length === 0 ? (
        <p className="text-sm text-muted">Todavía no hay movimientos: el cuidador no ha enviado su solicitud.</p>
      ) : (
        <ol className="relative space-y-5 before:absolute before:left-4 before:top-2 before:h-[calc(100%-1rem)] before:w-px before:bg-line">
          {entries.map(e => {
            const meta = CAREGIVER_ACTIONS[e.action]
            const Icon = ICONS[e.action]
            return (
              <li key={e.id} className="relative flex gap-3">
                <span className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-4 ring-card ${TONES[meta.tone]}`}>
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0 pt-1">
                  <p className="text-sm font-semibold text-fg">{meta.label}</p>
                  <p className="text-xs text-muted">{when(e.createdAt)} · {actorLabel(e)}</p>
                  {e.reason && <p className="mt-1.5 rounded-lg bg-surface px-3 py-2 text-sm text-soft">{e.reason}</p>}
                  {e.issues?.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {e.issues.map(k => <Badge key={k} tone="danger">{REJECTION_ISSUE_LABEL[k] || k}</Badge>)}
                    </div>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </Modal>
  )
}

export default CaregiverHistoryModal
