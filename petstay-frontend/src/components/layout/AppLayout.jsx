import { useEffect, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { Home, CalendarDays, PawPrint, Sparkles, Search, Settings, LogOut, Menu, X, MessageCircle, LayoutDashboard, ShieldCheck, Users, Flag, Heart, Wallet, Scale } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useSocket } from '../../context/SocketContext'
import { ROLE_LABEL, homeFor } from '../../constants'
import { Avatar, Logo, ConfirmDialog } from '../ui'
import EmailVerificationBanner from '../EmailVerificationBanner'
import ThemeToggle from '../ThemeToggle'
import NotificationBell from '../NotificationBell'

const ADMIN_NAV = [
  { label: 'Resumen', icon: LayoutDashboard, to: '/admin' },
  { label: 'Revisión de cuidadores', icon: ShieldCheck, to: '/admin/caregivers' },
  { label: 'Reportes', icon: Flag, to: '/admin/reports' },
  { label: 'Reclamos', icon: Scale, to: '/admin/claims' },
  { label: 'Usuarios', icon: Users, to: '/admin/users' },
  { label: 'Buscar cuidadores', icon: Search, to: '/caregivers' },
]

const navFor = (role) => role === 'ADMIN' ? ADMIN_NAV : [
  { label: 'Inicio', icon: Home, to: '/dashboard' },
  { label: role === 'CAREGIVER' ? 'Solicitudes' : 'Mis reservas', icon: CalendarDays, to: '/my-bookings' },
  { label: 'Mensajes', icon: MessageCircle, to: '/messages', badgeKey: 'unread' },
  ...(role === 'OWNER'
    ? [{ label: 'Mis mascotas', icon: PawPrint, to: '/my-pets' }, { label: 'Favoritos', icon: Heart, to: '/favorites' }]
    : [{ label: 'Mi perfil de cuidador', icon: Sparkles, to: '/caregiver-profile' }, { label: 'Mis ganancias', icon: Wallet, to: '/earnings' }]),
  { label: 'Buscar cuidadores', icon: Search, to: '/caregivers' },
]

const NavItem = ({ to, icon: Icon, label, onClick, badge }) => (
  <NavLink
    to={to}
    end={!['/caregivers', '/messages'].includes(to)}
    onClick={onClick}
    className={({ isActive }) => [
      'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all',
      isActive ? 'bg-brand-600/15 text-fg' : 'text-soft hover:bg-tint/5 hover:text-fg',
    ].join(' ')}
  >
    {({ isActive }) => (
      <>
        <Icon className={`h-[18px] w-[18px] transition-colors ${isActive ? 'text-brand-400' : 'text-muted group-hover:text-soft'}`} />
        <span className="truncate">{label}</span>
        {badge > 0 ? (
          <span className="ml-auto min-w-[20px] rounded-full bg-brand-600 px-1.5 text-center text-[11px] font-bold leading-5 text-white">
            {badge > 99 ? '99+' : badge}
          </span>
        ) : isActive && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-brand-400" />}
      </>
    )}
  </NavLink>
)

const SidebarContent = ({ onNavigate, onLogout }) => {
  const { user, avatar } = useAuth()
  const { unreadCount } = useSocket()
  const badges = { unread: unreadCount }
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between px-5 border-b border-line">
        <Logo to={homeFor(user?.role)} />
        {!onNavigate && (
          <div className="flex items-center gap-0.5">
            <NotificationBell align="left" />
            <ThemeToggle />
          </div>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
        <div className="space-y-1">
          <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">Principal</p>
          {navFor(user?.role).map(({ badgeKey, ...item }) => (
            <NavItem key={item.to} {...item} badge={badges[badgeKey]} onClick={onNavigate} />
          ))}
        </div>
        <div className="space-y-1">
          <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">Cuenta</p>
          <NavItem to="/settings" icon={Settings} label="Configuración" onClick={onNavigate} />
        </div>
      </nav>

      <div className="border-t border-line p-3">
        <div className="flex items-center gap-3 rounded-xl px-2 py-2">
          <Avatar name={user?.fullName} src={avatar} size="md" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-fg">{user?.fullName}</p>
            <p className="truncate text-xs text-muted">{ROLE_LABEL[user?.role]}</p>
          </div>
          <button
            onClick={onLogout}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:text-red-400 hover:bg-red-500/10 transition"
            aria-label="Cerrar sesión"
            title="Cerrar sesión"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  )
}

const AppLayout = ({ children }) => {
  const { logout, user } = useAuth()
  const { unreadCount } = useSocket()
  const location = useLocation()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [confirmLogout, setConfirmLogout] = useState(false)

  // Cerrar el menú móvil al cambiar de página
  useEffect(() => { setMobileOpen(false) }, [location.pathname])

  const askLogout = () => {
    setMobileOpen(false)
    setConfirmLogout(true)
  }

  return (
    <div className="min-h-screen bg-base">
      {/* Sidebar escritorio */}
      {/* z-40: el panel de notificaciones se abre sobre el contenido (los modales usan z-50) */}
      <aside className="hidden lg:block fixed inset-y-0 left-0 z-40 w-64 border-r border-line bg-surface">
        <SidebarContent onLogout={askLogout} />
      </aside>

      {/* Barra superior móvil */}
      <header className="lg:hidden sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-surface/90 backdrop-blur px-4">
        <Logo to={homeFor(user?.role)} />
        <div className="flex items-center gap-1">
        <NotificationBell />
        <ThemeToggle />
        <button
          onClick={() => setMobileOpen(true)}
          className="relative flex h-10 w-10 items-center justify-center rounded-lg text-soft hover:bg-tint/5"
          aria-label={unreadCount ? `Abrir menú (${unreadCount} mensajes sin leer)` : 'Abrir menú'}
        >
          <Menu className="h-5 w-5" />
          {unreadCount > 0 && <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full border-2 border-surface bg-brand-500" />}
        </button>
        </div>
      </header>

      {/* Drawer móvil */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-40">
          <div className="absolute inset-0 bg-black/60 animate-fade-in" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] border-r border-line bg-surface animate-slide-right">
            <button
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-3.5 flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-tint/5"
              aria-label="Cerrar menú"
            >
              <X className="h-5 w-5" />
            </button>
            <SidebarContent onNavigate={() => setMobileOpen(false)} onLogout={askLogout} />
          </aside>
        </div>
      )}

      <main className="block lg:pl-64">
        {/* pb-24: espacio para que el botón flotante del asistente no tape el final de la página
            (en Mensajes no se muestra y la página ocupa el alto exacto) */}
        <div className={`mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-10 lg:py-10 ${location.pathname.startsWith('/messages') ? '' : 'pb-24 sm:pb-24 lg:pb-24'}`}>
          {!location.pathname.startsWith('/messages') && <EmailVerificationBanner />}
          {children}
        </div>
      </main>

      <ConfirmDialog
        open={confirmLogout}
        onClose={() => setConfirmLogout(false)}
        onConfirm={logout}
        title="¿Cerrar sesión?"
        description="Tendrás que ingresar tu correo y contraseña para volver a entrar."
        confirmLabel="Cerrar sesión"
      />
    </div>
  )
}

export const PageHeader = ({ title, description, action, back }) => (
  <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
    <div>
      {back}
      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-fg">{title}</h1>
      {description && <p className="mt-1.5 text-sm text-muted">{description}</p>}
    </div>
    {action && <div className="flex-shrink-0">{action}</div>}
  </div>
)

export default AppLayout
