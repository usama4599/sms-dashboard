import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import ThemeToggle from './ThemeToggle'

export default function Navbar() {
  const { profile, isAdmin, signOut } = useAuth()
  const navigate = useNavigate()

  const handleLogout = async () => {
    try {
      await signOut()
      navigate(isAdmin ? '/admin-login' : '/login', { replace: true })
    } catch (err) {
      console.error('Logout failed:', err.message)
    }
  }

  const initials = profile?.email
    ? profile.email.slice(0, 2).toUpperCase()
    : '??'

  return (
    <nav className="sticky top-0 z-40 bg-surface/80 backdrop-blur-md border-b border-border">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <button onClick={() => navigate('/')} className="text-xl sm:text-2xl font-black tracking-tight flex-shrink-0">
          <span className="text-white">BIG</span> <span className="text-primary">ADMIN</span>
          {isAdmin && <span className="ml-2 badge-primary align-middle text-xs">Admin</span>}
        </button>
        <nav className="hidden lg:flex items-center gap-1 text-sm font-semibold">
          <button onClick={() => navigate('/dashboard?tab=home')} className="px-3 py-2 rounded-lg text-muted hover:text-white hover:bg-surface-light">Home</button>
          <button onClick={() => navigate('/dashboard?tab=products')} className="px-3 py-2 rounded-lg text-muted hover:text-white hover:bg-surface-light">Products</button>
          <button onClick={() => navigate('/dashboard?tab=orders')} className="px-3 py-2 rounded-lg text-muted hover:text-white hover:bg-surface-light">Orders</button>
          <button onClick={() => navigate('/name-generator')} className="px-3 py-2 rounded-lg text-muted hover:text-white hover:bg-surface-light">Name Generator</button>
        </nav>
        <div className="flex items-center gap-2 sm:gap-3">
          <ThemeToggle />
          {!isAdmin && (
            <button onClick={() => navigate('/dashboard?tab=wallet')}
              className="flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3.5 py-1.5 text-sm font-bold text-primary whitespace-nowrap">
              💰 Rs {profile?.credits ?? 0}
            </button>
          )}
          <button onClick={handleLogout} className="btn-primary !px-4 !py-2 !rounded-full whitespace-nowrap" title="Log out">
            Logout
          </button>
        </div>
      </div>
    </nav>
  )
}