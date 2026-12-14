import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider }  from './context/AuthContext'
import ProtectedRoute    from './components/ProtectedRoute'
import AdminRoute        from './components/AdminRoute'

import Login          from './pages/Login'
import Landing        from './pages/Landing'
import Signup         from './pages/Signup'
import Dashboard      from './pages/Dashboard'
import AdminLogin     from './pages/AdminLogin'
import AdminDashboard from './pages/AdminDashboard'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword  from './pages/ResetPassword'
import TopUp          from './pages/TopUp'
import NameGenerator  from './pages/NameGenerator'

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/"                element={<Landing />} />
          <Route path="/name-generator" element={<NameGenerator />} />
          <Route path="/login"           element={<Login />} />
          <Route path="/signup"          element={<Signup />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password"  element={<ResetPassword />} />

          <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
          <Route path="/top-up"    element={<ProtectedRoute><TopUp /></ProtectedRoute>} />

          <Route path="/portal-7f9-admin" element={<AdminLogin />} />
          <Route path="/admin"            element={<AdminRoute><AdminDashboard /></AdminRoute>} />
          <Route path="/admin-login"      element={<Navigate to="/login" replace />} />
          <Route path="*"                 element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}