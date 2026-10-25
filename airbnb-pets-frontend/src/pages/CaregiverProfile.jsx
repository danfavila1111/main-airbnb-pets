import { useEffect, useMemo, useState } from 'react'
import { Check, ExternalLink, MapPin, Save, Rocket, RefreshCw } from 'lucide-react'
import { useToast } from '../context/ToastContext'
import AppLayout, { PageHeader } from '../components/layout/AppLayout'
import { Alert, Badge, Button, Card, CardHeader, Input, Select, Skeleton, Textarea } from '../components/ui'
import { getMe } from '../services/users.service'
import { createCaregiverProfile, updateCaregiverProfile } from '../services/caregivers.service'
import { CITIES, PLATFORM_FEE_PERCENT, PRICE_LIMITS, SPECIES } from '../constants'
import { formatCOP, getErrorMessage, getFieldErrors } from '../utils/format'

const OTHER_CITY = '__other__'

const EMPTY = { bio: '', city: 'Bogotá', customCity: '', address: '', pricePerNight: '', maxPets: 1, acceptedPetTypes: [] }

const fromProfile = (p) => {
  const known = CITIES.includes(p.city)
  return {
    bio: p.bio || '',
    city: known ? p.city : OTHER_CITY,
    customCity: known ? '' : p.city,
    address: p.address || '',
    pricePerNight: p.pricePerNight ? String(Math.round(p.pricePerNight)) : '',
    maxPets: p.maxPets || 1,
    acceptedPetTypes: p.acceptedPetTypes || [],
  }
}

const validateProfile = (f) => {
  const errors = {}
  const bio = f.bio.trim()
  if (bio.length < 20) errors.bio = `La biografía debe tener al menos 20 caracteres (faltan ${20 - bio.length})`
  const city = f.city === OTHER_CITY ? f.customCity.trim() : f.city
  if (city.length < 2) errors.city = 'Escribe el nombre de tu ciudad'
  const price = Number(f.pricePerNight)
  if (!f.pricePerNight) errors.pricePerNight = 'Define tu tarifa por noche'
  else if (price < PRICE_LIMITS.min) errors.pricePerNight = `La tarifa mínima es ${formatCOP(PRICE_LIMITS.min)}`
  else if (price > PRICE_LIMITS.max) errors.pricePerNight = `La tarifa máxima es ${formatCOP(PRICE_LIMITS.max)}`
  if (f.acceptedPetTypes.length === 0) errors.acceptedPetTypes = 'Selecciona al menos un tipo de mascota'
  return errors
}

const toPayload = (f) => ({
  bio: f.bio.trim(),
  city: f.city === OTHER_CITY ? f.customCity.trim() : f.city,
  address: f.address.trim() || undefined,
  pricePerNight: Number(f.pricePerNight),
  maxPets: f.maxPets,
  acceptedPetTypes: f.acceptedPetTypes,
})

