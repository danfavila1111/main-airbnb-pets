import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { addDays, todayISO } from '../utils/format'

const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']
// "Diciembre de 2026" (solo la primera letra en mayúscula)
const monthLabel = (year, month) => {
  const text = new Date(Date.UTC(year, month, 1)).toLocaleDateString('es-CO', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  return text.charAt(0).toUpperCase() + text.slice(1)
}
const iso = (year, month, day) => new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10)

// Calendario mensual con los días no disponibles tachados.
// unavailable: lista de 'YYYY-MM-DD'. start/end: rango elegido (end exclusivo: el día de salida).
// onPick(iso) (opcional): al tocar un día libre. maxMonthsAhead: hasta dónde se puede avanzar.
const AvailabilityCalendar = ({ unavailable = [], start, end, onPick, maxMonthsAhead = 5 }) => {
  const today = todayISO()
  const first = new Date(`${today}T00:00:00Z`)
  const [offset, setOffset] = useState(0)
  const blocked = useMemo(() => new Set(unavailable), [unavailable])

  const year = first.getUTCFullYear() + Math.floor((first.getUTCMonth() + offset) / 12)
  const month = (first.getUTCMonth() + offset) % 12
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  const lead = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7 // lunes primero

  const inRange = (d) => start && end && d >= start && d < end
  const cells = [...Array(lead).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => iso(year, month, i + 1))]

  return (
    <div className="rounded-xl border border-line p-3">
      <div className="mb-2 flex items-center justify-between">
        <button type="button" onClick={() => setOffset(o => o - 1)} disabled={offset === 0} aria-label="Mes anterior"
          className="rounded-lg p-1.5 text-soft hover:bg-tint/5 disabled:opacity-30">
          <ChevronLeft className="h-4 w-4" />
        </button>
        <p className="text-sm font-semibold text-fg">{monthLabel(year, month)}</p>
        <button type="button" onClick={() => setOffset(o => o + 1)} disabled={offset >= maxMonthsAhead} aria-label="Mes siguiente"
          className="rounded-lg p-1.5 text-soft hover:bg-tint/5 disabled:opacity-30">
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((w, i) => <span key={i} className="py-1 text-[11px] font-semibold text-muted">{w}</span>)}
        {cells.map((d, i) => {
          if (!d) return <span key={`x${i}`} />
          const past = d < today
          const taken = blocked.has(d)
          const selected = inRange(d) || d === start
          const clickable = onPick && !past && !taken
          return (
            <button
              key={d}
              type="button"
              disabled={!clickable}
              onClick={() => onPick(d)}
              title={taken ? 'No disponible' : undefined}
              aria-label={`${Number(d.slice(8))}${taken ? ', no disponible' : ''}`}
              className={[
                'h-8 rounded-lg text-xs transition',
                // Un solo color por estado (si se combinan, Tailwind no garantiza cuál gana)
                past ? 'text-muted/40'
                  : taken ? 'bg-red-500/10 text-red-300 line-through'
                    : selected ? 'bg-brand-600 font-semibold text-white'
                      : 'text-soft',
                clickable && !selected ? 'hover:bg-tint/10' : '',
                d === today && !selected ? 'ring-1 ring-brand-400' : '',
                !onPick ? 'cursor-default' : '',
              ].join(' ')}
            >
              {Number(d.slice(8))}
            </button>
          )
        })}
      </div>
      <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-muted">
        <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded bg-red-500/30" /> No disponible</span>
        {onPick && <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded bg-brand-600" /> Tus fechas</span>}
      </div>
    </div>
  )
}

// ¿El rango [start, end) incluye alguna noche no disponible?
export const rangeHasUnavailable = (start, end, unavailable = []) => {
  if (!start || !end || end <= start) return false
  const set = new Set(unavailable)
  for (let d = start; d < end; d = addDays(d, 1)) if (set.has(d)) return true
  return false
}

// Días de una lista de bloqueos { startDate, endDate (exclusivo) }
export const daysOfBlocks = (blocks) => {
  const days = []
  for (const b of blocks) {
    for (let d = b.startDate.slice(0, 10); d < b.endDate.slice(0, 10); d = addDays(d, 1)) days.push(d)
  }
  return days
}

export default AvailabilityCalendar
