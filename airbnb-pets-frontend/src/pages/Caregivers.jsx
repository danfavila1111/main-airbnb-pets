import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { MapPin, PawPrint, X, Star, ArrowUpDown, RefreshCw } from 'lucide-react'
import { AdaptiveLayout } from '../components/layout/PublicLayout'
import { PageHeader } from '../components/layout/AppLayout'
import { Alert, Avatar, Badge, Button, EmptyState, Select, Skeleton } from '../components/ui'
import { getCaregivers } from '../services/caregivers.service'
import { LOCALITIES_SORTED, SPECIES, SPECIES_MAP } from '../constants'
import { formatCOP, getErrorMessage, locationLabel, plural } from '../utils/format'

const SORTS = {
  rating: { label: 'Mejor calificados', fn: (a, b) => b.ratingAvg - a.ratingAvg },
  priceAsc: { label: 'Menor precio', fn: (a, b) => a.pricePerNight - b.pricePerNight },
  priceDesc: { label: 'Mayor precio', fn: (a, b) => b.pricePerNight - a.pricePerNight },
}

const CaregiverCard = ({ c }) => (
  <Link
    to={`/caregivers/${c.id}`}
    className="group flex flex-col rounded-2xl border border-line bg-card p-5 transition hover:-translate-y-0.5 hover:border-brand-500/40 hover:shadow-card"
  >
    <div className="flex items-start gap-3">
      <Avatar name={c.user?.fullName} src={c.user?.avatarUrl} size="lg" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold text-fg group-hover:text-brand-300 transition">{c.user?.fullName}</p>
        <p className="mt-0.5 flex items-center gap-1 text-xs text-muted">
          <MapPin className="h-3.5 w-3.5" /> {locationLabel(c)}
        </p>
        <div className="mt-1.5 flex items-center gap-1 text-xs">
          {c.ratingAvg > 0 ? (
            <>
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
              <span className="font-semibold text-fg">{c.ratingAvg.toFixed(1)}</span>
            </>
          ) : (
            <Badge tone="brand">Nuevo</Badge>
          )}
        </div>
      </div>
    </div>

    {c.bio && <p className="mt-4 line-clamp-2 text-sm text-soft">{c.bio}</p>}

    <div className="mt-4 flex flex-wrap gap-1.5">
      {(c.acceptedPetTypes || []).map(t => (
        <span key={t} className="rounded-lg bg-surface px-2 py-1 text-xs text-soft">
          {SPECIES_MAP[t]?.emoji} {SPECIES_MAP[t]?.plural}
        </span>
      ))}
    </div>

    <div className="mt-auto flex items-end justify-between border-t border-line pt-4 mt-5">
      <div>
        <p className="text-lg font-bold text-fg">{formatCOP(c.pricePerNight)}</p>
        <p className="text-xs text-muted">por noche</p>
      </div>
      <span className="text-right text-xs text-muted">
        Hasta {plural(c.maxPets, 'mascota')}
        {c._count?.photos > 0 && <span className="mt-0.5 block">📷 {plural(c._count.photos, 'foto')} de su espacio</span>}
      </span>
    </div>
  </Link>
)

const Caregivers = () => {
  const [searchParams, setSearchParams] = useSearchParams()
  const [caregivers, setCaregivers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const filters = {
    locality: searchParams.get('locality') || '',
    petType: searchParams.get('petType') || '',
  }
  const sort = SORTS[searchParams.get('sort')] ? searchParams.get('sort') : 'rating'

  const setParam = (key, value) => {
    const next = new URLSearchParams(searchParams)
    if (value) next.set(key, value)
    else next.delete(key)
    setSearchParams(next, { replace: true })
  }

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError('')
    getCaregivers(filters)
      .then(data => { if (!cancelled) setCaregivers(data) })
      .catch(err => { if (!cancelled) setError(getErrorMessage(err, 'No pudimos cargar los cuidadores')) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.locality, filters.petType, reloadKey])

  const sorted = useMemo(() => [...caregivers].sort(SORTS[sort].fn), [caregivers, sort])
  const hasFilters = filters.locality || filters.petType

  return (
    <AdaptiveLayout>
      <PageHeader
        title="Cuidadores en Bogotá"
        description={loading ? 'Buscando cuidadores...' : `${plural(sorted.length, 'cuidador encontrado', 'cuidadores encontrados')}${filters.locality ? ` en ${filters.locality}` : ''}`}
      />

      {/* Filtros */}
      <div className="mb-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto]">
        <Select icon={MapPin} value={filters.locality} onChange={e => setParam('locality', e.target.value)} aria-label="Localidad">
          <option value="">Todas las localidades</option>
          {LOCALITIES_SORTED.map(l => <option key={l} value={l}>{l}</option>)}
        </Select>
        <Select icon={PawPrint} value={filters.petType} onChange={e => setParam('petType', e.target.value)} aria-label="Tipo de mascota">
          <option value="">Todas las mascotas</option>
          {SPECIES.map(s => <option key={s.value} value={s.value}>{s.emoji} {s.plural}</option>)}
        </Select>
        <Select icon={ArrowUpDown} value={sort} onChange={e => setParam('sort', e.target.value === 'rating' ? '' : e.target.value)} aria-label="Ordenar">
          {Object.entries(SORTS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
        </Select>
        {hasFilters && (
          <Button variant="ghost" leftIcon={X} onClick={() => setSearchParams({}, { replace: true })} className="h-11">
            Limpiar
          </Button>
        )}
      </div>

      {error ? (
        <Alert title="Algo salió mal">
          <p>{error}</p>
          <Button variant="secondary" size="sm" className="mt-3" leftIcon={RefreshCw} onClick={() => setReloadKey(k => k + 1)}>Reintentar</Button>
        </Alert>
      ) : loading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[...Array(6)].map((_, i) => <Skeleton key={i} className="h-64" />)}
        </div>
      ) : sorted.length === 0 ? (
        <EmptyState
          icon="🔍"
          title="No encontramos cuidadores"
          description={hasFilters ? 'Prueba con otra localidad o tipo de mascota.' : 'Todavía no hay cuidadores publicados. ¡Vuelve pronto!'}
          action={hasFilters && <Button variant="secondary" onClick={() => setSearchParams({}, { replace: true })}>Quitar filtros</Button>}
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {sorted.map(c => <CaregiverCard key={c.id} c={c} />)}
        </div>
      )}
    </AdaptiveLayout>
  )
}

export default Caregivers
