import axios from 'axios'

export const TOKEN_KEY = 'token'
export const USER_KEY = 'user'

const api = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
  timeout: 15000,
})

// Sesión: el access token (corto) vive en localStorage; el refresh token en una cookie httpOnly
// que solo se envía a /api/auth. Antes de que el access token venza se pide uno nuevo.

// Lee la expiración del JWT sin verificar la firma (solo para saber cuándo renovarlo)
export const isTokenExpired = (token, marginMs = 0) => {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    return payload.exp ? payload.exp * 1000 - marginMs < Date.now() : false
  } catch {
    return true
  }
}

// Una sola renovación a la vez: las peticiones simultáneas esperan la misma promesa.
// Se usa axios directo (no `api`) para no pasar por los interceptores.
let refreshing = null
export const refreshAccessToken = () => {
  if (!refreshing) {
    refreshing = axios.post('/api/auth/refresh', null, { timeout: 15000 })
      .then(({ data }) => {
        localStorage.setItem(TOKEN_KEY, data.accessToken)
        localStorage.setItem(USER_KEY, JSON.stringify(data.user))
        return data
      })
      .finally(() => { refreshing = null })
  }
  return refreshing
}

// Access token vigente (renovándolo si vence en menos de 30 s); null si no hay sesión
export const getValidAccessToken = async () => {
  const token = localStorage.getItem(TOKEN_KEY)
  if (!token || !isTokenExpired(token, 30000)) return token
  return (await refreshAccessToken()).accessToken
}

export const clearLocalSession = () => {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
  sessionStorage.removeItem('chatbot') // conversación con el asistente (ChatbotWidget)
}

const expireSession = () => {
  clearLocalSession()
  sessionStorage.setItem('session_expired', '1')
  window.location.replace('/login')
}

// Rutas que no usan la sesión: no llevan token ni se renuevan si responden 401.
// (/auth/resend-verification sí exige sesión, por eso no está aquí)
const SESSIONLESS = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout', '/auth/forgot-password', '/auth/reset-password', '/auth/verify-email']
const isAuthRequest = (config) => SESSIONLESS.some(path => config?.url?.startsWith(path))
// Solo un 401 de /auth/refresh significa que la sesión terminó (un error de red no)
const isSessionOver = (error) => error?.response?.status === 401

api.interceptors.request.use(async (config) => {
  if (isAuthRequest(config)) return config
  let token = localStorage.getItem(TOKEN_KEY)
  if (token && isTokenExpired(token, 30000)) {
    try {
      token = await getValidAccessToken()
    } catch (err) {
      if (isSessionOver(err)) expireSession()
      // Sin conexión: se envía con el token viejo y la página mostrará su error
    }
  }
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// 401 con sesión: renovar una vez y reintentar; si no se puede, mandar al login
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const { config, response } = error
    if (response?.status === 401 && !isAuthRequest(config) && localStorage.getItem(TOKEN_KEY)) {
      if (!config._retried) {
        config._retried = true
        try {
          const { accessToken } = await refreshAccessToken()
          config.headers.Authorization = `Bearer ${accessToken}`
          return api(config)
        } catch (err) {
          if (!isSessionOver(err)) return Promise.reject(error)
        }
      }
      expireSession()
    }
    return Promise.reject(error)
  }
)

export default api
