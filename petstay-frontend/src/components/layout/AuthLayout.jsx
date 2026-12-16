import { ShieldCheck, Star, MessageCircle } from 'lucide-react'
import { Logo } from '../ui'
import ThemeToggle from '../ThemeToggle'
import FlagCO from '../FlagCO'

const FEATURES = [
  { icon: ShieldCheck, title: 'Cuidadores verificados', desc: 'Perfiles revisados antes de publicarse' },
  { icon: Star, title: 'Reseñas reales', desc: 'Solo de reservas completadas' },
  { icon: MessageCircle, title: 'Comunicación directa', desc: 'Habla con tu cuidador en cada reserva' },
]

const AuthLayout = ({ heading, highlight, subheading, children }) => (
  <div className="min-h-screen flex bg-base">
    {/* Panel decorativo: sigue el tema (variables --auth-* de index.css) */}
    <div className="relative hidden lg:flex lg:w-[44%] xl:w-5/12 flex-col justify-between overflow-hidden p-12 bg-gradient-to-br from-[var(--auth-from)] via-base to-[var(--auth-to)]">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -top-20 -left-20 h-96 w-96 rounded-full bg-brand-600/20 blur-3xl" />
        <div className="absolute bottom-0 right-0 h-80 w-80 rounded-full bg-emerald-500/10 blur-3xl" />
        <div className="absolute inset-0 opacity-[0.04]" style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, rgb(var(--tint)) 1px, transparent 0)', backgroundSize: '24px 24px' }} />
      </div>

      <Logo size="lg" className="relative" />

      <div className="relative space-y-10">
        <div>
          <h2 className="text-4xl xl:text-5xl font-bold leading-[1.1] tracking-tight text-fg">
            {heading}<br />
            <span className="bg-gradient-to-r from-brand-300 to-brand-500 bg-clip-text text-transparent">{highlight}</span>
          </h2>
          <p className="mt-5 max-w-md text-base leading-relaxed text-soft">{subheading}</p>
        </div>
        <ul className="space-y-3">
          {FEATURES.map(({ icon: Icon, title, desc }) => (
            <li key={title} className="flex items-center gap-4 rounded-2xl border border-line bg-card/60 p-4 backdrop-blur">
              <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-brand-500/15">
                <Icon className="h-5 w-5 text-brand-300" />
              </span>
              <div>
                <p className="text-sm font-semibold text-fg">{title}</p>
                <p className="text-xs text-muted">{desc}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <p className="relative text-xs text-muted">© {new Date().getFullYear()} PetStay · Hecho en Bogotá <FlagCO className="ml-0.5 h-2.5 w-[15px] align-[-1px]" /></p>
    </div>

    {/* Formulario */}
    <div className="relative flex flex-1 items-center justify-center px-5 py-10 sm:px-8">
      <ThemeToggle className="absolute right-4 top-4" />
      <div className="w-full max-w-md">
        <div className="mb-10 lg:hidden">
          <Logo size="lg" />
        </div>
        {children}
      </div>
    </div>
  </div>
)

export default AuthLayout
