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

function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <SocketProvider>
          <ScrollToTop />
          <Routes>
            {/* Públicas */}
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<PublicRoute><Login /></PublicRoute>} />
            <Route path="/register" element={<PublicRoute><Register /></PublicRoute>} />
            <Route path="/caregivers" element={<Caregivers />} />
            <Route path="/caregivers/:id" element={<CaregiverDetail />} />

            {/* Protegidas — cualquier rol autenticado */}
            <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
            <Route path="/my-bookings" element={<ProtectedRoute><MyBookings /></ProtectedRoute>} />
            <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
            <Route path="/messages" element={<ProtectedRoute><Messages /></ProtectedRoute>} />
            <Route path="/messages/:bookingId" element={<ProtectedRoute><Messages /></ProtectedRoute>} />

            {/* Solo OWNER */}
            <Route path="/my-pets" element={<ProtectedRoute roles={['OWNER']}><MyPets /></ProtectedRoute>} />

            {/* Solo CAREGIVER */}
            <Route path="/caregiver-profile" element={<ProtectedRoute roles={['CAREGIVER']}><CaregiverProfile /></ProtectedRoute>} />

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <ChatbotWidget />
          </SocketProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  )
}

export default App
