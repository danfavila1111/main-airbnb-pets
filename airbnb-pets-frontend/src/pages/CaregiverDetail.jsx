import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, MapPin, Users, CalendarDays, Star, ShieldCheck, PawPrint, CheckCircle2, LogIn } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import EmailVerificationBanner from '../components/EmailVerificationBanner'
import PhotoGallery from '../components/PhotoGallery'
import FavoriteButton from '../components/FavoriteButton'
import AvailabilityCalendar, { rangeHasUnavailable } from '../components/AvailabilityCalendar'
import { useToast } from '../context/ToastContext'
import { AdaptiveLayout } from '../components/layout/PublicLayout'
import { Alert, Avatar, Badge, Button, Card, CardHeader, Input, Select, Skeleton, Stars } from '../components/ui'
import { getCaregiver, getCaregiverReviews } from '../services/caregivers.service'
import { getMyPets } from '../services/pets.service'
import { createBooking } from '../services/bookings.service'
import { MAX_NIGHTS, PLATFORM_FEE_PERCENT, SPECIES_MAP } from '../constants'
import { addDays, formatCOP, formatDate, getErrorMessage, locationLabel, memberSince, nightsBetween, plural, todayISO } from '../utils/format'

const validateBooking = (b, pets, caregiver) => {
  const errors = {}
  const pet = pets.find(p => p.id === b.petId)
  if (!b.petId) errors.petId = 'Selecciona una mascota'
  else if (pet && !caregiver.acceptedPetTypes.includes(pet.species)) {
    errors.petId = `Este cuidador no acepta ${SPECIES_MAP[pet.species].plural.toLowerCase()}`
  }
  if (!b.startDate) errors.startDate = 'Elige la fecha de llegada'
  else if (b.startDate < todayISO()) errors.startDate = 'La fecha no puede estar en el pasado'
  if (!b.endDate) errors.endDate = 'Elige la fecha de salida'
  else if (b.startDate && b.endDate <= b.startDate) errors.endDate = 'Debe ser posterior a la llegada'
  else if (nightsBetween(b.startDate, b.endDate) > MAX_NIGHTS) errors.endDate = `Máximo ${MAX_NIGHTS} noches`
  else if (rangeHasUnavailable(b.startDate, b.endDate, caregiver.unavailableDays)) errors.endDate = 'El cuidador no está disponible en algunas de esas noches'
  return errors
}

