import { forwardRef, useId, useState } from 'react'
import { Eye, EyeOff, AlertCircle, ChevronDown } from 'lucide-react'

const controlBase = [
  'w-full rounded-xl bg-surface text-sm text-fg placeholder:text-muted/70',
  'border transition-colors duration-150 outline-none',
  'focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15',
  'disabled:opacity-60 disabled:cursor-not-allowed',
].join(' ')

const stateClass = (error, success) =>
  error ? 'border-red-500/60 focus:border-red-500 focus:ring-red-500/15'
    : success ? 'border-emerald-500/50'
      : 'border-line hover:border-line-strong'

// Envoltorio con etiqueta, ayuda y mensaje de error accesibles
export const Field = ({ label, htmlFor, required, hint, error, counter, children, className = '' }) => (
  <div className={className}>
    {(label || counter) && (
      <div className="flex items-center justify-between mb-1.5">
        {label && (
          <label htmlFor={htmlFor} className="text-xs font-semibold text-soft">
            {label}{required && <span className="text-brand-400 ml-0.5">*</span>}
          </label>
        )}
        {counter && <span className="ml-auto">{counter}</span>}
      </div>
    )}
    {children}
    {error ? (
      <p id={`${htmlFor}-error`} role="alert" className="mt-1.5 flex items-center gap-1 text-xs text-red-400">
        <AlertCircle className="h-3.5 w-3.5 flex-shrink-0" />{error}
      </p>
    ) : hint ? (
      <p className="mt-1.5 text-xs text-muted">{hint}</p>
    ) : null}
  </div>
)

export const Input = forwardRef(({
  label, hint, error, success, required, icon: Icon, prefix, suffix, className = '', id, counter, ...props
}, ref) => {
  const autoId = useId()
  const inputId = id || autoId
  return (
    <Field label={label} htmlFor={inputId} required={required} hint={hint} error={error} counter={counter} className={className}>
      <div className="relative flex">
        {prefix && (
          <span className="inline-flex items-center gap-1.5 rounded-l-xl border border-r-0 border-line bg-card px-3 text-sm text-soft">
            {prefix}
          </span>
        )}
        <div className="relative flex-1">
          {Icon && <Icon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />}
          <input
            ref={ref}
            id={inputId}
            aria-invalid={!!error}
            aria-describedby={error ? `${inputId}-error` : undefined}
            className={`${controlBase} ${stateClass(error, success)} h-11 ${Icon ? 'pl-10' : 'pl-3.5'} ${suffix ? 'pr-11' : 'pr-3.5'} ${prefix ? 'rounded-l-none' : ''}`}
            {...props}
          />
          {suffix && <div className="absolute right-1.5 top-1/2 -translate-y-1/2">{suffix}</div>}
        </div>
      </div>
    </Field>
  )
})
Input.displayName = 'Input'

export const PasswordInput = forwardRef((props, ref) => {
  const [visible, setVisible] = useState(false)
  return (
    <Input
      ref={ref}
      type={visible ? 'text' : 'password'}
      suffix={
        <button
          type="button"
          onClick={() => setVisible(v => !v)}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:text-fg hover:bg-white/5 transition"
          aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          tabIndex={-1}
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      }
      {...props}
    />
  )
})
PasswordInput.displayName = 'PasswordInput'

export const Textarea = forwardRef(({ label, hint, error, required, className = '', id, maxLength, value = '', showCount = true, ...props }, ref) => {
  const autoId = useId()
  const inputId = id || autoId
  const counter = maxLength && showCount ? (
    <span className={`text-xs tabular-nums ${value.length >= maxLength ? 'text-amber-400' : 'text-muted'}`}>
      {value.length}/{maxLength}
    </span>
  ) : null
  return (
    <Field label={label} htmlFor={inputId} required={required} hint={hint} error={error} counter={counter} className={className}>
      <textarea
        ref={ref}
        id={inputId}
        value={value}
        maxLength={maxLength}
        aria-invalid={!!error}
        className={`${controlBase} ${stateClass(error)} px-3.5 py-3 resize-none leading-relaxed`}
        {...props}
      />
    </Field>
  )
})
Textarea.displayName = 'Textarea'

export const Select = forwardRef(({ label, hint, error, required, className = '', id, icon: Icon, children, ...props }, ref) => {
  const autoId = useId()
  const inputId = id || autoId
  return (
    <Field label={label} htmlFor={inputId} required={required} hint={hint} error={error} className={className}>
      <div className="relative">
        {Icon && <Icon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />}
        <select
          ref={ref}
          id={inputId}
          aria-invalid={!!error}
          className={`${controlBase} ${stateClass(error)} h-11 appearance-none cursor-pointer ${Icon ? 'pl-10' : 'pl-3.5'} pr-10`}
          {...props}
        >
          {children}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
      </div>
    </Field>
  )
})
Select.displayName = 'Select'