const CaregiverProfile = () => {
  const toast = useToast()
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [profile, setProfile] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [initial, setInitial] = useState(EMPTY)
  const [submitted, setSubmitted] = useState(false)
  const [serverErrors, setServerErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [saving, setSaving] = useState(false)

  const load = async () => {
    setLoading(true)
    setLoadError('')
    try {
      const me = await getMe()
      if (me.caregiverProfile) {
        const values = fromProfile(me.caregiverProfile)
        setProfile(me.caregiverProfile)
        setForm(values)
        setInitial(values)
      }
    } catch (err) {
      setLoadError(getErrorMessage(err, 'No pudimos cargar tu perfil'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const errors = validateProfile(form)
  const errorFor = (field) => serverErrors[field] || (submitted ? errors[field] : null)
  const isDirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(initial), [form, initial])

  // Avisar si intenta salir con cambios sin guardar
  useEffect(() => {
    if (!isDirty) return
    const handler = (e) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [isDirty])

  const set = (field, value) => {
    setForm(f => ({ ...f, [field]: value }))
    setServerError('')
    if (serverErrors[field]) setServerErrors(e => ({ ...e, [field]: null }))
  }

  const togglePetType = (value) => set(
    'acceptedPetTypes',
    form.acceptedPetTypes.includes(value)
      ? form.acceptedPetTypes.filter(v => v !== value)
      : [...form.acceptedPetTypes, value]
  )

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSubmitted(true)
    if (Object.keys(errors).length) {
      toast.error('Revisa los campos marcados antes de guardar')
      return
    }
    setSaving(true)
    setServerError('')
    try {
      const saved = profile
        ? await updateCaregiverProfile(toPayload(form))
        : await createCaregiverProfile(toPayload(form))
      const values = fromProfile(saved)
      setProfile(saved)
      setForm(values)
      setInitial(values)
      setSubmitted(false)
      toast.success(profile ? 'Perfil actualizado' : '¡Tu perfil ya está publicado! 🎉')
    } catch (err) {
      setServerErrors(getFieldErrors(err))
      setServerError(getErrorMessage(err, 'No se pudo guardar el perfil'))
    } finally {
      setSaving(false)
    }
  }

  const price = Number(form.pricePerNight) || 0
  const net = Math.round(price * (1 - PLATFORM_FEE_PERCENT))

  return (
    <AppLayout>
      <PageHeader
        title={profile ? 'Mi perfil de cuidador' : 'Crea tu perfil de cuidador'}
        description={profile ? 'Mantén tu información al día para atraer más dueños.' : 'Completa tu perfil para aparecer en las búsquedas y recibir solicitudes.'}
        action={profile && (
          <Button to={`/caregivers/${profile.id}`} variant="secondary" leftIcon={ExternalLink}>Ver perfil público</Button>
        )}
      />

      {loadError ? (
        <Alert title="Algo salió mal">
          <p>{loadError}</p>
          <Button variant="secondary" size="sm" className="mt-3" leftIcon={RefreshCw} onClick={load}>Reintentar</Button>
        </Alert>
      ) : loading ? (
        <div className="space-y-6">{[0, 1, 2].map(i => <Skeleton key={i} className="h-40" />)}</div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            {serverError && <Alert>{serverError}</Alert>}

            <Card>
              <CardHeader title="Sobre ti" description="Cuéntale a los dueños quién eres, tu experiencia y cómo es tu hogar." />
              <Textarea
                value={form.bio}
                onChange={e => set('bio', e.target.value)}
                error={errorFor('bio')}
                placeholder="Ej. Soy amante de los animales, tengo 5 años de experiencia cuidando perros y gatos. Vivo en una casa con patio..."
                rows={6}
                maxLength={500}
                aria-label="Biografía"
              />
            </Card>

            <Card>
              <CardHeader title="Ubicación" description="Solo mostramos tu ciudad públicamente." />
              <div className="grid gap-4 sm:grid-cols-2">
                <Select label="Ciudad" required icon={MapPin} value={form.city} onChange={e => set('city', e.target.value)} error={form.city !== OTHER_CITY ? errorFor('city') : null}>
                  {CITIES.map(c => <option key={c} value={c}>{c}</option>)}
                  <option value={OTHER_CITY}>Otra ciudad...</option>
                </Select>
                {form.city === OTHER_CITY && (
                  <Input label="¿Cuál?" required value={form.customCity} onChange={e => set('customCity', e.target.value)} error={errorFor('city')} placeholder="Nombre de tu ciudad" maxLength={60} />
                )}
                <Input
                  label="Barrio o zona"
                  value={form.address}
                  onChange={e => set('address', e.target.value)}
                  error={errorFor('address')}
                  placeholder="Ej. Chapinero"
                  hint="Opcional. No compartas tu dirección exacta."
                  maxLength={120}
                  className={form.city === OTHER_CITY ? 'sm:col-span-2' : ''}
                />
              </div>
            </Card>

            <Card>
              <CardHeader title="Mascotas que aceptas" description="Selecciona todos los tipos que puedes cuidar." />
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {SPECIES.map(s => {
                  const selected = form.acceptedPetTypes.includes(s.value)
                  return (
                    <button
                      key={s.value}
                      type="button"
                      onClick={() => togglePetType(s.value)}
                      aria-pressed={selected}
                      className={`relative flex flex-col items-center gap-1.5 rounded-xl border py-4 text-sm transition ${
                        selected ? 'border-brand-500 bg-brand-500/15 text-brand-200' : 'border-line bg-surface text-soft hover:border-line-strong'
                      }`}
                    >
                      {selected && <Check className="absolute right-2 top-2 h-3.5 w-3.5 text-brand-300" />}
                      <span className="text-2xl">{s.emoji}</span>{s.plural}
                    </button>
                  )
                })}
              </div>
              {errorFor('acceptedPetTypes') && <p role="alert" className="mt-2 text-xs text-red-400">{errorFor('acceptedPetTypes')}</p>}
            </Card>

            <Card>
              <CardHeader title="Capacidad" description="¿Cuántas mascotas puedes atender al mismo tiempo?" />
              <div className="flex flex-wrap gap-2">
                {Array.from({ length: 10 }, (_, i) => i + 1).map(n => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => set('maxPets', n)}
                    aria-pressed={form.maxPets === n}
                    className={`h-11 w-11 rounded-xl border text-sm font-semibold transition ${
                      form.maxPets === n ? 'border-brand-500 bg-brand-600 text-white' : 'border-line bg-surface text-soft hover:border-line-strong'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </Card>
          </div>

          {/* Columna lateral: tarifa y publicación */}
          <div className="space-y-6 lg:sticky lg:top-6 lg:self-start">
            <Card>
              <CardHeader title="Tu tarifa" />
              <Input
                label="Precio por noche"
                required
                prefix="$"
                inputMode="numeric"
                value={form.pricePerNight ? Number(form.pricePerNight).toLocaleString('es-CO') : ''}
                onChange={e => set('pricePerNight', e.target.value.replace(/\D/g, '').slice(0, 7))}
                error={errorFor('pricePerNight')}
                placeholder="50.000"
                hint={`Entre ${formatCOP(PRICE_LIMITS.min)} y ${formatCOP(PRICE_LIMITS.max)}`}
              />
              {price >= PRICE_LIMITS.min && (
                <dl className="mt-4 space-y-2 rounded-xl bg-surface p-4 text-sm animate-fade-in">
                  <div className="flex justify-between text-soft"><dt>El dueño paga</dt><dd>{formatCOP(price)}</dd></div>
                  <div className="flex justify-between text-muted"><dt>Comisión ({PLATFORM_FEE_PERCENT * 100}%)</dt><dd>−{formatCOP(price - net)}</dd></div>
                  <div className="flex justify-between border-t border-line pt-2 font-semibold text-emerald-400"><dt>Recibes por noche</dt><dd>{formatCOP(net)}</dd></div>
                </dl>
              )}
            </Card>

            <Card>
              <div className="mb-4 flex items-center justify-between">
                <p className="text-sm font-semibold text-fg">Estado</p>
                {profile
                  ? <Badge tone={profile.isApproved ? 'success' : 'warning'} dot>{profile.isApproved ? 'Publicado' : 'En revisión'}</Badge>
                  : <Badge>Sin publicar</Badge>}
              </div>
              <Button type="submit" size="lg" fullWidth loading={saving} disabled={profile && !isDirty} leftIcon={profile ? Save : Rocket}>
                {saving ? 'Guardando...' : profile ? 'Guardar cambios' : 'Publicar mi perfil'}
              </Button>
              {profile && isDirty && !saving && (
                <button type="button" onClick={() => { setForm(initial); setSubmitted(false); setServerErrors({}) }}
                  className="mt-3 w-full text-center text-xs text-muted hover:text-soft">
                  Descartar cambios
                </button>
              )}
              {profile && !isDirty && <p className="mt-3 text-center text-xs text-muted">No hay cambios por guardar</p>}
            </Card>
          </div>
        </form>
      )}
    </AppLayout>
  )
}

export default CaregiverProfile
