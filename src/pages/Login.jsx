import { useState, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import ThemeToggle from '../components/ThemeToggle'
import { SERVICES } from '../lib/constants'

export default function Login() {
  const [email,    setEmail]    = useState('')
  const [password, setPassword] = useState('')
  const [error,    setError]    = useState('')
  const [loading,  setLoading]  = useState(false)

  const { signIn } = useAuth()
  const navigate   = useNavigate()

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (!email || !password) {
      setError('Please enter both email and password')
      return
    }

    setLoading(true)
    try {
      const { user } = await signIn(email, password)
      navigate('/dashboard', { replace: true })

      if (!user) {
        throw new Error('Login succeeded but no user was returned')
      }
    } catch (err) {
      setError(
        err.message === 'Invalid login credentials'
          ? 'Incorrect email or password'
          : err.message || 'Failed to log in'
      )
    } finally {
      setLoading(false)
    }
  }

  const openWhatsApp = () => {
    window.open('https://wa.me/923328910333', '_blank', 'noopener,noreferrer')
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4 py-10">
      <div className="absolute top-4 right-4"><ThemeToggle /></div>
      <div className="w-full max-w-md">

        {/* Brand */}
        <div className="flex items-center justify-center gap-2.5 mb-8">
          <div className="h-10 w-10 rounded-lg brand-gradient flex items-center justify-center font-bold text-lg text-white">
            B
          </div>
          <span className="text-xl font-semibold text-white tracking-tight">
            Big Admin Laiba Store
          </span>
        </div>

        {/* Login card */}
        <div className="card animate-fade-in">
          <h1 className="text-2xl font-semibold text-white mb-1">Welcome back</h1>
          <p className="text-muted text-sm mb-6">Log in to buy IDs &amp; numbers — instant delivery after purchase.</p>

          {error && (
            <div className="bg-danger/10 border border-danger/30 text-danger text-sm rounded-lg px-4 py-3 mb-4">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="email" className="input-label">Email address</label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                disabled={loading}
                className="input-field"
                required
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="password" className="input-label !mb-0">Password</label>
                <Link
                  to="/forgot-password"
                  className="text-xs text-primary-light hover:underline"
                  tabIndex={-1}
                >
                  Forgot Password?
                </Link>
              </div>
              <input
                id="password"
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
                disabled={loading}
                className="input-field"
                required
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full mt-2"
            >
              {loading ? 'Logging in...' : 'Log In'}
            </button>
          </form>

          <p className="text-center text-sm text-muted mt-6">
            Don't have an account?{' '}
            <Link to="/signup" className="text-primary-light font-medium hover:underline">
              Sign up
            </Link>
          </p>
        </div>

        {/*
          Admin login link intentionally removed.
          Admin access: /portal-7f9-admin (share only with the administrator)
        */}

        {/* Features */}
        <div className="mt-4 card animate-fade-in !p-5">
          <p className="text-sm font-semibold text-white mb-3">Our Services</p>
          <div className="flex flex-wrap gap-1.5 mb-4">
            {SERVICES.map(svc => (
              <span key={svc.code} className="badge-primary">{svc.label}</span>
            ))}
          </div>
          <ul className="space-y-2 text-sm text-muted">
            <li className="flex gap-2"><span className="text-success font-bold">✓</span> Instant delivery — credentials reveal right after purchase</li>
            <li className="flex gap-2"><span className="text-success font-bold">✓</span> Bulk purchase — buy 1, 2, 3 or more at once</li>
            <li className="flex gap-2"><span className="text-success font-bold">✓</span> Easy wallet top-up via JazzCash / Easypaisa</li>
            <li className="flex gap-2"><span className="text-success font-bold">✓</span> Live stock &amp; prices — credentials stay hidden until you buy</li>
            <li className="flex gap-2"><span className="text-success font-bold">✓</span> Orders saved in your account with one-click copy</li>
          </ul>
        </div>

        {/* Support card */}
        <div className="mt-4 bg-surface border border-border rounded-xl px-5 py-4 shadow-card animate-fade-in">
          <div className="flex items-start gap-3">
            <div className="h-8 w-8 flex-shrink-0 rounded-lg bg-success/10 flex items-center justify-center mt-0.5">
              <svg className="w-4 h-4 text-success" viewBox="0 0 24 24" fill="currentColor">
                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
              </svg>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-white leading-tight">Need Help?</p>
              <p className="text-xs text-muted mt-0.5 leading-relaxed">
                For account support or credit top-up, contact the administrator on WhatsApp.
              </p>
              <p className="text-xs font-semibold text-white mt-1.5 tracking-wide">
                📱 0332-8910333
              </p>
            </div>
          </div>

          <button
            onClick={openWhatsApp}
            className="
              mt-3 w-full flex items-center justify-center gap-2
              rounded-lg px-4 py-2.5
              bg-success/10 border border-success/30 text-success
              hover:bg-success/20 hover:border-success/50
              text-sm font-semibold
              transition-colors duration-150
              focus:outline-none focus:ring-2 focus:ring-success/40
            "
          >
            <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24" fill="currentColor">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
            </svg>
            Contact on WhatsApp
          </button>
        </div>

        <div className="h-8" />
      </div>
    </div>
  )
}