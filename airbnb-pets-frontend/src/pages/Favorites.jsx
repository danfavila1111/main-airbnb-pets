import { useEffect, useState } from 'react'
import { RefreshCw, Search } from 'lucide-react'
import AppLayout, { PageHeader } from '../components/layout/AppLayout'
import { Alert, Button, EmptyState, Skeleton } from '../components/ui'
import CaregiverCard from '../components/CaregiverCard'
import { useFavorites } from '../context/FavoritesContext'
import { getFavorites } from '../services/favorites.service'
import { getErrorMessage, plural } from '../utils/format'

// Cuidadores que el dueño guardó con el corazón
const Favorites = () => {
  const { isFavorite } = useFavorites()
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')

  const load = () => {
    setError('')
    setItems(null)
    getFavorites().then(setItems).catch(err => setError(getErrorMessage(err, 'No pudimos cargar tus favoritos')))
  }
  useEffect(load, [])

  // Al quitar el corazón desaparece de la lista
  const visible = (items || []).filter(c => isFavorite(c.id))

  return (
    <AppLayout>
      <PageHeader
        title="Favoritos"
        description={items ? `${plural(visible.length, 'cuidador guardado', 'cuidadores guardados')}. Toca el corazón para quitarlo.` : 'Tus cuidadores de confianza.'}
        action={<Button to="/caregivers" variant="secondary" leftIcon={Search}>Buscar cuidadores</Button>}
      />
      {error ? (
        <Alert title="Algo salió mal">
          <p>{error}</p>
          <Button variant="secondary" size="sm" className="mt-3" leftIcon={RefreshCw} onClick={load}>Reintentar</Button>
        </Alert>
      ) : !items ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map(i => <Skeleton key={i} className="h-60" />)}</div>
      ) : visible.length === 0 ? (
        <EmptyState
          icon="💜"
          title="Aún no tienes favoritos"
          description="Toca el corazón en la tarjeta o el perfil de un cuidador para guardarlo aquí y encontrarlo rápido."
          action={<Button to="/caregivers" leftIcon={Search}>Buscar cuidadores</Button>}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map(c => <CaregiverCard key={c.id} c={c} unavailable={!c.available} />)}
        </div>
      )}
    </AppLayout>
  )
}

export default Favorites
