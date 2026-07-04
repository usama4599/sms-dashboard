import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import ProtectedRoute from './components/ProtectedRoute'
import AdminRoute from './components/AdminRoute'

import Login from './pages/Login'
import Signup from './pages/Signup'
import Dashboard from './pages/Dashboard'
import AdminLogin from './pages/AdminLogin'
import AdminDashboard from './pages/AdminDashboard'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import TopUp from './pages/TopUp'

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* ── Default ───────────────────────────────────────────────────── */}
          <Route path="/" element={<Navigate to="/login" replace />} />

          {/* ── Public user routes ────────────────────────────────────────── */}
          <Route path="/login"           element={<Login />} />
          <Route path="/signup"          element={<Signup />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password"  element={<ResetPassword />} />

          {/* ── Protected user routes ─────────────────────────────────────── */}
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/top-up"
            element={
              <ProtectedRoute>
                <TopUp />
              </ProtectedRoute>
            }
          />

          {/* ── Secret admin login ────────────────────────────────────────── */}
          {/*                                                                   */}
          {/*   URL: /portal-7f9-admin                                          */}
          {/*   This route is intentionally NOT linked anywhere in the UI.      */}
          {/*   Share this URL only with the administrator.                     */}
          {/*   It is not discoverable by browsing the public-facing website.   */}
          {/*                                                                   */}
          <Route path="/portal-7f9-admin" element={<AdminLogin />} />

          {/* ── Protected admin dashboard ─────────────────────────────────── */}
          <Route
            path="/admin"
            element={
              <AdminRoute>
                <AdminDashboard />
              </AdminRoute>
            }
          />

          {/* ── Legacy /admin-login redirect ──────────────────────────────── */}
          {/*                                                                   */}
          {/*   The old public-facing admin login URL now redirects to the      */}
          {/*   normal user login page. Anyone who visits the old URL sees      */}
          {/*   only the standard login form — nothing reveals the new path.    */}
          {/*                                                                   */}
          <Route path="/admin-login" element={<Navigate to="/login" replace />} />

          {/* ── Catch-all: unknown routes → user login ────────────────────── */}
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}