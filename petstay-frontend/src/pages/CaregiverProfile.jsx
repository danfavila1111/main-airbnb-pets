import { useEffect, useMemo, useState } from 'react'
import { AlertCircle, Check, CheckCircle2, Circle, ExternalLink, IdCard, Lock, MapPin, Save, Send, RefreshCw } from 'lucide-react'
import { useToast } from '../context/ToastContext'
import { useSocketEvent } from '../context/SocketContext'
import { useAuth } from '../context/AuthContext'
import GalleryEditor from '../components/GalleryEditor'
import AvailabilityEditor from '../components/AvailabilityEditor'
import DocumentsEditor from '../components/DocumentsEditor'
import AppLayout, { PageHeader } from '../components/layout/AppLayout'
import { Alert, Badge, Button, Card, CardHeader, Input, Select, Skeleton, Textarea } from '../components/ui'
import { getMe } from '../services/users.service'
import { createCaregiverProfile, submitCaregiverProfile, updateCaregiverProfile } from '../services/caregivers.service'
import { CAREGIVER_DOCUMENTS, ID_DOCUMENT_LABEL, ID_DOCUMENT_TYPES, LOCALITIES, LOCALITIES_SORTED, PLATFORM_FEE_PERCENT, PRICE_LIMITS, REJECTION_ISSUE_LABEL, SERVICE_CITY, SPECIES, needsReupload, reviewStatus } from '../constants'
import { formatCOP, formatDate, getErrorMessage, getFieldErrors } from '../utils/format'
import { validatePhone } from '../utils/validators'
import FlagCO from '../components/FlagCO'

const STATUS_BADGE = {
  draft: { tone: 'neutral', label: 'Borrador' },
  approved: { tone: 'success', label: 'Publicado' },
  pending: { tone: 'warning', label: 'En revisión' },
  rejected: { tone: 'danger', label: 'Rechazado' },
  suspended: { tone: 'danger', label: 'Suspendido' },
}

const EMPTY = {
  bio: '', locality: '', address: '', pricePerNight: '', maxPets: 1, acceptedPetTypes: [],
  phone: '', documentType: 'CC', documentNumber: '', experienceYears: '', experience: '',
}

const YEARS = Array.from({ length: 31 }, (_, i) => i)

// El teléfono viene de la cuenta (+57 y 10 dígitos); en el formulario van solo los dígitos
const fromProfile = (p, phone) => {
  return {
    phone: (phone || '').replace(/^\+57/, ''),
    documentType: p.documentType || 'CC',
    documentNumber: p.documentNumber || '',
    experienceYears: p.experienceYears == null ? '' : String(p.experienceYears),
    experience: p.experience || '',
    bio: p.bio || '',
    // Perfiles antiguos pueden no tener localidad (o una que ya no es válida)
    locality: LOCALITIES.includes(p.locality) ? p.locality : '',
    address: p.address || '',
    pricePerNight: p.pricePerNight ? String(Math.round(p.pricePerNight)) : '',
    maxPets: p.maxPets || 1,
    acceptedPetTypes: p.acceptedPetTypes || [],
  }
}

const normalizeDocument = (value) => value.replace(/[\s.-]/g, '').toUpperCase()

// identityEditable: el documento solo se pide (y se envía) mientras se puede cambiar
const validateProfile = (f, identityEditable) => {
  const errors = {}
  const phoneError = validatePhone(f.phone)
  if (phoneError) errors.phone = phoneError
  if (identityEditable) {
    const doc = normalizeDocument(f.documentNumber)
    if (!doc) errors.documentNumber = 'Ingresa el número de tu documento'
    else if (f.documentType === 'CC' && !/^\d{6,10}$/.test(doc)) errors.documentNumber = 'La cédula de ciudadanía debe tener entre 6 y 10 dígitos'
    else if (!/^[A-Z0-9]{5,15}$/.test(doc)) errors.documentNumber = 'Debe tener entre 5 y 15 letras o números'
  }
  if (f.experienceYears === '') errors.experienceYears = 'Indica tus años de experiencia'
  const experience = f.experience.trim()
  if (experience.length < 30) errors.experience = `Describe tu experiencia en al menos 30 caracteres (faltan ${30 - experience.length})`
  const bio = f.bio.trim()
  if (bio.length < 20) errors.bio = `La biografía debe tener al menos 20 caracteres (faltan ${20 - bio.length})`
  if (!f.locality) errors.locality = 'Selecciona tu localidad'
  const price = Number(f.pricePerNight)
  if (!f.pricePerNight) errors.pricePerNight = 'Define tu tarifa por noche'
  else if (price < PRICE_LIMITS.min) errors.pricePerNight = `La tarifa mínima es ${formatCOP(PRICE_LIMITS.min)}`
  else if (price > PRICE_LIMITS.max) errors.pricePerNight = `La tarifa máxima es ${formatCOP(PRICE_LIMITS.max)}`
  if (f.acceptedPetTypes.length === 0) errors.acceptedPetTypes = 'Selecciona al menos un tipo de mascota'
  return errors
}

