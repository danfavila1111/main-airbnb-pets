import { useEffect, useState } from 'react'
import { CalendarOff, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { Alert, Button, Card, CardHeader, ConfirmDialog, Input, Skeleton } from './ui'
import AvailabilityCalendar, { daysOfBlocks } from './AvailabilityCalendar'
import { useToast } from '../context/ToastContext'
import { addUnavailability, getUnavailability, removeUnavailability } from '../services/caregivers.service'
import { addDays, formatDate, getErrorMessage, getFieldErrors, todayISO } from '../utils/format'

const lastDay = (block) => addDays(block.endDate.slice(0, 10), -1)
const rangeText = (block) => {
  const from = block.startDate.slice(0, 10)
  const to = lastDay(block)
  return from === to
    ? formatDate(from, { weekday: 'short', day: 'numeric', month: 'short' })
    : `${formatDate(from, { day: 'numeric', month: 'short' })} al ${formatDate(to, { day: 'numeric', month: 'short', year: 'numeric' })}`
}

// El cuidador bloquea los días en que no puede recibir mascotas (no se pueden reservar)
const AvailabilityEditor = () => {
  const toast = useToast()
  const [blocks, setBlocks] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [form, setForm] = useState({ from: '', to: '', note: '' })
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [toDelete, setToDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const load = () => {
    setLoadError('')
    getUnavailability().then(setBlocks).catch(err => setLoadError(getErrorMessage(err, 'No pudimos cargar tu calendario')))
  }
  useEffect(load, [])

  const set = (field) => (e) => {
    const value = e.target.value
    setErrors({})
    setForm(f => ({ ...f, [field]: value, ...(field === 'from' && (!f.to || f.to < value) && { to: value }) }))
  }

  const handleAdd = async (e) => {
    e.preventDefault()
    const next = {}
    if (!form.from) next.from = 'Elige el primer día'
    if (!form.to) next.to = 'Elige el último día'
    else if (form.from && form.to < form.from) next.to = 'Debe ser igual o posterior al primero'
    setErrors(next)
    if (Object.keys(next).length) return
    setSaving(true)
    try {
      const created = await addUnavailability({ from: form.from, to: form.to, note: form.note.trim() || undefined })
      setBlocks(list => [...list, created].sort((a, b) => a.startDate.localeCompare(b.startDate)))
      setForm({ from: '', to: '', note: '' })
      toast.success('Días bloqueados: no se podrán reservar')
    } catch (err) {
      setErrors({ ...getFieldErrors(err), form: getErrorMessage(err, 'No se pudieron bloquear esos días') })
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    setDeleting(true)
    try {
      await removeUnavailability(toDelete.id)
      setBlocks(list => list.filter(b => b.id !== toDelete.id))
      toast.success('Esos días vuelven a estar disponibles')
      setToDelete(null)
    } catch (err) {
      toast.error(getErrorMessage(err, 'No se pudo quitar el bloqueo'))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <Card>
      <CardHeader title="Disponibilidad" description="Bloquea los días en que no puedes recibir mascotas (viajes, compromisos…). Los dueños los verán tachados y no podrán reservarlos." />

      {loadError ? (
        <Alert title="Algo salió mal">
          <p>{loadError}</p>
          <Button variant="secondary" size="sm" className="mt-3" leftIcon={RefreshCw} onClick={load}>Reintentar</Button>
        </Alert>
      ) : !blocks ? (
        <Skeleton className="h-40" />
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          <div>
            <AvailabilityCalendar unavailable={daysOfBlocks(blocks)} maxMonthsAhead={11} />
          </div>
          <div className="space-y-4">
            <form onSubmit={handleAdd} noValidate className="space-y-3">
              {errors.form && <Alert>{errors.form}</Alert>}
              <div className="grid grid-cols-2 gap-3">
                <Input label="Desde" type="date" min={todayISO()} value={form.from} onChange={set('from')} error={errors.from} />
                <Input label="Hasta (incluido)" type="date" min={form.from || todayISO()} value={form.to} onChange={set('to')} error={errors.to} />
              </div>
              <Input label="Nota (solo para ti)" value={form.note} onChange={set('note')} maxLength={100} placeholder="Ej. Viaje a Medellín" />
              <Button type="submit" variant="secondary" size="sm" leftIcon={Plus} loading={saving}>Bloquear días</Button>
            </form>

            {blocks.length === 0 ? (
              <p className="flex items-center gap-2 text-sm text-muted"><CalendarOff className="h-4 w-4" /> No tienes días bloqueados.</p>
            ) : (
              <ul className="divide-y divide-line rounded-xl border border-line">
                {blocks.map(b => (
                  <li key={b.id} className="flex items-center gap-3 px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-fg">{rangeText(b)}</p>
                      {b.note && <p className="truncate text-xs text-muted">{b.note}</p>}
                    </div>
                    <Button variant="ghost" size="sm" leftIcon={Trash2} onClick={() => setToDelete(b)} aria-label="Quitar bloqueo">Quitar</Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={handleDelete}
        loading={deleting}
        tone="primary"
        title="¿Quitar este bloqueo?"
        description={toDelete && `Los días ${rangeText(toDelete)} volverán a estar disponibles para reservas.`}
        confirmLabel="Quitar bloqueo"
      />
    </Card>
  )
}

export default AvailabilityEditor
