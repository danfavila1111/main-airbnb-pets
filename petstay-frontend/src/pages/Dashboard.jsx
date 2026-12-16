import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, Clock, CheckCircle2, PawPrint, Search, Sparkles, ArrowRight, Settings, Wallet, ChevronRight } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import AppLayout, { PageHeader } from '../components/layout/AppLayout'
import { Alert, Badge, Button, Card, CardHeader, PetAvatar, Skeleton } from '../components/ui'
import { getMyBookings } from '../services/bookings.service'
import { getMyPets } from '../services/pets.service'
import { getMe } from '../services/users.service'
import { BOOKING_STATUS, reviewStatus } from '../constants'
import { firstName, formatCOP, formatDate, getErrorMessage, plural } from '../utils/format'

const greeting = () => {
  const h = new Date().getHours()
  if (h < 12) return 'Buenos días'
  if (h < 19) return 'Buenas tardes'
  return 'Buenas noches'
}

const StatCard = ({ icon: Icon, label, value, tone, loading }) => (
  <Card className="flex items-center gap-4">
    <span className={`flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl ${tone}`}>
      <Icon className="h-5 w-5" />
    </span>
    <div className="min-w-0">
      {loading ? <Skeleton className="h-7 w-12 rounded-lg" /> : <p className="truncate text-2xl font-bold text-fg">{value}</p>}
      <p className="text-sm text-muted">{label}</p>
    </div>
  </Card>
)

const ActionCard = ({ to, icon: Icon, title, desc }) => (
  <Link to={to} className="group flex items-center gap-4 rounded-2xl border border-line bg-card p-5 transition hover:border-brand-500/40 hover:bg-elevated">
    <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl bg-brand-500/10 text-brand-300 transition group-hover:bg-brand-500/20">
      <Icon className="h-5 w-5" />
    </span>
    <div className="min-w-0 flex-1">
      <p className="font-semibold text-fg">{title}</p>
      <p className="truncate text-xs text-muted">{desc}</p>
    </div>
    <ChevronRight className="h-4 w-4 text-muted transition group-hover:translate-x-0.5 group-hover:text-soft" />
  </Link>
)