const toPayload = (f, identityEditable) => ({
  phone: `+57${f.phone}`,
  ...(identityEditable && { documentType: f.documentType, documentNumber: normalizeDocument(f.documentNumber) }),
  experienceYears: Number(f.experienceYears),
  experience: f.experience.trim(),
  bio: f.bio.trim(),
  locality: f.locality,
  address: f.address.trim(),
  pricePerNight: Number(f.pricePerNight),
  maxPets: f.maxPets,
  acceptedPetTypes: f.acceptedPetTypes,
})

// Aviso dentro de una sección que el admin marcó al rechazar
const FlagNote = ({ show, children }) => show && (
  <p className="mb-4 flex items-start gap-2 rounded-xl border border-red-500/20 bg-red-500/5 px-3 py-2 text-sm text-red-300">
    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
    <span><span className="font-semibold">El equipo pidió revisar esto.</span> {children}</span>
  </p>
)

const CaregiverProfile = () => {
  const toast = useToast()
  const { user, updateUser } = useAuth()
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [profile, setProfile] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [initial, setInitial] = useState(EMPTY)
  const [submitted, setSubmitted] = useState(false)
  const [serverErrors, setServerErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [saving, setSaving] = useState(false)
  const [consent, setConsent] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')

  const load = async () => {
    setLoading(true)
    setLoadError('')
    try {
      const me = await getMe()
      if (me.caregiverProfile) {
        const values = fromProfile(me.caregiverProfile, me.phone)
        setProfile(me.caregiverProfile)
        setForm(values)
        setInitial(values)
      } else {
        const values = { ...EMPTY, phone: (me.phone || '').replace(/^\+57/, '') }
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

  // El administrador aprobó o rechazó el perfil: actualizar el estado sin tocar lo que se está editando
  useSocketEvent('caregiver_review', () => {
    getMe().then(me => me.caregiverProfile && setProfile(me.caregiverProfile)).catch(() => {})
  })

  const status = reviewStatus(profile)
  // Requisitos que el admin marcó al rechazar (se resaltan en cada sección)
  const flaggedIssues = status === 'rejected' ? profile.rejectionIssues || [] : []
  const flagged = (key) => flaggedIssues.includes(key)
  // Borrador, rechazado o aún sin perfil: se pueden cambiar el documento de identidad y los archivos
  const identityEditable = !profile || status === 'draft' || status === 'rejected'
  const canSubmit = status === 'draft' || status === 'rejected'

  const errors = validateProfile(form, identityEditable)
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
      const payload = toPayload(form, identityEditable)
      const saved = profile
        ? await updateCaregiverProfile(payload)
        : await createCaregiverProfile(payload)
      const values = fromProfile(saved, payload.phone)
      setProfile(saved)
      setForm(values)
      setInitial(values)
      setSubmitted(false)
      updateUser({ phone: payload.phone })
      toast.success(!profile
        ? 'Borrador guardado. Ahora sube tus documentos para enviar tu solicitud.'
        : canSubmit ? 'Cambios guardados' : 'Perfil actualizado')
    } catch (err) {
      setServerErrors(getFieldErrors(err))
      setServerError(getErrorMessage(err, 'No se pudo guardar el perfil'))
    } finally {
      setSaving(false)
    }
  }

  // Mismos requisitos que exige el backend al enviar (caregiverRequirements.service.js).
  // Se miran los datos guardados, no lo que se está escribiendo.
  const uploaded = new Set((profile?.documents || []).map(d => d.type))
  const checklist = [
    { label: 'Datos del perfil guardados', done: !!profile && !isDirty },
    { label: 'Teléfono de contacto', done: !!initial.phone },
    { label: 'Documento de identidad', done: !!profile?.documentNumber },
    { label: 'Experiencia con mascotas', done: !!profile?.experience && profile?.experienceYears != null },
    ...CAREGIVER_DOCUMENTS.filter(d => d.required).map(d => ({ label: d.label, done: uploaded.has(d.type) })),
    // Documentos que el admin marcó al rechazar: deben subirse de nuevo
    ...CAREGIVER_DOCUMENTS.filter(d => profile?.rejectionIssues?.includes(d.type) && uploaded.has(d.type))
      .map(d => ({ label: `${d.label}: súbelo de nuevo`, done: !needsReupload(profile, d.type) })),
  ]
  const ready = checklist.every(i => i.done)

  const handleSubmitForReview = async () => {
    setSubmitting(true)
    setSubmitError('')
    try {
      setProfile(await submitCaregiverProfile(consent))
      setConsent(false)
      toast.success('¡Solicitud enviada! Un administrador la revisará pronto.')
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err) {
      setSubmitError(getErrorMessage(err, 'No se pudo enviar tu solicitud'))
    } finally {
      setSubmitting(false)
    }
  }

  const price = Number(form.pricePerNight) || 0
  const net = Math.round(price * (1 - PLATFORM_FEE_PERCENT))

  return (
    <AppLayout>
      <PageHeader
        title={profile ? 'Mi perfil de cuidador' : 'Crea tu perfil de cuidador'}
        description={profile ? 'Mantén tu información al día para atraer más dueños.' : 'Completa tus datos, sube tus documentos y envía tu solicitud. Un administrador la revisará antes de publicarte.'}
        action={status === 'approved' && (
          <Button to={`/caregivers/${profile.id}`} variant="secondary" leftIcon={ExternalLink}>Ver perfil público</Button>
        )}
      />

      {!loading && status === 'draft' && (
        <Alert tone="warning" title="Tu solicitud aún no se ha enviado" className="mb-6">
          Completa los requisitos de la lista y pulsa "Enviar a revisión". Hasta entonces no apareces en las búsquedas.
        </Alert>
      )}
      {!loading && status === 'pending' && (
        <Alert tone="info" title="Tu perfil está en revisión" className="mb-6">
          Un administrador lo revisará pronto. Mientras tanto no apareces en las búsquedas ni puedes recibir solicitudes.
        </Alert>
      )}
      {!loading && status === 'suspended' && (
        <Alert title="Tu perfil está suspendido" className="mb-6">
          <p><span className="font-semibold">Motivo:</span> {profile.suspensionReason}</p>
          <p className="mt-1">No apareces en las búsquedas ni puedes recibir solicitudes. Si tienes una mascota a tu cargo, termina ese cuidado como estaba acordado. Si crees que es un error, escríbenos respondiendo el correo que te enviamos.</p>
        </Alert>
      )}
      {!loading && status === 'rejected' && (
        <Alert title="Tu perfil fue rechazado" className="mb-6">
          <p><span className="font-semibold">Motivo:</span> {profile.rejectionReason}</p>
          {flaggedIssues.length > 0 && (
            <div className="mt-2">
              <p className="font-semibold">Revisa:</p>
              <ul className="mt-1 list-inside list-disc">
                {flaggedIssues.map(k => <li key={k}>{REJECTION_ISSUE_LABEL[k]}</li>)}
              </ul>
            </div>
          )}
          <p className="mt-2">Corrige lo necesario{flaggedIssues.some(k => CAREGIVER_DOCUMENTS.some(d => d.type === k)) ? ' (los documentos marcados debes subirlos de nuevo)' : ''} y pulsa "Enviar de nuevo a revisión".</p>
        </Alert>
      )}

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
              <FlagNote show={flagged('PROFILE')}>Revisa tu descripción, tus fotos y tu tarifa.</FlagNote>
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
              <CardHeader title="Experiencia con mascotas" description="El administrador la revisa y los dueños la ven en tu perfil." />
              <FlagNote show={flagged('EXPERIENCE')}>Cuéntanos con más detalle tu experiencia con mascotas.</FlagNote>
              <div className="space-y-4">
                <Select label="Años de experiencia" required value={form.experienceYears} onChange={e => set('experienceYears', e.target.value)} error={errorFor('experienceYears')} className="sm:max-w-xs">
                  <option value="">Selecciona</option>
                  {YEARS.map(n => <option key={n} value={n}>{n === 0 ? 'Menos de 1 año' : n === 30 ? '30 o más años' : `${n} año${n === 1 ? '' : 's'}`}</option>)}
                </Select>
                <Textarea
                  label="Cuéntanos tu experiencia"
                  required
                  value={form.experience}
                  onChange={e => set('experience', e.target.value)}
                  error={errorFor('experience')}
                  placeholder="Ej. He cuidado los perros de mis vecinos durante 3 años, tengo dos gatos propios y hice un curso de primeros auxilios veterinarios..."
                  rows={4}
                  maxLength={1000}
                />
              </div>
            </Card>

            <Card>
              <CardHeader
                title="Identificación y contacto"
                description="Privado: solo lo ve el equipo de PetStay para verificar quién eres."
                action={<Badge><Lock className="h-3 w-3" />Privado</Badge>}
              />
              <FlagNote show={flagged('IDENTITY')}>Revisa el tipo y el número de tu documento.</FlagNote>
              <FlagNote show={flagged('PHONE')}>Revisa tu teléfono de contacto.</FlagNote>
              {identityEditable ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Select label="Tipo de documento" required icon={IdCard} value={form.documentType} onChange={e => set('documentType', e.target.value)} error={errorFor('documentType')}>
                    {ID_DOCUMENT_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </Select>
                  <Input
                    label="Número de documento"
                    required
                    value={form.documentNumber}
                    onChange={e => set('documentNumber', e.target.value.slice(0, 20))}
                    error={errorFor('documentNumber')}
                    placeholder={form.documentType === 'CC' ? '1020304050' : 'Número del documento'}
                    inputMode={form.documentType === 'CC' ? 'numeric' : 'text'}
                    autoComplete="off"
                  />
                </div>
              ) : (
                <p className="rounded-xl bg-surface px-4 py-3 text-sm text-soft">
                  {ID_DOCUMENT_LABEL[profile.documentType] || 'Documento'} <span className="font-semibold text-fg">{profile.documentNumber || 'sin registrar'}</span>
                  <span className="mt-1 block text-xs text-muted">Ya fue enviado: solo se puede cambiar si tu solicitud es rechazada.</span>
                </p>
              )}
              <Input
                label="Teléfono celular"
                required
                type="tel"
                inputMode="numeric"
                prefix={<span className="flex items-center gap-1.5"><FlagCO />+57</span>}
                value={form.phone}
                onChange={e => set('phone', e.target.value.replace(/\D/g, '').slice(0, 10))}
                error={errorFor('phone')}
                placeholder="300 123 4567"
                autoComplete="tel-national"
                hint="Para contactarte durante la revisión. Los dueños lo ven cuando confirmas una reserva."
                className="mt-4 sm:max-w-xs"
              />
            </Card>

            <Card>
              <CardHeader
                title="Ubicación"
                description="Los dueños filtran por localidad. Solo mostramos tu localidad públicamente."
                action={<Badge tone="brand"><MapPin className="h-3 w-3" />{SERVICE_CITY}</Badge>}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <Select label="Localidad" required icon={MapPin} value={form.locality} onChange={e => set('locality', e.target.value)} error={errorFor('locality')}>
                  <option value="">Selecciona tu localidad</option>
                  {LOCALITIES_SORTED.map(l => <option key={l} value={l}>{l}</option>)}
                </Select>
                <Input
                  label="Barrio"
                  value={form.address}
                  onChange={e => set('address', e.target.value)}
                  error={errorFor('address')}
                  placeholder="Ej. Chapinero Alto"
                  hint="Opcional. No compartas tu dirección exacta."
                  maxLength={120}
                />
              </div>
              <p className="mt-4 text-xs text-muted">Por ahora PetStay solo opera en {SERVICE_CITY}.</p>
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
          {/* Fija al hacer scroll, salvo cuando muestra los requisitos (sería más alta que la pantalla) */}
          <div className={`space-y-6 lg:self-start ${!profile || canSubmit ? '' : 'lg:sticky lg:top-6'}`}>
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
                  ? <Badge tone={STATUS_BADGE[status].tone} dot>{STATUS_BADGE[status].label}</Badge>
                  : <Badge>Sin guardar</Badge>}
              </div>
              <Button type="submit" size="lg" fullWidth variant={profile && canSubmit ? 'secondary' : 'primary'} loading={saving} disabled={(profile && !isDirty) || (!profile && user?.isVerified === false)} leftIcon={Save}>
                {saving ? 'Guardando...' : !profile ? 'Guardar y continuar' : 'Guardar cambios'}
              </Button>
              {profile && isDirty && !saving && (
                <button type="button" onClick={() => { setForm(initial); setSubmitted(false); setServerErrors({}) }}
                  className="mt-3 w-full text-center text-xs text-muted hover:text-soft">
                  Descartar cambios
                </button>
              )}
              {profile && !isDirty && <p className="mt-3 text-center text-xs text-muted">No hay cambios por guardar</p>}
              {status === 'pending' && profile.submittedAt && (
                <p className="mt-3 text-center text-xs text-muted">Solicitud enviada el {formatDate(profile.submittedAt)}</p>
              )}
            </Card>

            {(!profile || canSubmit) && (
              <Card>
                <CardHeader title="Requisitos" description="Todos son obligatorios para enviar tu solicitud." />
                <ul className="space-y-2">
                  {checklist.map(item => (
                    <li key={item.label} className={`flex items-start gap-2 text-sm ${item.done ? 'text-soft' : 'text-muted'}`}>
                      {item.done
                        ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-label="Listo" />
                        : <Circle className="mt-0.5 h-4 w-4 shrink-0" aria-label="Pendiente" />}
                      {item.label}
                    </li>
                  ))}
                </ul>

                <label className="mt-5 flex cursor-pointer items-start gap-3 border-t border-line pt-4 text-xs leading-relaxed text-soft">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={e => { setConsent(e.target.checked); setSubmitError('') }}
                    disabled={!profile}
                    className="mt-0.5 h-4 w-4 flex-shrink-0 cursor-pointer rounded border-line bg-surface accent-brand-600"
                  />
                  <span>
                    Declaro que la información y los documentos son verdaderos y autorizo a PetStay a tratarlos para verificar mi identidad,
                    según la Ley 1581 de 2012. Solo los verá el equipo administrador y se borrarán automáticamente un tiempo después de la revisión.
                  </span>
                </label>

                {submitError && <Alert className="mt-4">{submitError}</Alert>}
                <Button
                  fullWidth
                  size="lg"
                  className="mt-4"
                  leftIcon={Send}
                  loading={submitting}
                  disabled={!ready || !consent || user?.isVerified === false}
                  onClick={handleSubmitForReview}
                >
                  {status === 'rejected' ? 'Enviar de nuevo a revisión' : 'Enviar a revisión'}
                </Button>
                {profile && isDirty && <p className="mt-3 text-center text-xs text-muted">Guarda tus cambios antes de enviar.</p>}
                {!profile && <p className="mt-3 text-center text-xs text-muted">Primero guarda tus datos para poder subir tus documentos.</p>}
              </Card>
            )}
          </div>
        </form>
      )}

      {!loading && !loadError && (
        <div className="mt-6 lg:w-2/3 lg:pr-4">
          {profile ? (
            <div className="space-y-6">
              <DocumentsEditor
                documents={profile.documents || []}
                editable={canSubmit}
                deleteAt={profile.documentsDeleteAt}
                purgedAt={profile.documentsPurgedAt}
                mustReupload={(type) => needsReupload(profile, type)}
                onChange={documents => setProfile(p => ({ ...p, documents, documentsPurgedAt: null }))}
              />
              <GalleryEditor photos={profile.photos || []} onChange={photos => setProfile(p => ({ ...p, photos }))} />
              <AvailabilityEditor />
            </div>
          ) : (
            <Alert tone="info">Después de guardar tus datos podrás subir tus documentos de verificación y fotos de tu espacio.</Alert>
          )}
        </div>
      )}
    </AppLayout>
  )
}

export default CaregiverProfile
