import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Search, RefreshCw, UserX, UserCheck, ShieldAlert } from 'lucide-react'
import AppLayout, { PageHeader } from '../../components/layout/AppLayout'
import { Alert, Avatar, Badge, Button, Card, ConfirmDialog, EmptyState, Input, Select, Skeleton } from '../../components/ui'
import { useToast } from '../../context/ToastContext'
import { getAdminUsers, setUserActive } from '../../services/admin.service'
import { ROLE_LABEL, STRIKE_LIMIT, reviewStatus } from '../../constants'
import StrikesModal from '../../components/admin/StrikesModal'
import { formatDate, getErrorMessage, plural } from '../../utils/format'

const ROLE_TONE = { OWNER: 'brand', CAREGIVER: 'info', ADMIN: 'warning' }
const REVIEW_BADGE = {
  approved: null,
  draft: { tone: 'neutral', label: 'Solicitud sin enviar' },
  pending: { tone: 'warning', label: 'En revisión' },
  rejected: { tone: 'danger', label: 'Rechazado' },
  suspended: { tone: 'danger', label: 'Suspendido' },
}

const activity = (u) => {
  if (u.role === 'OWNER') return `${plural(u._count.pets, 'mascota')} · ${plural(u._count.bookingsAsOwner, 'reserva')}`
  if (u.role === 'CAREGIVER') return u.caregiverProfile ? plural(u._count.bookingsAsCaregiver, 'reserva') : 'Sin perfil de cuidador'
  return null
}

const AdminUsers = () => {
  const toast = useToast()
  const [searchParams, setSearchParams] = useSearchParams()
  const role = ['OWNER', 'CAREGIVER', 'ADMIN'].includes(searchParams.get('role')) ? searchParams.get('role') : ''
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')

  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [strikesUser, setStrikesUser] = useState(null)
  const [target, setTarget] = useState(null)
  const [saving, setSaving] = useState(false)
  const requestRef = useRef(0)

  // Buscar mientras se escribe, sin una petición por tecla
  useEffect(() => {
    const t = setTimeout(() => setQuery(search.trim()), 300)
    return () => clearTimeout(t)
  }, [search])

  const load = async () => {
    const id = ++requestRef.current
    setLoading(true)
    setError('')
    try {
      const data = await getAdminUsers({ search: query || undefined, role: role || undefined })
      if (id === requestRef.current) setUsers(data)
    } catch (err) {
      if (id === requestRef.current) setError(getErrorMessage(err, 'No pudimos cargar los usuarios'))
    } finally {
      if (id === requestRef.current) setLoading(false)
    }
  }

  useEffect(() => { load() }, [query, role])

  const setRole = (value) => setSearchParams(value ? { role: value } : {}, { replace: true })

  const handleToggle = async () => {
    const next = !target.isActive
    setSaving(true)
    try {
      await setUserActive(target.id, next)
      setUsers(list => list.map(u => u.id === target.id ? { ...u, isActive: next } : u))
      toast.success(next ? `${target.fullName} puede volver a entrar` : `Cuenta de ${target.fullName} desactivada`)
      setTarget(null)
    } catch (err) {
      toast.error(getErrorMessage(err, 'No se pudo cambiar el estado de la cuenta'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <AppLayout>
      <PageHeader title="Usuarios" description="Busca cuentas y desactiva las que no deban usar la plataforma." />

      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_220px]">
        <Input
          icon={Search}
          placeholder="Buscar por nombre o correo"
          value={search}
          onChange={e => setSearch(e.target.value)}
          aria-label="Buscar usuarios"
        />
        <Select value={role} onChange={e => setRole(e.target.value)} aria-label="Filtrar por rol">
          <option value="">Todos los roles</option>
          <option value="OWNER">Dueños de mascotas</option>
          <option value="CAREGIVER">Cuidadores</option>
          <option value="ADMIN">Administradores</option>
        </Select>
      </div>

      {error ? (
        <Alert title="Algo salió mal">
          <p>{error}</p>
          <Button variant="secondary" size="sm" className="mt-3" leftIcon={RefreshCw} onClick={load}>Reintentar</Button>
        </Alert>
      ) : loading && users.length === 0 ? (
        <div className="space-y-3">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-20" />)}</div>
      ) : users.length === 0 ? (
        <EmptyState icon="🔎" title="Sin resultados" description={query ? `Ningún usuario coincide con "${query}".` : 'No hay usuarios con ese rol.'} />
      ) : (
        <Card padded={false} className={`divide-y divide-line overflow-hidden transition-opacity ${loading ? 'opacity-60' : ''}`}>
          {users.map(u => {
            const review = u.role === 'CAREGIVER' && u.caregiverProfile ? REVIEW_BADGE[reviewStatus(u.caregiverProfile)] : null
            return (
              <div key={u.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:px-5">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <Avatar name={u.fullName} src={u.avatarUrl} />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className={`truncate font-semibold ${u.isActive ? 'text-fg' : 'text-muted line-through'}`}>{u.fullName}</p>
                      <Badge tone={ROLE_TONE[u.role]}>{ROLE_LABEL[u.role]}</Badge>
                      {review && <Badge tone={review.tone}>{review.label}</Badge>}
                      {!u.isActive && <Badge tone="danger" dot>Desactivada</Badge>}
                      {u.activeStrikes > 0 && <Badge tone="warning">{u.activeStrikes} de {STRIKE_LIMIT} faltas</Badge>}
                    </div>
                    <p className="truncate text-sm text-muted">{u.email}{u.phone ? ` · ${u.phone}` : ''}</p>
                    <p className="text-xs text-muted">
                      Desde {formatDate(u.createdAt)}{activity(u) ? ` · ${activity(u)}` : ''}
                    </p>
                  </div>
                </div>
                {u.role !== 'ADMIN' && (
                  <div className="flex gap-2 self-start sm:self-center">
                  <Button size="sm" variant="ghost" leftIcon={ShieldAlert} onClick={() => setStrikesUser({ ...u, suspended: !!u.caregiverProfile?.suspendedAt })}>
                    Faltas
                  </Button>
                  <Button
                    size="sm"
                    variant={u.isActive ? 'danger-ghost' : 'secondary'}
                    leftIcon={u.isActive ? UserX : UserCheck}
                    onClick={() => setTarget(u)}
                  >
                    {u.isActive ? 'Desactivar' : 'Reactivar'}
                  </Button>
                  </div>
                )}
              </div>
            )
          })}
        </Card>
      )}
      {users.length === 200 && <p className="mt-3 text-center text-xs text-muted">Se muestran los 200 más recientes; usa la búsqueda para encontrar otros.</p>}

      <ConfirmDialog
        open={!!target}
        onClose={() => setTarget(null)}
        onConfirm={handleToggle}
        loading={saving}
        tone={target?.isActive ? 'danger' : 'primary'}
        title={target?.isActive ? `¿Desactivar a ${target?.fullName}?` : `¿Reactivar a ${target?.fullName}?`}
        description={target?.isActive
          ? 'No podrá iniciar sesión y se cerrarán sus sesiones abiertas. Sus reservas actuales no se cancelan.'
          : 'Podrá volver a iniciar sesión con su correo y contraseña.'}
        confirmLabel={target?.isActive ? 'Desactivar cuenta' : 'Reactivar cuenta'}
      />
      <StrikesModal user={strikesUser} onClose={() => setStrikesUser(null)} onChanged={load} />
    </AppLayout>
  )
}

export default AdminUsers
