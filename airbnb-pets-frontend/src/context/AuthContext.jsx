import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import api, { TOKEN_KEY, USER_KEY, clearLocalSession, isTokenExpired, refreshAccessToken } from '../services/api'
import { deleteAvatar, uploadAvatar as uploadAvatarApi } from '../services/users.service'

const AuthContext = createContext(null)

// Antes la foto se guardaba solo en este navegador (localStorage). Si queda una de esas
// y la cuenta aún no tiene foto en el servidor, se sube una vez y se borra la copia local.
const legacyAvatarKey = (userId) => `avatar_${userId}`
const migrateLegacyAvatar = async (user) => {
  const dataUrl = localStorage.getItem(legacyAvatarKey(user.id))
  if (!dataUrl) return null
  try {
    if (user.avatarUrl) return null
    const blob = await (await fetch(dataUrl)).blob()
    return (await uploadAvatarApi(blob)).avatarUrl
  } catch {
    return null
  } finally {
    localStorage.removeItem(legacyAvatarKey(user.id))
  }
}

// Recupera la sesión guardada. Si el access token venció, intenta renovarlo con la cookie:
// solo un 401 cierra la sesión (sin conexión se conserva y las páginas mostrarán su error).
const restoreSession = async () => {
  let stored
  try {
    stored = JSON.parse(localStorage.getItem(USER_KEY))
  } catch {
    stored = null
  }
  const token = localStorage.getItem(TOKEN_KEY)
  if (!token || !stored?.id) return null
  if (!isTokenExpired(token)) return stored
  try {
    return (await refreshAccessToken()).user
  } catch (err) {
    if (err.response?.status === 401) {
      sessionStorage.setItem('session_expired', '1')
      return null
    }
    return stored
  }
}

export const AuthProvider = ({ children }) => {
  const navigate = useNavigate()
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  // Actualiza los datos del usuario en memoria y en localStorage
  const updateUser = useCallback((changes) => {
    setUser(prev => {
      if (!prev) return prev // la sesión se cerró mientras llegaba la respuesta
      const next = { ...prev, ...changes }
      localStorage.setItem(USER_KEY, JSON.stringify(next))
      return next
    })
  }, [])

  useEffect(() => {
    let cancelled = false
    restoreSession().then((stored) => {
      if (cancelled) return
      if (stored) {
        setUser(stored)
        // Los datos guardados pueden estar desactualizados (nombre, foto…): traer los del servidor
        api.get('/users/me').then(({ data }) => {
          if (cancelled) return
          const { id, fullName, email, phone, role, avatarUrl, isVerified } = data
          updateUser({ id, fullName, email, phone, role, avatarUrl, isVerified })
          migrateLegacyAvatar(data).then(url => url && !cancelled && updateUser({ avatarUrl: url }))
        }).catch(() => {})
      } else {
        clearLocalSession()
      }
      setLoading(false)
    })
    return () => { cancelled = true }
  }, [])

  const startSession = useCallback(({ accessToken, user }) => {
    localStorage.setItem(TOKEN_KEY, accessToken)
    localStorage.setItem(USER_KEY, JSON.stringify(user))
    setUser(user)
    migrateLegacyAvatar(user).then(url => url && updateUser({ avatarUrl: url }))
    return user
  }, [updateUser])

  const login = async (email, password) => {
    const res = await api.post('/auth/login', { email: email.trim(), password })
    return startSession(res.data)
  }

  const register = async (data) => {
    const res = await api.post('/auth/register', data)
    return startSession(res.data)
  }

  const logout = useCallback(() => {
    // Revoca el refresh token en el servidor (la cookie viaja con la petición aunque
    // ya se haya borrado la sesión local); si falla, la cookie vence sola
    api.post('/auth/logout').catch(() => {})
    clearLocalSession()
    setUser(null)
    navigate('/login', { replace: true })
  }, [navigate])

  // Foto de perfil (se guarda en el servidor y la ven los demás usuarios)
  const uploadAvatar = useCallback(async (blob) => {
    const { avatarUrl } = await uploadAvatarApi(blob)
    updateUser({ avatarUrl })
  }, [updateUser])

  const removeAvatar = useCallback(async () => {
    await deleteAvatar()
    updateUser({ avatarUrl: null })
  }, [updateUser])

  const value = {
    user,
    avatar: user?.avatarUrl || null,
    loading,
    isAuthenticated: !!user,
    isOwner: user?.role === 'OWNER',
    isCaregiver: user?.role === 'CAREGIVER',
    login,
    register,
    logout,
    updateUser,
    uploadAvatar,
    removeAvatar,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
