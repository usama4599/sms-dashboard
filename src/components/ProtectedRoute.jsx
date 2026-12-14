import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function ProtectedRoute({ children }) {
  const { session, loading, isAdmin, profile } = useAuth()
  const location = useLocation()

  if (loading || (session && !profile)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          <p className="text-muted text-sm">Loading...</p>
        </div>
      </div>
    )
  }

  if (isAdmin) {
    return <Navigate to="/admin" replace />
  }

  if (!session) {
    // Preserve where the user was headed so we could redirect back after login if desired
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  return children
}
