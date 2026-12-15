import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { useAuth } from './AuthContext'
import { useToast } from './ToastContext'
import { addFavorite, getFavoriteIds, removeFavorite } from '../services/favorites.service'
import { getErrorMessage } from '../utils/format'

// Ids de los cuidadores favoritos del dueño, para marcar los corazones en cualquier página
const FavoritesContext = createContext(null)

export const FavoritesProvider = ({ children }) => {
  const { user, isOwner } = useAuth()
  const toast = useToast()
  const [ids, setIds] = useState(() => new Set())

  useEffect(() => {
    setIds(new Set())
    if (!isOwner) return
    getFavoriteIds().then(list => setIds(new Set(list))).catch(() => {})
  }, [user?.id, isOwner])

  // Cambia al instante y deshace si el servidor falla
  const toggle = useCallback(async (profileId, name) => {
    const saved = ids.has(profileId)
    const apply = (has) => setIds(prev => {
      const next = new Set(prev)
      if (has) next.add(profileId)
      else next.delete(profileId)
      return next
    })
    apply(!saved)
    try {
      if (saved) await removeFavorite(profileId)
      else await addFavorite(profileId)
      toast.success(saved ? `Quitaste a ${name} de tus favoritos` : `Guardaste a ${name} en tus favoritos`)
    } catch (err) {
      apply(saved)
      toast.error(getErrorMessage(err, 'No se pudo actualizar tus favoritos'))
    }
  }, [ids, toast])

  return (
    <FavoritesContext.Provider value={{ enabled: isOwner, isFavorite: (id) => ids.has(id), toggle }}>
      {children}
    </FavoritesContext.Provider>
  )
}

export const useFavorites = () => useContext(FavoritesContext)