const Dashboard = () => {
  const { user, isOwner } = useAuth()
  const [bookings, setBookings] = useState([])
  const [pets, setPets] = useState([])
  const [profile, setProfile] = useState(undefined)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const load = async () => {
      try {
        const [b, extra] = await Promise.all([
          getMyBookings(),
          isOwner ? getMyPets() : getMe(),
        ])
        setBookings(b)
        if (isOwner) setPets(extra)
        else setProfile(extra.caregiverProfile || null)
      } catch (err) {
        setError(getErrorMessage(err, 'No pudimos cargar tu información'))
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [isOwner])

  const stats = useMemo(() => ({
    pending: bookings.filter(b => b.status === 'PENDING').length,
    toPay: bookings.filter(b => b.status === 'CONFIRMED' && b.payment?.status !== 'APPROVED').length,
    upcoming: bookings.filter(b => ['CONFIRMED', 'ACTIVE'].includes(b.status)).length,
    completed: bookings.filter(b => b.status === 'COMPLETED').length,
    earnings: bookings
      .filter(b => b.status === 'COMPLETED')
      .reduce((sum, b) => sum + (b.totalPrice - b.platformFee), 0),
  }), [bookings])

  const upcoming = useMemo(() => bookings
    .filter(b => ['PENDING', 'CONFIRMED', 'ACTIVE'].includes(b.status))
    .sort((a, b) => new Date(a.startDate) - new Date(b.startDate))
    .slice(0, 4), [bookings])

  return (
    <AppLayout>
      <PageHeader
        title={`${greeting()}, ${firstName(user?.fullName)} 👋`}
        description={isOwner ? 'Este es el resumen de tus mascotas y reservas.' : 'Este es el resumen de tu actividad como cuidador.'}
        action={isOwner
          ? <Button to="/caregivers" leftIcon={Search}>Buscar cuidador</Button>
          : <Button to="/my-bookings" leftIcon={CalendarDays}>Ver solicitudes</Button>}
      />

      {error && <Alert className="mb-6">{error}</Alert>}

      {/* Avisos contextuales */}
      {!loading && !isOwner && profile === null && (
        <Alert tone="warning" title="Completa tu perfil de cuidador" className="mb-6">
          <p>Aún no apareces en las búsquedas. Crea tu perfil, sube tus documentos de verificación y envía tu solicitud.</p>
          <Link to="/caregiver-profile" className="mt-2 inline-flex items-center gap-1 font-semibold text-amber-300 hover:underline">
            Crear mi perfil <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Alert>
      )}
      {!loading && !isOwner && reviewStatus(profile) === 'draft' && (
        <Alert tone="warning" title="Tu solicitud de cuidador no se ha enviado" className="mb-6">
          <p>Completa los requisitos (documento, experiencia y archivos de verificación) y envíala a revisión.</p>
          <Link to="/caregiver-profile" className="mt-2 inline-flex items-center gap-1 font-semibold text-amber-300 hover:underline">
            Completar mi solicitud <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Alert>
      )}
      {!loading && !isOwner && reviewStatus(profile) === 'pending' && (
        <Alert tone="info" title="Tu perfil está en revisión" className="mb-6">
          Un administrador lo revisará pronto. Cuando lo apruebe aparecerás en las búsquedas.
        </Alert>
      )}
      {!loading && !isOwner && reviewStatus(profile) === 'suspended' && (
        <Alert title="Tu perfil de cuidador está suspendido" className="mb-6">
          <p>Motivo: {profile.suspensionReason}</p>
          <p className="mt-1">No apareces en las búsquedas ni puedes recibir solicitudes nuevas.</p>
        </Alert>
      )}
      {!loading && !isOwner && reviewStatus(profile) === 'rejected' && (
        <Alert title="Tu perfil de cuidador fue rechazado" className="mb-6">
          <p>Motivo: {profile.rejectionReason}</p>
          <Link to="/caregiver-profile" className="mt-2 inline-flex items-center gap-1 font-semibold text-red-300 hover:underline">
            Corregir y reenviar <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Alert>
      )}
      {!loading && isOwner && pets.length === 0 && (
        <Alert tone="info" title="Registra tu primera mascota" className="mb-6">
          <p>Necesitas al menos una mascota registrada para poder hacer reservas.</p>
          <Link to="/my-pets" className="mt-2 inline-flex items-center gap-1 font-semibold text-brand-300 hover:underline">
            Agregar mascota <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Alert>
      )}
      {!loading && isOwner && stats.toPay > 0 && (
        <Alert tone="warning" className="mb-6">
          Tienes {plural(stats.toPay, 'reserva confirmada', 'reservas confirmadas')} por pagar.{' '}
          <Link to="/my-bookings?status=CONFIRMED" className="font-semibold text-amber-300 hover:underline">Pagar ahora</Link>
        </Alert>
      )}
      {!loading && !isOwner && stats.pending > 0 && (
        <Alert tone="warning" className="mb-6">
          Tienes {plural(stats.pending, 'solicitud pendiente', 'solicitudes pendientes')} por responder.{' '}
          <Link to="/my-bookings?status=PENDING" className="font-semibold text-amber-300 hover:underline">Revisar ahora</Link>
        </Alert>
      )}

      {/* Métricas */}
      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard loading={loading} icon={Clock} label="Pendientes" value={stats.pending} tone="bg-amber-500/10 text-amber-400" />
        <StatCard loading={loading} icon={CalendarDays} label="Confirmadas o en curso" value={stats.upcoming} tone="bg-sky-500/10 text-sky-400" />
        <StatCard loading={loading} icon={CheckCircle2} label="Completadas" value={stats.completed} tone="bg-emerald-500/10 text-emerald-400" />
        {isOwner
          ? <StatCard loading={loading} icon={PawPrint} label="Mascotas" value={pets.length} tone="bg-brand-500/10 text-brand-300" />
          : (
            <Link to="/earnings" className="block rounded-2xl transition hover:opacity-90" title="Ver mis ganancias y retirar">
              <StatCard loading={loading} icon={Wallet} label="Ganancias netas · Retirar" value={formatCOP(stats.earnings)} tone="bg-brand-500/10 text-brand-300" />
            </Link>
          )}
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Próximas reservas */}
        <Card className="lg:col-span-3">
          <CardHeader
            title="Próximas reservas"
            description="Pendientes y confirmadas, ordenadas por fecha"
            action={<Link to="/my-bookings" className="text-sm font-medium text-brand-400 hover:text-brand-300">Ver todas</Link>}
          />
          {loading ? (
            <div className="space-y-3">{[0, 1, 2].map(i => <Skeleton key={i} className="h-16" />)}</div>
          ) : upcoming.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line py-10 text-center">
              <p className="text-sm text-muted">No tienes reservas próximas</p>
              {isOwner && <Button to="/caregivers" variant="outline" size="sm" className="mt-4" leftIcon={Search}>Buscar cuidadores</Button>}
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {upcoming.map(b => {
                const st = BOOKING_STATUS[b.status]
                return (
                  <li key={b.id}>
                    <Link to="/my-bookings" className="-mx-2 flex items-center gap-4 rounded-xl px-2 py-3 transition hover:bg-tint/[0.03]">
                      <PetAvatar pet={b.pet} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-fg">
                          {b.pet?.name} <span className="font-normal text-muted">· {isOwner ? b.caregiver?.fullName : b.owner?.fullName}</span>
                        </p>
                        <p className="text-xs text-muted">{formatDate(b.startDate, { day: 'numeric', month: 'short' })} – {formatDate(b.endDate, { day: 'numeric', month: 'short' })}</p>
                      </div>
                      <Badge tone={st.tone} dot>{st.label}</Badge>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>

        {/* Accesos rápidos */}
        <div className="space-y-3 lg:col-span-2">
          <h2 className="px-1 text-xs font-semibold uppercase tracking-wider text-muted">Accesos rápidos</h2>
          {isOwner ? (
            <>
              <ActionCard to="/caregivers" icon={Search} title="Buscar cuidadores" desc="Encuentra al cuidador ideal" />
              <ActionCard to="/my-pets" icon={PawPrint} title="Mis mascotas" desc={loading ? 'Tus mascotas registradas' : pets.length ? plural(pets.length, 'mascota registrada', 'mascotas registradas') : 'Registra tu primera mascota'} />
              <ActionCard to="/my-bookings" icon={CalendarDays} title="Mis reservas" desc="Historial y estado de tus reservas" />
            </>
          ) : (
            <>
              <ActionCard to="/caregiver-profile" icon={Sparkles} title="Mi perfil de cuidador" desc={profile ? `${profile.locality || 'Sin localidad'} · ${formatCOP(profile.pricePerNight)}/noche` : 'Crea tu perfil público'} />
              <ActionCard to="/my-bookings" icon={CalendarDays} title="Solicitudes" desc="Confirma o rechaza reservas" />
              {profile?.isApproved && <ActionCard to={`/caregivers/${profile.id}`} icon={Search} title="Ver mi perfil público" desc="Así te ven los dueños" />}
            </>
          )}
          <ActionCard to="/settings" icon={Settings} title="Configuración" desc="Datos personales y seguridad" />
        </div>
      </div>
    </AppLayout>
  )
}

export default Dashboard
