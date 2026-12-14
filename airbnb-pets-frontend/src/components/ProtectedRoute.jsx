import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { FullPageSpinner } from './ui'
import { homeFor } from '../constants'

const ProtectedRoute = ({ children, roles }) => {
  const { isAuthenticated, user, loading } = useAuth()
  const location = useLocation()

  if (loading) return <FullPageSpinner />

  if (!isAuthenticated) {
    // Guardamos a dónde quería ir para volver después del login
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  }

  if (roles && !roles.includes(user?.role)) {
    return <Navigate to={homeFor(user?.role)} replace />
  }

  return children
}

export const PublicRoute = ({ children }) => {
  const { isAuthenticated, user, loading } = useAuth()

  if (loading) return <FullPageSpinner />

  if (isAuthenticated) {
    return <Navigate to={homeFor(user?.role)} replace />
  }

  return children
}

export default ProtectedRoute
