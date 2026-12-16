import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Camera, Trash2, User, Mail, Lock, ImageIcon, ShieldCheck, ShieldAlert } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import AppLayout, { PageHeader } from '../components/layout/AppLayout'
import { Alert, Avatar, Button, Card, CardHeader, Input, PasswordInput, PasswordStrength, Skeleton } from '../components/ui'
import { getMe, getMyStrikes, updateMe } from '../services/users.service'
import { ROLE_LABEL, STRIKE_LIMIT, STRIKE_MONTHS } from '../constants'
import { validateConfirm, validateEmail, validateFullName, validatePassword, validatePhone } from '../utils/validators'
import { formatDate, getErrorMessage, memberSince } from '../utils/format'
import { IMAGE_ACCEPT, checkImageFile, resizeImage } from '../utils/image'
import FlagCO from '../components/FlagCO'

const TABS = [
  { id: 'perfil', label: 'Foto de perfil', icon: ImageIcon },
  { id: 'personal', label: 'Datos personales', icon: User },
  { id: 'email', label: 'Correo electrónico', icon: Mail },
  { id: 'password', label: 'Contraseña', icon: Lock },
  { id: 'conducta', label: 'Conducta', icon: ShieldAlert, roles: ['OWNER', 'CAREGIVER'] },
]

const stripPrefix = (phone) => (phone || '').replace(/^\+57/, '')

const AvatarSection = ({ me }) => {
  const { avatar, uploadAvatar, removeAvatar } = useAuth()
  const toast = useToast()
  const fileRef = useRef(null)
  const [processing, setProcessing] = useState(false)
  const [removing, setRemoving] = useState(false)

  const handleFile = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const invalid = checkImageFile(file)
    if (invalid) { toast.error(invalid); return }
    setProcessing(true)
    try {
      await uploadAvatar(await resizeImage(file))
      toast.success('Foto de perfil actualizada')
    } catch (err) {
      toast.error(getErrorMessage(err, 'No se pudo subir la foto'))
    } finally {
      setProcessing(false)
    }
  }

  const remove = async () => {
    setRemoving(true)
    try {
      await removeAvatar()
      toast.success('Foto de perfil eliminada')
    } catch (err) {
      toast.error(getErrorMessage(err, 'No se pudo eliminar la foto'))
    } finally {
      setRemoving(false)
    }
  }

  return (
    <Card>
      <CardHeader title="Foto de perfil" description="La verán los dueños y cuidadores con los que interactúes. Una foto clara genera más confianza." />
      <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center">
        <div className="relative">
          <Avatar name={me.fullName} src={avatar} size="xl" />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="absolute -bottom-1 -right-1 flex h-9 w-9 items-center justify-center rounded-full border-4 border-card bg-brand-600 text-white transition hover:bg-brand-500"
            aria-label="Cambiar foto"
          >
            <Camera className="h-4 w-4" />
          </button>
        </div>
        <div>
          <p className="font-semibold text-fg">{me.fullName}</p>
          <p className="text-sm text-muted">{ROLE_LABEL[me.role]} · Miembro desde {memberSince(me.createdAt)}</p>
          <p className="mt-1 text-xs text-muted">JPG, PNG o WEBP · Se recorta en cuadrado</p>
        </div>
      </div>
      <input ref={fileRef} type="file" accept={IMAGE_ACCEPT} className="hidden" onChange={handleFile} />
      <div className="mt-6 flex flex-wrap gap-3">
        <Button leftIcon={Camera} loading={processing} disabled={removing} onClick={() => fileRef.current?.click()}>
          {avatar ? 'Cambiar foto' : 'Subir foto'}
        </Button>
        {avatar && <Button variant="danger-ghost" leftIcon={Trash2} loading={removing} disabled={processing} onClick={remove}>Eliminar foto</Button>}
      </div>
    </Card>
  )
}

