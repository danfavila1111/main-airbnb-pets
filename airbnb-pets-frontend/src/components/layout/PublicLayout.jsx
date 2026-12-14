import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { Menu, X, LayoutDashboard } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { Button, Logo } from '../ui'
import AppLayout from './AppLayout'
import ThemeToggle from '../ThemeToggle'

export const PublicNavbar = () => {
  const { isAuthenticated } = useAuth()
  const [open, setOpen] = useState(false)

  const linkClass = ({ isActive }) =>
    `text-sm font-medium transition-colors ${isActive ? 'text-fg' : 'text-soft hover:text-fg'}`

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-base/80 backdrop-blur-lg">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Logo />

        <nav className="hidden md:flex items-center gap-8">
          <NavLink to="/caregivers" className={linkClass}>Cuidadores</NavLink>
          <a href="/#como-funciona" className="text-sm font-medium text-soft hover:text-fg transition-colors">Cómo funciona</a>
        </nav>

        <div className="hidden md:flex items-center gap-2">
          <ThemeToggle />
          {isAuthenticated ? (
            <Button to="/dashboard" leftIcon={LayoutDashboard}>Mi panel</Button>
          ) : (
            <>
              <Button to="/login" variant="ghost">Iniciar sesión</Button>
              <Button to="/register">Crear cuenta</Button>
            </>
          )}
        </div>

        <div className="flex items-center gap-1 md:hidden">
        <ThemeToggle />
        <button
          onClick={() => setOpen(o => !o)}
          className="md:hidden flex h-10 w-10 items-center justify-center rounded-lg text-soft hover:bg-tint/5"
          aria-label={open ? 'Cerrar menú' : 'Abrir menú'}
          aria-expanded={open}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
        </div>
      </div>

      {open && (
        <div className="md:hidden border-t border-line bg-surface px-4 py-4 space-y-3 animate-slide-in">
          <NavLink to="/caregivers" onClick={() => setOpen(false)} className="block py-2 text-sm font-medium text-soft">Cuidadores</NavLink>
          <a href="/#como-funciona" onClick={() => setOpen(false)} className="block py-2 text-sm font-medium text-soft">Cómo funciona</a>
          <div className="flex flex-col gap-2 pt-2">
            {isAuthenticated ? (
              <Button to="/dashboard" fullWidth leftIcon={LayoutDashboard}>Mi panel</Button>
            ) : (
              <>
                <Button to="/login" variant="secondary" fullWidth>Iniciar sesión</Button>
                <Button to="/register" fullWidth>Crear cuenta</Button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  )
}

const PublicLayout = ({ children }) => (
  <div className="min-h-screen bg-base">
    <PublicNavbar />
    <main className="mx-auto block w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10">{children}</main>
  </div>
)

// Páginas públicas que, con sesión iniciada, se muestran dentro del panel
export const AdaptiveLayout = ({ children }) => {
  const { isAuthenticated } = useAuth()
  return isAuthenticated ? <AppLayout>{children}</AppLayout> : <PublicLayout>{children}</PublicLayout>
}

export default PublicLayout
