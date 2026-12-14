import { useSyncExternalStore } from 'react'
import { Sun, Moon } from 'lucide-react'

// Tema compartido por todos los botones: la clase `light` en <html> (la aplica antes de pintar
// el script de index.html) y la clave `theme` de localStorage.
const listeners = new Set()
const getTheme = () => (document.documentElement.classList.contains('light') ? 'light' : 'dark')
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn) }

const setTheme = (theme) => {
  document.documentElement.classList.toggle('light', theme === 'light')
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#f6f6fb' : '#0b0b17')
  try { localStorage.setItem('theme', theme) } catch { /* sin almacenamiento: solo dura la sesión */ }
  listeners.forEach(fn => fn())
}

export const useTheme = () => useSyncExternalStore(subscribe, getTheme)

// Botón sol/luna: el sol lleva al tema claro y la luna al oscuro
const ThemeToggle = ({ className = '' }) => {
  const isLight = useTheme() === 'light'
  const label = isLight ? 'Cambiar a tema oscuro' : 'Cambiar a tema claro'
  return (
    <button
      type="button"
      onClick={() => setTheme(isLight ? 'dark' : 'light')}
      className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg text-soft hover:bg-tint/5 hover:text-fg transition ${className}`}
      aria-label={label}
      title={label}
    >
      {isLight ? <Moon className="h-[18px] w-[18px]" /> : <Sun className="h-[18px] w-[18px]" />}
    </button>
  )
}

export default ThemeToggle
