import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function AdminRoute({ children }) {
  const { session, profile, isAdmin, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          <p className="text-muted text-sm">Loading...</p>
        </div>
      </div>
    )
  }

  // No session → redirect to the normal user login page.
  // Intentionally NOT redirecting to the secret admin login URL so that
  // the admin path is never exposed in the browser address bar or network
  // requests triggered by simply navigating to /admin.
  if (!session) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  // Session exists but profile hasn't loaded — treat as unauthorized.
  if (!profile) {
    return <Navigate to="/login" replace />
  }

  // Logged in as a regular user who typed /admin in the URL →
  // send them to their own dashboard, not the secret admin login.
  if (!isAdmin) {
    return <Navigate to="/dashboard" replace />
  }

  return children
}