const PersonalSection = ({ me, onSaved }) => {
  const { updateUser } = useAuth()
  const toast = useToast()
  const initial = { fullName: me.fullName || '', phone: stripPrefix(me.phone) }
  const [form, setForm] = useState(initial)
  const [submitted, setSubmitted] = useState(false)
  const [serverError, setServerError] = useState('')
  const [saving, setSaving] = useState(false)

  const errors = { fullName: validateFullName(form.fullName), phone: validatePhone(form.phone, { required: false }) }
  const dirty = form.fullName.trim() !== initial.fullName || form.phone !== initial.phone

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSubmitted(true)
    if (errors.fullName || errors.phone) return
    setSaving(true)
    setServerError('')
    try {
      const updated = await updateMe({ fullName: form.fullName.trim().replace(/\s+/g, ' '), phone: form.phone ? `+57${form.phone}` : '' })
      updateUser({ fullName: updated.fullName, phone: updated.phone })
      onSaved(updated)
      setSubmitted(false)
      toast.success('Datos personales actualizados')
    } catch (err) {
      setServerError(getErrorMessage(err, 'No se pudieron guardar los cambios'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card as="form" onSubmit={handleSubmit} noValidate>
      <CardHeader title="Datos personales" description="Tu nombre es visible para otros usuarios. El teléfono solo se comparte en reservas confirmadas." />
      {serverError && <Alert className="mb-5">{serverError}</Alert>}
      <div className="space-y-5">
        <Input
          label="Nombre completo"
          required
          icon={User}
          value={form.fullName}
          onChange={e => setForm(f => ({ ...f, fullName: e.target.value }))}
          error={submitted && errors.fullName}
          maxLength={80}
          autoComplete="name"
        />
        <Input
          label="Teléfono celular"
          type="tel"
          inputMode="numeric"
          prefix={<span className="flex items-center gap-1.5"><FlagCO />+57</span>}
          value={form.phone}
          onChange={e => setForm(f => ({ ...f, phone: e.target.value.replace(/\D/g, '').slice(0, 10) }))}
          error={(submitted || form.phone.length === 10) && errors.phone}
          placeholder="300 123 4567"
          autoComplete="tel-national"
        />
      </div>
      <div className="mt-6 flex justify-end gap-3">
        {dirty && <Button variant="ghost" onClick={() => { setForm(initial); setSubmitted(false) }} disabled={saving}>Descartar</Button>}
        <Button type="submit" loading={saving} disabled={!dirty}>Guardar cambios</Button>
      </div>
    </Card>
  )
}

const EmailSection = ({ me, onSaved }) => {
  const { updateUser } = useAuth()
  const toast = useToast()
  const [form, setForm] = useState({ email: '', currentPassword: '' })
  const [submitted, setSubmitted] = useState(false)
  const [serverError, setServerError] = useState('')
  const [saving, setSaving] = useState(false)

  const sameAsCurrent = form.email.trim().toLowerCase() === me.email.toLowerCase()
  const errors = {
    email: validateEmail(form.email) || (sameAsCurrent ? 'Es el mismo correo que ya tienes' : null),
    currentPassword: form.currentPassword ? null : 'Ingresa tu contraseña actual',
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSubmitted(true)
    if (errors.email || errors.currentPassword) return
    setSaving(true)
    setServerError('')
    try {
      const updated = await updateMe({ email: form.email.trim().toLowerCase(), currentPassword: form.currentPassword })
      updateUser({ email: updated.email, isVerified: updated.isVerified })
      onSaved(updated)
      setForm({ email: '', currentPassword: '' })
      setSubmitted(false)
      toast.success('Correo actualizado. Te enviamos un enlace para confirmarlo.')
    } catch (err) {
      const message = getErrorMessage(err, 'No se pudo actualizar el correo')
      setServerError(message)
      // Solo se pide de nuevo la contraseña si el problema era ella (no si el correo ya está en uso)
      if (/contraseña/i.test(message)) setForm(f => ({ ...f, currentPassword: '' }))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card as="form" onSubmit={handleSubmit} noValidate>
      <CardHeader title="Correo electrónico" description="Es el correo con el que inicias sesión." />
      <div className="mb-5 flex items-center gap-3 rounded-xl bg-surface px-4 py-3">
        <Mail className="h-4 w-4 text-muted" />
        <div>
          <p className="text-xs text-muted">Correo actual</p>
          <p className="text-sm font-medium text-fg">{me.email}</p>
        </div>
      </div>
      {serverError && <Alert className="mb-5">{serverError}</Alert>}
      <div className="space-y-5">
        <Input
          label="Nuevo correo"
          required
          type="email"
          icon={Mail}
          value={form.email}
          onChange={e => { setForm(f => ({ ...f, email: e.target.value })); setServerError('') }}
          error={submitted && errors.email}
          placeholder="nuevo@correo.com"
          autoComplete="email"
        />
        <PasswordInput
          label="Contraseña actual"
          required
          icon={Lock}
          value={form.currentPassword}
          onChange={e => { setForm(f => ({ ...f, currentPassword: e.target.value })); setServerError('') }}
          error={submitted && errors.currentPassword}
          hint="Por seguridad, confirma que eres tú."
          autoComplete="current-password"
        />
      </div>
      <div className="mt-6 flex justify-end">
        <Button type="submit" loading={saving} disabled={!form.email}>Actualizar correo</Button>
      </div>
    </Card>
  )
}

const PasswordSection = () => {
  const toast = useToast()
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' })
  const [submitted, setSubmitted] = useState(false)
  const [serverError, setServerError] = useState('')
  const [saving, setSaving] = useState(false)

  const errors = {
    currentPassword: form.currentPassword ? null : 'Ingresa tu contraseña actual',
    newPassword: validatePassword(form.newPassword)
      || (form.newPassword && form.newPassword === form.currentPassword ? 'La nueva contraseña debe ser diferente a la actual' : null),
    confirmPassword: validateConfirm(form.newPassword, form.confirmPassword),
  }

  const set = (field) => (e) => { setForm(f => ({ ...f, [field]: e.target.value })); setServerError('') }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSubmitted(true)
    if (Object.values(errors).some(Boolean)) return
    setSaving(true)
    setServerError('')
    try {
      await updateMe({ currentPassword: form.currentPassword, newPassword: form.newPassword })
      setForm({ currentPassword: '', newPassword: '', confirmPassword: '' })
      setSubmitted(false)
      toast.success('Contraseña actualizada correctamente')
    } catch (err) {
      setServerError(getErrorMessage(err, 'No se pudo cambiar la contraseña'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card as="form" onSubmit={handleSubmit} noValidate>
      <CardHeader title="Cambiar contraseña" description="Usa una contraseña única que no uses en otros sitios." />
      {serverError && <Alert className="mb-5">{serverError}</Alert>}
      <div className="space-y-5">
        <PasswordInput
          label="Contraseña actual"
          required
          icon={Lock}
          value={form.currentPassword}
          onChange={set('currentPassword')}
          error={submitted && errors.currentPassword}
          autoComplete="current-password"
        />
        <div>
          <PasswordInput
            label="Nueva contraseña"
            required
            icon={Lock}
            value={form.newPassword}
            onChange={set('newPassword')}
            error={submitted && errors.newPassword}
            autoComplete="new-password"
            maxLength={72}
          />
          <PasswordStrength password={form.newPassword} />
        </div>
        <PasswordInput
          label="Confirmar nueva contraseña"
          required
          icon={Lock}
          value={form.confirmPassword}
          onChange={set('confirmPassword')}
          error={(submitted || form.confirmPassword) && errors.confirmPassword}
          success={!!form.confirmPassword && !errors.confirmPassword}
          hint={form.confirmPassword && !errors.confirmPassword ? '✓ Las contraseñas coinciden' : null}
          autoComplete="new-password"
          maxLength={72}
        />
      </div>
      <div className="mt-6 flex items-center justify-between gap-4">
        <p className="hidden sm:flex items-center gap-2 text-xs text-muted"><ShieldCheck className="h-4 w-4" />Se cerrarán tus otras sesiones</p>
        <Button type="submit" loading={saving} disabled={!form.currentPassword || !form.newPassword}>Cambiar contraseña</Button>
      </div>
    </Card>
  )
}

// Faltas de conducta vigentes que confirmó PetStay al revisar reportes ("1 de 3")
const ConductSection = () => {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    getMyStrikes().then(setData).catch(err => setError(getErrorMessage(err, 'No pudimos cargar tus faltas')))
  }, [])
  return (
    <Card>
      <CardHeader title="Faltas de conducta" description={`PetStay registra una falta cuando confirma, al revisar un reporte, que no se respetaron las normas. Cada una caduca a los ${STRIKE_MONTHS} meses; con ${STRIKE_LIMIT} vigentes la cuenta se bloquea automáticamente.`} />
      {error ? <Alert>{error}</Alert> : !data ? <Skeleton className="h-24" /> : (
        <>
          <div className="flex items-center gap-4 rounded-xl border border-line bg-tint/5 px-4 py-3">
            <div className="flex gap-1.5" aria-hidden="true">
              {Array.from({ length: data.limit }, (_, i) => (
                <span key={i} className={`h-3 w-8 rounded-full ${i < data.count ? 'bg-red-500' : 'bg-line'}`} />
              ))}
            </div>
            <p className="text-sm font-semibold text-fg">{data.count} de {data.limit} faltas vigentes</p>
          </div>
          {data.count === 0 ? (
            <p className="mt-4 flex items-center gap-2 text-sm text-emerald-300"><ShieldCheck className="h-4 w-4" /> No tienes faltas. ¡Gracias por cuidar la comunidad!</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {data.strikes.map(s => (
                <li key={s.id} className="rounded-xl border border-red-500/20 bg-red-500/5 px-4 py-3 text-sm">
                  <p className="text-fg">{s.note}</p>
                  <p className="mt-1 text-xs text-muted">
                    {s.report?.booking?.pet?.name && `Reserva de ${s.report.booking.pet.name} · `}Registrada el {formatDate(s.createdAt)} · caduca el {formatDate(s.expiresAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
          {data.count === data.limit - 1 && <Alert tone="warning" className="mt-4">Una falta más bloqueará tu cuenta automáticamente.</Alert>}
        </>
      )}
    </Card>
  )
}

const Settings = () => {
  const [searchParams, setSearchParams] = useSearchParams()
  const [me, setMe] = useState(null)
  const [loadError, setLoadError] = useState('')

  const { user } = useAuth()
  const tabs = TABS.filter(t => !t.roles || t.roles.includes(user?.role))
  const tab = tabs.some(t => t.id === searchParams.get('tab')) ? searchParams.get('tab') : 'perfil'

  useEffect(() => {
    getMe().then(setMe).catch(err => setLoadError(getErrorMessage(err, 'No pudimos cargar tu cuenta')))
  }, [])

  const merge = (changes) => setMe(m => ({ ...m, ...changes }))

  return (
    <AppLayout>
      <PageHeader title="Configuración" description="Administra tu cuenta, seguridad y preferencias." />

      <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
        <nav className="-mx-4 flex gap-1 overflow-x-auto px-4 lg:mx-0 lg:flex-col lg:px-0" aria-label="Secciones de configuración">
          {tabs.map(({ id, label, icon: Icon }) => {
            const active = tab === id
            return (
              <button
                key={id}
                onClick={() => setSearchParams(id === 'perfil' ? {} : { tab: id }, { replace: true })}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-shrink-0 items-center gap-3 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active ? 'bg-brand-600/15 text-fg' : 'text-soft hover:bg-tint/5 hover:text-fg'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-brand-400' : 'text-muted'}`} />{label}
              </button>
            )
          })}
        </nav>

        <div className="max-w-2xl">
          {loadError ? (
            <Alert>{loadError}</Alert>
          ) : !me ? (
            <Skeleton className="h-72" />
          ) : (
            <>
              {tab === 'perfil' && <AvatarSection me={me} />}
              {tab === 'personal' && <PersonalSection key={me.fullName + me.phone} me={me} onSaved={merge} />}
              {tab === 'email' && <EmailSection me={me} onSaved={merge} />}
              {tab === 'password' && <PasswordSection />}
              {tab === 'conducta' && <ConductSection />}
            </>
          )}
        </div>
      </div>
    </AppLayout>
  )
}

export default Settings
