import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import api, { TOKEN_KEY, USER_KEY, clearLocalSession, isTokenExpired, refreshAccessToken } from '../services/api'

const AuthContext = createContext(null)

const avatarKey = (userId) => `avatar_${userId}`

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
  const [avatar, setAvatarState] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    restoreSession().then((stored) => {
      if (cancelled) return
      if (stored) {
        setUser(stored)
        setAvatarState(localStorage.getItem(avatarKey(stored.id)))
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
    setAvatarState(localStorage.getItem(avatarKey(user.id)))
    return user
  }, [])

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
    setAvatarState(null)
    navigate('/login', { replace: true })
  }, [navigate])

  // Actualiza los datos del usuario en memoria y en localStorage
  const updateUser = useCallback((changes) => {
    setUser(prev => {
      const next = { ...prev, ...changes }
      localStorage.setItem(USER_KEY, JSON.stringify(next))
      return next
    })
  }, [])

  // La foto de perfil se guarda localmente (el backend aún no soporta subida de archivos)
  const setAvatar = useCallback((dataUrl) => {
    if (!user) return
    try {
      if (dataUrl) localStorage.setItem(avatarKey(user.id), dataUrl)
      else localStorage.removeItem(avatarKey(user.id))
    } catch {
      throw new Error('La imagen es demasiado grande para guardarse')
    }
    setAvatarState(dataUrl)
  }, [user])

  const value = {
    user,
    avatar,
    loading,
    isAuthenticated: !!user,
    isOwner: user?.role === 'OWNER',
    isCaregiver: user?.role === 'CAREGIVER',
    login,
    register,
    logout,
    updateUser,
    setAvatar,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