const BookingPanel = ({ caregiver }) => {
  const { isAuthenticated, isOwner, user } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [pets, setPets] = useState([])
  const [petsLoading, setPetsLoading] = useState(isOwner)
  const [form, setForm] = useState({ petId: '', startDate: '', endDate: '' })
  const [submitted, setSubmitted] = useState(false)
  const [serverError, setServerError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!isOwner) return
    getMyPets()
      .then(list => {
        setPets(list)
        // Preseleccionar si solo hay una mascota compatible
        const compatible = list.filter(p => caregiver.acceptedPetTypes.includes(p.species))
        if (compatible.length === 1) setForm(f => ({ ...f, petId: compatible[0].id }))
      })
      .catch(() => {})
      .finally(() => setPetsLoading(false))
  }, [isOwner, caregiver.acceptedPetTypes])

  const errors = validateBooking(form, pets, caregiver)
  const nights = nightsBetween(form.startDate, form.endDate)
  const subtotal = nights * caregiver.pricePerNight
  const fee = Math.round(subtotal * PLATFORM_FEE_PERCENT)

  const set = (field) => (e) => {
    const value = e.target.value
    setServerError('')
    setForm(f => {
      const next = { ...f, [field]: value }
      // Si la salida queda antes de la llegada, se mueve al día siguiente
      if (field === 'startDate' && value && (!f.endDate || f.endDate <= value)) next.endDate = addDays(value, 1)
      return next
    })
  }

  // Elegir las fechas tocando el calendario: primero la llegada, luego la salida
  const [picking, setPicking] = useState('start')
  const pickDay = (d) => {
    setServerError('')
    if (picking === 'end' && form.startDate && d > form.startDate) {
      setForm(f => ({ ...f, endDate: d }))
      setPicking('start')
    } else {
      setForm(f => ({ ...f, startDate: d, endDate: addDays(d, 1) }))
      setPicking('end')
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSubmitted(true)
    if (Object.keys(errors).length) return
    setLoading(true)
    try {
      await createBooking({ caregiverId: caregiver.userId, ...form })
      toast.success('¡Solicitud enviada! El cuidador debe confirmarla.')
      navigate('/my-bookings?status=PENDING')
    } catch (err) {
      setServerError(getErrorMessage(err, 'No se pudo crear la reserva'))
    } finally {
      setLoading(false)
    }
  }

  const header = (
    <div className="mb-5 flex items-end justify-between">
      <div>
        <p className="text-2xl font-bold text-fg">{formatCOP(caregiver.pricePerNight)}</p>
        <p className="text-xs text-muted">por noche</p>
      </div>
      {caregiver.ratingAvg > 0 && (
        <span className="flex items-center gap-1 text-sm text-soft">
          <Star className="h-4 w-4 fill-amber-400 text-amber-400" /> {caregiver.ratingAvg.toFixed(1)}
        </span>
      )}
    </div>
  )

  if (!isAuthenticated) {
    return (
      <Card>
        {header}
        <p className="mb-4 text-sm text-muted">Inicia sesión como dueño de mascota para reservar con este cuidador.</p>
        <Button to="/login" state={{ from: `/caregivers/${caregiver.id}` }} fullWidth leftIcon={LogIn}>Iniciar sesión para reservar</Button>
        <Button to="/register" variant="ghost" fullWidth className="mt-2">Crear cuenta gratis</Button>
      </Card>
    )
  }

  if (!isOwner) {
    return (
      <Card>
        {header}
        <Alert tone="info">
          {caregiver.userId === user?.id
            ? 'Así ven los dueños tu perfil público.'
            : 'Solo las cuentas de dueños de mascotas pueden hacer reservas.'}
        </Alert>
        {caregiver.userId === user?.id && <Button to="/caregiver-profile" variant="secondary" fullWidth className="mt-4">Editar mi perfil</Button>}
      </Card>
    )
  }

  // Sin el correo confirmado el backend no deja reservar
  if (user?.isVerified === false) {
    return (
      <Card>
        {header}
        <EmailVerificationBanner />
      </Card>
    )
  }

  return (
    <Card>
      {header}
      {petsLoading ? (
        <Skeleton className="h-40" />
      ) : pets.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line p-5 text-center">
          <PawPrint className="mx-auto h-8 w-8 text-muted" />
          <p className="mt-3 text-sm text-soft">Necesitas registrar una mascota antes de reservar.</p>
          <Button to="/my-pets" size="sm" className="mt-4">Registrar mascota</Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {serverError && <Alert>{serverError}</Alert>}
          <Select label="Mascota" required value={form.petId} onChange={set('petId')} error={submitted ? errors.petId : form.petId && errors.petId}>
            <option value="">Selecciona tu mascota</option>
            {pets.map(p => {
              const accepted = caregiver.acceptedPetTypes.includes(p.species)
              return (
                <option key={p.id} value={p.id} disabled={!accepted}>
                  {SPECIES_MAP[p.species]?.emoji} {p.name}{accepted ? '' : ' (no aceptada)'}
                </option>
              )
            })}
          </Select>
          {/* En la columna lateral (lg) no caben dos fechas lado a lado */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
            <Input label="Llegada" required type="date" value={form.startDate} min={todayISO()} onChange={set('startDate')} error={submitted && errors.startDate} />
            <Input label="Salida" required type="date" value={form.endDate} min={form.startDate ? addDays(form.startDate, 1) : addDays(todayISO(), 1)} onChange={set('endDate')} error={(submitted || form.endDate) && errors.endDate} />
          </div>
          <div>
            <p className="mb-1.5 text-xs text-muted">
              {picking === 'end' ? 'Ahora toca el día de salida.' : 'O toca en el calendario el día de llegada.'}
            </p>
            <AvailabilityCalendar unavailable={caregiver.unavailableDays} start={form.startDate} end={form.endDate} onPick={pickDay} />
          </div>

          {nights > 0 && !errors.endDate && (
            <dl className="space-y-2 rounded-xl bg-surface p-4 text-sm animate-fade-in">
              <div className="flex justify-between text-soft">
                <dt>{formatCOP(caregiver.pricePerNight)} × {plural(nights, 'noche')}</dt>
                <dd>{formatCOP(subtotal)}</dd>
              </div>
              <div className="flex justify-between text-muted">
                <dt>Tarifa de servicio (incluida)</dt>
                <dd>{formatCOP(fee)}</dd>
              </div>
              <div className="flex justify-between border-t border-line pt-2 font-semibold text-fg">
                <dt>Total</dt>
                <dd>{formatCOP(subtotal)}</dd>
              </div>
            </dl>
          )}

          <Button type="submit" size="lg" fullWidth loading={loading} leftIcon={CalendarDays}>
            {loading ? 'Enviando solicitud...' : 'Solicitar reserva'}
          </Button>
          <p className="text-center text-xs text-muted">No se cobra nada hasta que el cuidador confirme; luego pagas para asegurar la reserva.</p>
        </form>
      )}
    </Card>
  )
}

