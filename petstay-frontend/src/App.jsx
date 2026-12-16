import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import { ToastProvider } from './context/ToastContext'
import { SocketProvider } from './context/SocketContext'
import ProtectedRoute, { PublicRoute } from './components/ProtectedRoute'
import ScrollToTop from './components/ScrollToTop'
import ChatbotWidget from './components/ChatbotWidget'

import Home from './pages/Home'
import Login from './pages/Login'
import Register from './pages/Register'
import Dashboard from './pages/Dashboard'
import MyPets from './pages/MyPets'
import Caregivers from './pages/Caregivers'
import CaregiverDetail from './pages/CaregiverDetail'
import MyBookings from './pages/MyBookings'
import CaregiverProfile from './pages/CaregiverProfile'
import Settings from './pages/Settings'
import Messages from './pages/Messages'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import DevEmails from './pages/DevEmails'
import VerifyEmail from './pages/VerifyEmail'
import Favorites from './pages/Favorites'
import { FavoritesProvider } from './context/FavoritesContext'
import { NotificationsProvider } from './context/NotificationsContext'
import Earnings from './pages/Earnings'
import AdminDashboard from './pages/admin/AdminDashboard'
import AdminCaregivers from './pages/admin/AdminCaregivers'
import AdminUsers from './pages/admin/AdminUsers'
import AdminReports from './pages/admin/AdminReports'
import AdminClaims from './pages/admin/AdminClaims'

const MEMBER_ROLES = ['OWNER', 'CAREGIVER']

function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <SocketProvider>
          <NotificationsProvider>
          <FavoritesProvider>
          <ScrollToTop />
          <Routes>
            {/* Públicas */}
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<PublicRoute><Login /></PublicRoute>} />
            <Route path="/register" element={<PublicRoute><Register /></PublicRoute>} />
            <Route path="/forgot-password" element={<PublicRoute><ForgotPassword /></PublicRoute>} />
            {/* Sin PublicRoute: el enlace del correo debe funcionar aunque haya una sesión abierta */}
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/verify-email" element={<VerifyEmail />} />
            {import.meta.env.DEV && <Route path="/dev/correos" element={<DevEmails />} />}
            <Route path="/caregivers" element={<Caregivers />} />
            <Route path="/caregivers/:id" element={<CaregiverDetail />} />

            {/* Protegidas — cualquier rol autenticado */}
            <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />

            {/* Dueños y cuidadores */}
            <Route path="/dashboard" element={<ProtectedRoute roles={MEMBER_ROLES}><Dashboard /></ProtectedRoute>} />
            <Route path="/my-bookings" element={<ProtectedRoute roles={MEMBER_ROLES}><MyBookings /></ProtectedRoute>} />
            <Route path="/messages" element={<ProtectedRoute roles={MEMBER_ROLES}><Messages /></ProtectedRoute>} />
            <Route path="/messages/:bookingId" element={<ProtectedRoute roles={MEMBER_ROLES}><Messages /></ProtectedRoute>} />

            {/* Solo OWNER */}
            <Route path="/my-pets" element={<ProtectedRoute roles={['OWNER']}><MyPets /></ProtectedRoute>} />
            <Route path="/favorites" element={<ProtectedRoute roles={['OWNER']}><Favorites /></ProtectedRoute>} />

            {/* Solo CAREGIVER */}
            <Route path="/caregiver-profile" element={<ProtectedRoute roles={['CAREGIVER']}><CaregiverProfile /></ProtectedRoute>} />
            <Route path="/earnings" element={<ProtectedRoute roles={['CAREGIVER']}><Earnings /></ProtectedRoute>} />

            {/* Solo ADMIN */}
            <Route path="/admin" element={<ProtectedRoute roles={['ADMIN']}><AdminDashboard /></ProtectedRoute>} />
            <Route path="/admin/caregivers" element={<ProtectedRoute roles={['ADMIN']}><AdminCaregivers /></ProtectedRoute>} />
            <Route path="/admin/users" element={<ProtectedRoute roles={['ADMIN']}><AdminUsers /></ProtectedRoute>} />
            <Route path="/admin/reports" element={<ProtectedRoute roles={['ADMIN']}><AdminReports /></ProtectedRoute>} />
            <Route path="/admin/claims" element={<ProtectedRoute roles={['ADMIN']}><AdminClaims /></ProtectedRoute>} />

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <ChatbotWidget />
          </FavoritesProvider>
          </NotificationsProvider>
          </SocketProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  )
}

export default App
