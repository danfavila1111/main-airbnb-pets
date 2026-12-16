import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, BellOff, CalendarDays, CheckCheck, Flag, RefreshCw, ShieldCheck, UserPlus, Wallet, Scale, ShieldAlert } from 'lucide-react'
import { useNotifications } from '../context/NotificationsContext'
import { Button, Skeleton } from './ui'
import { timeAgo } from '../utils/format'

// Icono según el tipo ('booking.created', 'caregiver.approved', 'admin.report'…)
const iconFor = (type = '') => {
  if (type.startsWith('caregiver.')) return ShieldCheck
  if (type === 'admin.application') return UserPlus
  if (type === 'admin.claim' || type.startsWith('booking.claim')) return Scale
  if (type.startsWith('admin.') || type.startsWith('report.')) return Flag
  if (type.startsWith('wallet.')) return Wallet
  if (type.startsWith('conduct.')) return ShieldAlert
  if (type.startsWith('booking.')) return CalendarDays
  return Bell
}

// Campana con el panel de notificaciones. align: hacia dónde se abre el panel
const NotificationBell = ({ align = 'right' }) => {
  const { items, unreadCount, hasMore, status, loadingMore, reload, loadMore, markRead, markAllRead } = useNotifications()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return
    const onClick = (e) => { if (!ref.current?.contains(e.target)) setOpen(false) }
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const openItem = (n) => {
    markRead(n.id)
    setOpen(false)
    if (n.link) navigate(n.link)
  }

  const label = unreadCount ? `Notificaciones (${unreadCount} sin leer)` : 'Notificaciones'

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="relative flex h-9 w-9 items-center justify-center rounded-lg text-soft transition hover:bg-tint/5 hover:text-fg"
        aria-label={label}
        title={label}
        aria-expanded={open}
      >
        <Bell className="h-[18px] w-[18px]" />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 min-w-[18px] rounded-full border-2 border-surface bg-red-500 px-1 text-center text-[10px] font-bold leading-[14px] text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notificaciones"
          // En la barra móvil ocupa el ancho de la pantalla (la campana no está en el borde)
          className={`z-50 flex max-h-[28rem] flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-card animate-fade-in ${align === 'left'
            ? 'absolute left-0 top-full mt-2 w-[22rem]'
            : 'fixed inset-x-3 top-[3.75rem] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[22rem]'}`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
            <p className="font-semibold text-fg">Notificaciones</p>
            {unreadCount > 0 && (
              <button type="button" onClick={markAllRead} className="flex items-center gap-1 text-xs font-medium text-brand-400 hover:text-brand-300">
                <CheckCheck className="h-3.5 w-3.5" /> Marcar todas como leídas
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto">
            {status === 'loading' || status === 'idle' ? (
              <div className="space-y-2 p-4">{[0, 1, 2].map(i => <Skeleton key={i} className="h-14" />)}</div>
            ) : status === 'error' && !items.length ? (
              <div className="p-6 text-center text-sm text-muted">
                <p>No pudimos cargar tus notificaciones.</p>
                <Button variant="secondary" size="sm" className="mt-3" leftIcon={RefreshCw} onClick={reload}>Reintentar</Button>
              </div>
            ) : !items.length ? (
              <div className="flex flex-col items-center gap-2 p-8 text-center text-sm text-muted">
                <BellOff className="h-6 w-6" />
                <p>No tienes notificaciones.</p>
                <p className="text-xs">Aquí verás tus reservas, pagos y avisos de la plataforma.</p>
              </div>
            ) : (
              <ul className="divide-y divide-line">
                {items.map(n => {
                  const Icon = iconFor(n.type)
                  return (
                    <li key={n.id}>
                      <button
                        type="button"
                        onClick={() => openItem(n)}
                        className={`flex w-full gap-3 px-4 py-3 text-left transition hover:bg-tint/5 ${n.readAt ? '' : 'bg-brand-500/5'}`}
                      >
                        <span className={`mt-0.5 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full ${n.readAt ? 'bg-surface text-muted' : 'bg-brand-500/15 text-brand-400'}`}>
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={`block text-sm ${n.readAt ? 'text-soft' : 'font-semibold text-fg'}`}>{n.title}</span>
                          {n.body && <span className="mt-0.5 block text-xs text-muted line-clamp-2">{n.body}</span>}
                          <span className="mt-1 block text-[11px] text-muted">{timeAgo(n.createdAt)}</span>
                        </span>
                        {!n.readAt && <span className="mt-2 h-2 w-2 flex-shrink-0 rounded-full bg-brand-500" aria-label="Sin leer" />}
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
            {hasMore && (
              <div className="border-t border-line p-2 text-center">
                <Button variant="ghost" size="sm" loading={loadingMore} onClick={loadMore}>Ver anteriores</Button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default NotificationBell