const CaregiverDetail = () => {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const [caregiver, setCaregiver] = useState(null)
  const [reviews, setReviews] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const cg = await getCaregiver(id)
        if (cancelled) return
        setCaregiver(cg)
        // Las reseñas se asocian al usuario del cuidador, no al id del perfil
        const revs = await getCaregiverReviews(cg.userId).catch(() => [])
        if (!cancelled) setReviews(revs)
      } catch (err) {
        if (cancelled) return
        toast.error(err.response?.status === 404 ? 'Este cuidador no existe o ya no está disponible' : getErrorMessage(err))
        navigate('/caregivers', { replace: true })
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [id, navigate, toast])

  const ratingBreakdown = useMemo(() => [5, 4, 3, 2, 1].map(n => ({
    n, count: reviews.filter(r => r.rating === n).length,
  })), [reviews])

  return (
    <AdaptiveLayout>
      <Link to="/caregivers" className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted transition hover:text-fg">
        <ArrowLeft className="h-4 w-4" /> Volver a cuidadores
      </Link>

      {loading || !caregiver ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2"><Skeleton className="h-56" /><Skeleton className="h-40" /></div>
          <Skeleton className="h-80" />
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            {/* Encabezado */}
            <Card>
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                <Avatar name={caregiver.user?.fullName} src={caregiver.user?.avatarUrl} size="xl" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-2xl font-bold text-fg">{caregiver.user?.fullName}</h1>
                    <Badge tone="success"><ShieldCheck className="h-3 w-3" /> Verificado</Badge>
                    <FavoriteButton profileId={caregiver.id} name={caregiver.user?.fullName} withLabel className="sm:ml-auto" />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
                    <span className="flex items-center gap-1"><MapPin className="h-4 w-4" />{locationLabel(caregiver)}</span>
                    <span className="flex items-center gap-1"><Users className="h-4 w-4" />Hasta {plural(caregiver.maxPets, 'mascota')} a la vez</span>
                    {caregiver.user?.createdAt && <span>Miembro desde {memberSince(caregiver.user.createdAt)}</span>}
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    {caregiver.ratingAvg > 0 ? (
                      <>
                        <Stars value={caregiver.ratingAvg} />
                        <span className="text-sm text-soft">{caregiver.ratingAvg.toFixed(1)} · {plural(reviews.length, 'reseña')}</span>
                      </>
                    ) : (
                      <Badge tone="brand">Nuevo en AirbnPets</Badge>
                    )}
                  </div>
                </div>
              </div>
            </Card>

            <Card>
              <CardHeader title="Sobre mí" />
              <p className="whitespace-pre-line text-sm leading-relaxed text-soft">{caregiver.bio}</p>
            </Card>

            {caregiver.experience && (
              <Card>
                <CardHeader
                  title="Experiencia con mascotas"
                  action={caregiver.experienceYears != null && (
                    <Badge tone="brand">{caregiver.experienceYears === 0 ? 'Menos de 1 año' : `${caregiver.experienceYears}${caregiver.experienceYears >= 30 ? '+' : ''} año${caregiver.experienceYears === 1 ? '' : 's'}`}</Badge>
                  )}
                />
                <p className="whitespace-pre-line text-sm leading-relaxed text-soft">{caregiver.experience}</p>
              </Card>
            )}

            {caregiver.photos?.length > 0 && (
              <Card>
                <CardHeader title="Su espacio" description="Haz clic en una foto para verla en grande." />
                <PhotoGallery photos={caregiver.photos} />
              </Card>
            )}

            <Card>
              <CardHeader title="Mascotas que acepta" />
              <div className="flex flex-wrap gap-2">
                {caregiver.acceptedPetTypes.map(t => (
                  <span key={t} className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3.5 py-2 text-sm text-soft">
                    <span className="text-lg">{SPECIES_MAP[t]?.emoji}</span>{SPECIES_MAP[t]?.plural}
                  </span>
                ))}
              </div>
            </Card>

            {/* Reseñas */}
            <Card>
              <CardHeader title={`Reseñas (${reviews.length})`} description={reviews.length ? null : 'Este cuidador aún no tiene reseñas.'} />
              {reviews.length > 0 && (
                <>
                  <div className="mb-6 flex flex-col gap-6 rounded-xl bg-surface p-5 sm:flex-row sm:items-center">
                    <div className="text-center sm:w-32">
                      <p className="text-4xl font-bold text-fg">{caregiver.ratingAvg.toFixed(1)}</p>
                      <Stars value={caregiver.ratingAvg} className="mt-1 justify-center" />
                    </div>
                    <div className="flex-1 space-y-1.5">
                      {ratingBreakdown.map(({ n, count }) => (
                        <div key={n} className="flex items-center gap-3 text-xs text-muted">
                          <span className="w-3">{n}</span>
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-line">
                            <div className="h-full rounded-full bg-amber-400" style={{ width: `${(count / reviews.length) * 100}%` }} />
                          </div>
                          <span className="w-6 text-right">{count}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <ul className="space-y-4">
                    {reviews.map(r => (
                      <li key={r.id} className="border-b border-line pb-4 last:border-0 last:pb-0">
                        <div className="flex items-center gap-3">
                          <Avatar name={r.reviewer?.fullName} src={r.reviewer?.avatarUrl} size="sm" />
                          <div className="flex-1">
                            <p className="text-sm font-semibold text-fg">{r.reviewer?.fullName}</p>
                            <p className="text-xs text-muted">{formatDate(r.createdAt, { month: 'long', year: 'numeric' })}</p>
                          </div>
                          <Stars value={r.rating} size="h-3.5 w-3.5" />
                        </div>
                        {r.comment && <p className="mt-2.5 text-sm text-soft">{r.comment}</p>}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </Card>
          </div>

          {/* Reserva */}
          <div className="lg:sticky lg:top-6 lg:self-start space-y-4">
            <BookingPanel caregiver={caregiver} />
            <div className="flex items-start gap-3 rounded-2xl border border-line p-4 text-xs text-muted">
              <CheckCircle2 className="h-4 w-4 flex-shrink-0 text-emerald-400" />
              Puedes cancelar sin costo mientras la reserva esté pendiente o confirmada; si ya pagaste, te reembolsamos todo.
            </div>
          </div>
        </div>
      )}
    </AdaptiveLayout>
  )
}

export default CaregiverDetail
