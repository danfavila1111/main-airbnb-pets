import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import api, { TOKEN_KEY, USER_KEY } from '../services/api'

const AuthContext = createContext(null)

const avatarKey = (userId) => `avatar_${userId}`

// Lee la expiración del JWT sin verificar la firma (solo para no usar tokens vencidos)
const isTokenExpired = (token) => {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    return payload.exp ? payload.exp * 1000 < Date.now() : false
  } catch {
    return true
  }
}

const readStoredUser = () => {
  try {
    const token = localStorage.getItem(TOKEN_KEY)
    const stored = localStorage.getItem(USER_KEY)
    if (!token || !stored || isTokenExpired(token)) return null
    return JSON.parse(stored)
  } catch {
    return null
  }
}

export const AuthProvider = ({ children }) => {
  const navigate = useNavigate()
  const [user, setUser] = useState(null)
  const [avatar, setAvatarState] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const stored = readStoredUser()
    if (stored) {
      setUser(stored)
      setAvatarState(localStorage.getItem(avatarKey(stored.id)))
    } else {
      localStorage.removeItem(TOKEN_KEY)
      localStorage.removeItem(USER_KEY)
    }
    setLoading(false)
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
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
    sessionStorage.removeItem('chatbot') // conversación con el asistente (ChatbotWidget)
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
