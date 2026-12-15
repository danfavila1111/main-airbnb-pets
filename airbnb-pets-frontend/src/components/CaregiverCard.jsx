import { Link } from 'react-router-dom'
import { MapPin, Star } from 'lucide-react'
import { Avatar, Badge } from './ui'
import FavoriteButton from './FavoriteButton'
import { SPECIES_MAP } from '../constants'
import { formatCOP, locationLabel, plural } from '../utils/format'

// Tarjeta de un cuidador en la búsqueda y en Favoritos. unavailable: ya no está publicado
const CaregiverCard = ({ c, unavailable = false }) => (
  <Link
    to={`/caregivers/${c.id}`}
    className={`group relative flex flex-col rounded-2xl border border-line bg-card p-5 transition hover:-translate-y-0.5 hover:border-brand-500/40 hover:shadow-card ${unavailable ? 'opacity-60' : ''}`}
  >
    <FavoriteButton profileId={c.id} name={c.user?.fullName} className="absolute right-4 top-4" />
    {unavailable && <Badge tone="neutral" className="absolute right-16 top-5">Ya no está disponible</Badge>}
    <div className="flex items-start gap-3 pr-10">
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

export default CaregiverCard
