import { createContext, useContext, useState, useCallback, useMemo, useRef } from 'react'
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react'

const ToastContext = createContext(null)

const TONES = {
  success: { icon: CheckCircle2, className: 'text-emerald-400', bar: 'bg-emerald-500' },
  error: { icon: AlertCircle, className: 'text-red-400', bar: 'bg-red-500' },
  info: { icon: Info, className: 'text-brand-400', bar: 'bg-brand-500' },
}

export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([])
  const idRef = useRef(0)

  const dismiss = useCallback((id) => {
    setToasts(ts => ts.filter(t => t.id !== id))
  }, [])

  const show = useCallback((tone, message, duration = 4000) => {
    const id = ++idRef.current
    setToasts(ts => [...ts.slice(-3), { id, tone, message }])
    setTimeout(() => dismiss(id), duration)
  }, [dismiss])

  const toast = useMemo(() => ({
    success: (msg) => show('success', msg),
    error: (msg) => show('error', msg, 6000),
    info: (msg) => show('info', msg),
  }), [show])

  return (
    <ToastContext.Provider value={toast}>
      {children}
      {/* Arriba: abajo a la derecha está el botón y el panel del asistente (ChatbotWidget) */}
      <div className="fixed top-4 right-4 left-4 sm:left-auto z-[100] flex flex-col gap-2 sm:w-96 pointer-events-none" aria-live="polite">
        {toasts.map(t => {
          const tone = TONES[t.tone]
          const Icon = tone.icon
          return (
            <div key={t.id} role="status"
              className="pointer-events-auto relative overflow-hidden flex items-start gap-3 rounded-xl border border-line bg-elevated px-4 py-3 shadow-card animate-slide-in">
              <span className={`absolute left-0 top-0 bottom-0 w-1 ${tone.bar}`} />
              <Icon className={`h-5 w-5 flex-shrink-0 mt-0.5 ${tone.className}`} />
              <p className="flex-1 text-sm text-fg">{t.message}</p>
              <button onClick={() => dismiss(t.id)} className="text-muted hover:text-fg transition" aria-label="Cerrar notificación">
                <X className="h-4 w-4" />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export const useToast = () => {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used within ToastProvider')
  return ctx
}
