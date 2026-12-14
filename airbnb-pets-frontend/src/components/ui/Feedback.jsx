import { useState } from 'react'
import { AlertCircle, CheckCircle2, Info, AlertTriangle, Star } from 'lucide-react'
import { initials } from '../../utils/format'
import { SPECIES_MAP } from '../../constants'

export const Card = ({ as: Tag = 'div', className = '', padded = true, children, ...props }) => (
  <Tag className={`rounded-2xl border border-line bg-card ${padded ? 'p-5 sm:p-6' : ''} ${className}`} {...props}>
    {children}
  </Tag>
)

export const CardHeader = ({ title, description, action, className = '' }) => (
  <div className={`flex items-start justify-between gap-4 mb-5 ${className}`}>
    <div>
      <h2 className="text-base font-semibold text-fg">{title}</h2>
      {description && <p className="mt-1 text-sm text-muted">{description}</p>}
    </div>
    {action}
  </div>
)

const BADGE_TONES = {
  neutral: 'bg-white/5 text-soft border-line',
  brand: 'bg-brand-500/10 text-brand-300 border-brand-500/25',
  success: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25',
  warning: 'bg-amber-500/10 text-amber-400 border-amber-500/25',
  danger: 'bg-red-500/10 text-red-400 border-red-500/25',
  info: 'bg-sky-500/10 text-sky-400 border-sky-500/25',
}

export const Badge = ({ tone = 'neutral', dot = false, className = '', children }) => (
  <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${BADGE_TONES[tone]} ${className}`}>
    {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
    {children}
  </span>
)

const ALERT_TONES = {
  error: { icon: AlertCircle, className: 'bg-red-500/10 border-red-500/25 text-red-300' },
  success: { icon: CheckCircle2, className: 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300' },
  warning: { icon: AlertTriangle, className: 'bg-amber-500/10 border-amber-500/25 text-amber-200' },
  info: { icon: Info, className: 'bg-brand-500/10 border-brand-500/25 text-brand-200' },
}

export const Alert = ({ tone = 'error', title, children, className = '' }) => {
  const { icon: Icon, className: toneClass } = ALERT_TONES[tone]
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm animate-fade-in ${toneClass} ${className}`}>
      <Icon className="h-5 w-5 flex-shrink-0" />
      <div className="flex-1">
        {title && <p className="font-semibold mb-0.5">{title}</p>}
        <div className="opacity-90">{children}</div>
      </div>
    </div>
  )
}

export const EmptyState = ({ icon, title, description, action, className = '' }) => (
  <div className={`flex flex-col items-center justify-center text-center rounded-2xl border border-dashed border-line px-6 py-14 ${className}`}>
    <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-500/10 text-3xl">{icon}</div>
    <h3 className="text-base font-semibold text-fg">{title}</h3>
    {description && <p className="mt-1.5 max-w-sm text-sm text-muted">{description}</p>}
    {action && <div className="mt-6">{action}</div>}
  </div>
)

export const Skeleton = ({ className = '' }) => (
  <div className={`animate-pulse rounded-2xl bg-card ${className}`} />
)

const AVATAR_SIZES = {
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-14 w-14 text-lg',
  xl: 'h-24 w-24 text-3xl',
}

// Si la imagen no carga (borrada, sin conexión…) se muestran las iniciales
export const Avatar = ({ name, src, size = 'md', className = '' }) => {
  const [failedSrc, setFailedSrc] = useState(null)
  return src && failedSrc !== src ? (
    <img src={src} alt={name || 'Avatar'} onError={() => setFailedSrc(src)} className={`${AVATAR_SIZES[size]} rounded-full object-cover flex-shrink-0 ${className}`} />
  ) : (
    <div className={`${AVATAR_SIZES[size]} flex flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-brand-700 font-bold text-white ${className}`}>
      {initials(name)}
    </div>
  )
}

const PET_SIZES = {
  sm: 'h-10 w-10 rounded-xl text-xl',
  md: 'h-14 w-14 rounded-2xl text-3xl',
  lg: 'h-20 w-20 rounded-2xl text-4xl',
}

// Foto de la mascota; sin foto (o si no carga), el emoji de su especie
export const PetAvatar = ({ pet, size = 'md', className = '' }) => {
  const [failedSrc, setFailedSrc] = useState(null)
  const src = pet?.photoUrl
  return src && failedSrc !== src ? (
    <img src={src} alt={pet.name} onError={() => setFailedSrc(src)} className={`${PET_SIZES[size]} flex-shrink-0 object-cover ${className}`} />
  ) : (
    <span className={`${PET_SIZES[size]} flex flex-shrink-0 items-center justify-center bg-surface ${className}`} aria-hidden="true">
      {SPECIES_MAP[pet?.species]?.emoji || '🐾'}
    </span>
  )
}

export const Stars = ({ value = 0, size = 'h-4 w-4', className = '' }) => (
  <div className={`flex items-center gap-0.5 ${className}`} aria-label={`${value.toFixed?.(1) ?? value} de 5 estrellas`}>
    {[1, 2, 3, 4, 5].map(i => (
      <Star key={i} className={`${size} ${i <= Math.round(value) ? 'fill-amber-400 text-amber-400' : 'text-line-strong'}`} />
    ))}
  </div>
)
