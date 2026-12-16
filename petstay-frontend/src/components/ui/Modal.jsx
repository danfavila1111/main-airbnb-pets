import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X, AlertTriangle } from 'lucide-react'
import Button from './Button'

const SIZES = { sm: 'max-w-sm', md: 'max-w-md', lg: 'max-w-lg', xl: 'max-w-3xl' }

const Modal = ({ open, onClose, title, description, size = 'md', children, footer, closeDisabled = false }) => {
  const panelRef = useRef(null)
  // Refs para que el efecto solo corra al abrir (si no, robaría el foco al escribir)
  const closeRef = useRef(onClose)
  const disabledRef = useRef(closeDisabled)
  closeRef.current = onClose
  disabledRef.current = closeDisabled

  useEffect(() => {
    if (!open) return
    const onKey = (e) => { if (e.key === 'Escape' && !disabledRef.current) closeRef.current?.() }
    document.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    // Enfocar el primer campo del modal
    const t = setTimeout(() => {
      const panel = panelRef.current
      const target = panel?.querySelector('input:not([type="hidden"]), textarea, select')
        || panel?.querySelector('button:not([data-close])')
      target?.focus()
    }, 50)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      clearTimeout(t)
    }
  }, [open])

  if (!open) return null

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm animate-fade-in" onClick={() => !closeDisabled && onClose?.()} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        className={`relative w-full ${SIZES[size]} max-h-[92vh] flex flex-col rounded-t-2xl sm:rounded-2xl border border-line bg-card shadow-card animate-scale-in`}
      >
        <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-4">
          <div>
            <h2 id="modal-title" className="text-lg font-bold text-fg">{title}</h2>
            {description && <p className="mt-1 text-sm text-muted">{description}</p>}
          </div>
          <button
            data-close
            onClick={onClose}
            disabled={closeDisabled}
            className="-mr-2 -mt-1 flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:text-fg hover:bg-tint/5 transition disabled:opacity-40"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="px-6 pb-2 overflow-y-auto">{children}</div>
        {footer && <div className="flex flex-col-reverse sm:flex-row gap-3 px-6 py-5">{footer}</div>}
      </div>
    </div>,
    document.body
  )
}

export const ConfirmDialog = ({
  open, onClose, onConfirm, title, description, confirmLabel = 'Confirmar', cancelLabel = 'Volver',
  tone = 'danger', loading = false, children,
}) => (
  <Modal
    open={open}
    onClose={onClose}
    title={title}
    size="sm"
    closeDisabled={loading}
    footer={
      <>
        <Button variant="secondary" onClick={onClose} disabled={loading} fullWidth>{cancelLabel}</Button>
        <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={onConfirm} loading={loading} fullWidth>{confirmLabel}</Button>
      </>
    }
  >
    {tone === 'danger' && (
      <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-red-500/10">
        <AlertTriangle className="h-5 w-5 text-red-400" />
      </div>
    )}
    {description && <p className="text-sm text-soft">{description}</p>}
    {children}
  </Modal>
)

export default Modal
