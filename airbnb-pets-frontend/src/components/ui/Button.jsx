import { forwardRef } from 'react'
import { Link } from 'react-router-dom'
import Spinner from './Spinner'

const VARIANTS = {
  primary: 'bg-brand-600 text-white hover:bg-brand-500 active:bg-brand-700 shadow-glow',
  secondary: 'bg-card text-fg border border-line hover:bg-elevated hover:border-line-strong',
  ghost: 'text-soft hover:text-fg hover:bg-white/5',
  danger: 'bg-red-600 text-white hover:bg-red-500 active:bg-red-700',
  'danger-ghost': 'text-red-400 hover:bg-red-500/10 border border-transparent hover:border-red-500/30',
  success: 'bg-emerald-600 text-white hover:bg-emerald-500 active:bg-emerald-700',
  outline: 'border border-brand-500/40 text-brand-300 hover:bg-brand-500/10 hover:border-brand-500/70',
}

const SIZES = {
  sm: 'h-8 px-3 text-xs gap-1.5 rounded-lg',
  md: 'h-10 px-4 text-sm gap-2 rounded-xl',
  lg: 'h-12 px-6 text-sm gap-2 rounded-xl',
  icon: 'h-9 w-9 rounded-lg',
}

const Button = forwardRef(({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  fullWidth = false,
  leftIcon: LeftIcon,
  rightIcon: RightIcon,
  to,
  className = '',
  children,
  type = 'button',
  ...props
}, ref) => {
  const classes = [
    'inline-flex items-center justify-center font-semibold whitespace-nowrap select-none',
    'transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none',
    VARIANTS[variant],
    SIZES[size],
    fullWidth ? 'w-full' : '',
    className,
  ].join(' ')

  const iconSize = size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'
  const content = (
    <>
      {loading ? <Spinner className={iconSize} /> : LeftIcon && <LeftIcon className={iconSize} />}
      {children}
      {!loading && RightIcon && <RightIcon className={iconSize} />}
    </>
  )

  if (to) {
    return <Link ref={ref} to={to} className={classes} {...props}>{content}</Link>
  }

  return (
    <button ref={ref} type={type} disabled={disabled || loading} aria-busy={loading} className={classes} {...props}>
      {content}
    </button>
  )
})

Button.displayName = 'Button'

export default Button
