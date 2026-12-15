import { Heart } from 'lucide-react'
import { useFavorites } from '../context/FavoritesContext'
import { firstName } from '../utils/format'

// Corazón para guardar un cuidador (solo lo ven los dueños). Dentro de un enlace, no navega.
const FavoriteButton = ({ profileId, name, className = '', withLabel = false }) => {
  const { enabled, isFavorite, toggle } = useFavorites()
  if (!enabled) return null
  const saved = isFavorite(profileId)
  const label = saved ? 'Quitar de favoritos' : 'Guardar en favoritos'
  return (
    <button
      type="button"
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggle(profileId, firstName(name)) }}
      aria-pressed={saved}
      aria-label={label}
      title={label}
      className={`inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-2.5 py-2 text-sm font-medium transition hover:border-red-400/50 ${saved ? 'text-red-400' : 'text-muted hover:text-red-400'} ${className}`}
    >
      <Heart className={`h-4 w-4 ${saved ? 'fill-red-500 text-red-500' : ''}`} />
      {withLabel && <span>{saved ? 'Guardado' : 'Guardar'}</span>}
    </button>
  )
}

export default FavoriteButton
