import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Search, ShieldCheck, CreditCard, MessageCircle, ArrowRight, CalendarCheck, UserCheck, Heart, Star, MapPin } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { PublicNavbar } from '../components/layout/PublicLayout'
import { Button, Logo } from '../components/ui'
import { getStats } from '../services/caregivers.service'
import { SPECIES } from '../constants'

const POPULAR_LOCALITIES = ['Chapinero', 'Usaquén', 'Suba', 'Teusaquillo', 'Kennedy']

const STEPS = [
  { icon: Search, title: 'Busca', desc: 'Filtra cuidadores por localidad y tipo de mascota.' },
  { icon: UserCheck, title: 'Elige', desc: 'Revisa perfiles, tarifas y reseñas de otros dueños.' },
  { icon: CalendarCheck, title: 'Reserva', desc: 'Envía tu solicitud y el cuidador la confirma.' },
  { icon: Heart, title: 'Relájate', desc: 'Tu mascota queda en buenas manos mientras no estás.' },
]

const FEATURES = [
  { icon: ShieldCheck, title: 'Cuidadores verificados', desc: 'Cada perfil se revisa antes de aparecer en las búsquedas.' },
  { icon: CreditCard, title: 'Precios claros', desc: 'Ves la tarifa por noche y el total antes de reservar.' },
  { icon: MessageCircle, title: 'Comunicación directa', desc: 'Coordina detalles con tu cuidador en cada reserva.' },
]

const Home = () => {
  const { isAuthenticated, isCaregiver } = useAuth()
  const [stats, setStats] = useState(null)

  useEffect(() => {
    getStats().then(setStats).catch(() => setStats(null))
  }, [])

  const statItems = stats ? [
    { value: stats.totalCaregivers, label: 'Cuidadores activos' },
    { value: stats.totalPets, label: 'Mascotas registradas' },
    { value: stats.totalBookings, label: 'Reservas completadas' },
    { value: stats.avgRating ?? '—', label: 'Calificación promedio', icon: !!stats.avgRating },
  ] : []

  return (
    <div className="min-h-screen bg-base">
      <PublicNavbar />

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute left-1/2 top-0 h-[500px] w-[900px] -translate-x-1/2 rounded-full bg-brand-600/15 blur-3xl" />
        </div>
        <div className="relative mx-auto max-w-4xl px-4 pb-16 pt-20 text-center sm:px-6 sm:pt-28">
          <span className="inline-flex items-center gap-2 rounded-full border border-brand-500/30 bg-brand-500/10 px-4 py-1.5 text-xs sm:text-sm font-medium text-brand-300">
            <MapPin className="h-4 w-4" /> Cuidado de mascotas en Bogotá
          </span>
          <h1 className="mt-8 text-4xl font-extrabold leading-[1.1] tracking-tight text-fg sm:text-6xl">
            Tu mascota merece el mejor{' '}
            <span className="bg-gradient-to-r from-brand-300 to-brand-500 bg-clip-text text-transparent">cuidado</span>{' '}
            mientras no estás
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-base text-soft sm:text-lg">
            Conectamos dueños de mascotas con cuidadores confiables en tu localidad. Compara perfiles, revisa reseñas y reserva en minutos.
          </p>
          <div className="mt-10 flex flex-col items-stretch gap-3 sm:flex-row sm:justify-center">
            <Button to="/caregivers" size="lg" rightIcon={ArrowRight}>Buscar cuidadores</Button>
            {!isAuthenticated && (
              <Button to="/register?role=CAREGIVER" size="lg" variant="secondary">Quiero ser cuidador</Button>
            )}
            {isAuthenticated && isCaregiver && (
              <Button to="/caregiver-profile" size="lg" variant="secondary">Mi perfil de cuidador</Button>
            )}
          </div>
          <div className="mt-10 flex flex-wrap justify-center gap-2" aria-label="Buscar por tipo de mascota">
            {SPECIES.map(s => (
              <Link key={s.value} to={`/caregivers?petType=${s.value}`}
                className="rounded-full border border-line bg-card px-4 py-2 text-sm text-soft transition hover:border-brand-500/50 hover:text-fg">
                {s.emoji} {s.plural}
              </Link>
            ))}
          </div>
          <p className="mt-6 text-sm text-muted">
            Localidades populares:{' '}
            {POPULAR_LOCALITIES.map((l, i) => (
              <span key={l}>
                <Link to={`/caregivers?locality=${encodeURIComponent(l)}`} className="text-soft underline-offset-4 hover:text-brand-300 hover:underline">{l}</Link>
                {i < POPULAR_LOCALITIES.length - 1 && ' · '}
              </span>
            ))}
          </p>
        </div>
      </section>

      {/* Stats reales */}
      {statItems.length > 0 && (
        <section className="mx-auto max-w-4xl px-4 pb-20 sm:px-6">
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-4">
            {statItems.map(s => (
              <div key={s.label} className="bg-card p-6 text-center">
                <p className="flex items-center justify-center gap-1.5 text-2xl font-bold text-fg sm:text-3xl">
                  {s.value}
                  {s.icon && <Star className="h-5 w-5 fill-amber-400 text-amber-400" />}
                </p>
                <p className="mt-1 text-xs text-muted sm:text-sm">{s.label}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Cómo funciona */}
      <section id="como-funciona" className="scroll-mt-20 border-y border-line bg-surface/50 py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-semibold text-brand-400">Cómo funciona</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-fg">Reservar es muy sencillo</h2>
          </div>
          <ol className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(({ icon: Icon, title, desc }, i) => (
              <li key={title} className="relative rounded-2xl border border-line bg-card p-6">
                <span className="absolute right-5 top-5 text-4xl font-extrabold text-white/[0.04]">{i + 1}</span>
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-500/15">
                  <Icon className="h-5 w-5 text-brand-300" />
                </span>
                <h3 className="mt-5 font-semibold text-fg">{title}</h3>
                <p className="mt-1.5 text-sm text-muted">{desc}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Beneficios */}
      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-bold tracking-tight text-fg">¿Por qué AirbnPets?</h2>
          <p className="mt-3 text-soft">Diseñado para que tú y tu mascota estén tranquilos.</p>
        </div>
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, desc }) => (
            <div key={title} className="rounded-2xl border border-line bg-card p-6 transition hover:border-line-strong">
              <Icon className="h-6 w-6 text-brand-400" />
              <h3 className="mt-4 font-semibold text-fg">{title}</h3>
              <p className="mt-1.5 text-sm text-muted">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA cuidadores */}
      {!isAuthenticated && (
        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <div className="relative overflow-hidden rounded-3xl border border-brand-500/30 bg-gradient-to-br from-brand-700/40 via-card to-card p-8 sm:p-12">
            <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-brand-500/20 blur-3xl" />
            <div className="relative max-w-xl">
              <h2 className="text-2xl font-bold text-fg sm:text-3xl">¿Te encantan los animales?</h2>
              <p className="mt-3 text-soft">Crea tu perfil de cuidador, define tu tarifa y empieza a recibir solicitudes de dueños cerca de ti en Bogotá.</p>
              <Button to="/register?role=CAREGIVER" size="lg" className="mt-8" rightIcon={ArrowRight}>Empezar como cuidador</Button>
            </div>
          </div>
        </section>
      )}

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 sm:flex-row sm:px-6">
          <Logo />
          <p className="text-xs text-muted">© {new Date().getFullYear()} AirbnPets · Hecho con 💜 en Bogotá</p>
        </div>
      </footer>
    </div>
  )
}

export default Home
