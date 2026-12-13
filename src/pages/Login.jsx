import { useState, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import ThemeToggle from '../components/ThemeToggle'
import { SERVICES, PAYMENT } from '../lib/constants'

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
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-2">

      {/* ── Left: store detailing ─────────────────────────────────────── */}
      <aside className="hero-gradient relative overflow-hidden px-6 py-10 sm:px-10 lg:px-14 lg:py-14 flex flex-col justify-center">
        <div className="absolute -top-24 -right-24 h-72 w-72 rounded-full bg-white/10 blur-2xl" />
        <div className="absolute -bottom-32 -left-16 h-80 w-80 rounded-full bg-black/15 blur-3xl" />
        <div className="relative max-w-xl mx-auto w-full animate-fade-in">
          <div className="flex items-center gap-3 mb-8">
            <div className="h-12 w-12 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center font-bold text-xl text-white">
              B
            </div>
            <div>
              <p className="text-xl font-bold text-white tracking-tight leading-tight">Big Admin Laiba Store</p>
              <p className="text-sm opacity-85">IDs &amp; Numbers — Instant Delivery</p>
            </div>
          </div>

          <h1 className="text-3xl sm:text-4xl font-bold text-white leading-tight">
            Facebook IDs, Gmail IDs, WhatsApp &amp; TikTok Numbers — sab ek hi store par.
          </h1>
          <p className="mt-4 text-base opacity-90 leading-relaxed">
            USA virtual aur physical numbers ke saath verified aur confirm-location IDs bhi available hain.
            Account banayein, wallet me balance add karein, aur product buy karte hi credential apke Orders me mil jayega.
          </p>

          <p className="mt-8 mb-3 text-xs font-semibold uppercase tracking-widest opacity-80">Available Services</p>
          <div className="flex flex-wrap gap-2">
            {SERVICES.map(svc => (
              <span key={svc.code} className="rounded-full bg-white/15 border border-white/20 px-3 py-1.5 text-xs font-medium text-white">
                {svc.label}
              </span>
            ))}
          </div>

          <ul className="mt-8 space-y-4">
              <li className="flex gap-3">
                <span className="mt-0.5 h-6 w-6 flex-shrink-0 rounded-full bg-white/15 flex items-center justify-center text-xs font-bold">✓</span>
                <span><span className="font-semibold text-white">Instant Delivery</span>
                <span className="block text-sm opacity-85 mt-0.5">Buy karte hi credential Orders me reveal ho jata hai — koi waiting nahi.</span></span>
              </li>
              <li className="flex gap-3">
                <span className="mt-0.5 h-6 w-6 flex-shrink-0 rounded-full bg-white/15 flex items-center justify-center text-xs font-bold">✓</span>
                <span><span className="font-semibold text-white">Bulk Purchase</span>
                <span className="block text-sm opacity-85 mt-0.5">Ek saath 1, 2, 3 ya zyada IDs/numbers buy karein, total price pehle clear show hota hai.</span></span>
              </li>
              <li className="flex gap-3">
                <span className="mt-0.5 h-6 w-6 flex-shrink-0 rounded-full bg-white/15 flex items-center justify-center text-xs font-bold">✓</span>
                <span><span className="font-semibold text-white">Live Stock & Prices</span>
                <span className="block text-sm opacity-85 mt-0.5">Har product ka stock aur price real-time show hota hai, credential purchase se pehle hidden rehta hai.</span></span>
              </li>
              <li className="flex gap-3">
                <span className="mt-0.5 h-6 w-6 flex-shrink-0 rounded-full bg-white/15 flex items-center justify-center text-xs font-bold">✓</span>
                <span><span className="font-semibold text-white">Easy Wallet Top-Up</span>
                <span className="block text-sm opacity-85 mt-0.5">JazzCash / Easypaisa se balance add karein, screenshot WhatsApp par bhejein.</span></span>
              </li>
              <li className="flex gap-3">
                <span className="mt-0.5 h-6 w-6 flex-shrink-0 rounded-full bg-white/15 flex items-center justify-center text-xs font-bold">✓</span>
                <span><span className="font-semibold text-white">Secure Account</span>
                <span className="block text-sm opacity-85 mt-0.5">Aapke orders aur credentials sirf aapke account me save rehte hain, one-click copy ke saath.</span></span>
              </li>
          </ul>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl bg-white/10 border border-white/20 px-4 py-3">
              <p className="text-xs uppercase tracking-wider opacity-80">Wallet Top-Up</p>
              <p className="text-sm font-semibold text-white mt-1">{PAYMENT.methods}</p>
              <p className="text-sm opacity-90">{PAYMENT.number} · {PAYMENT.accountName}</p>
            </div>
            <div className="rounded-xl bg-white/10 border border-white/20 px-4 py-3">
              <p className="text-xs uppercase tracking-wider opacity-80">Support / Screenshot</p>
              <p className="text-sm font-semibold text-white mt-1">WhatsApp</p>
              <p className="text-sm opacity-90">+92 332 8910333</p>
            </div>
          </div>
        </div>
      </aside>

      {/* ── Right: login ──────────────────────────────────────────────── */}
      <main className="relative flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="absolute top-4 right-4"><ThemeToggle /></div>
        <div className="w-full max-w-md animate-fade-in">
          <div className="card !p-7 sm:!p-8">
            <h2 className="text-2xl font-bold text-white mb-1">Welcome back</h2>
            <p className="text-muted text-sm mb-7">Login karke products buy karein — credential purchase ke foran baad Orders me show hoga.</p>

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
                  className="input-field !py-3"
                  required
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="password" className="input-label !mb-0">Password</label>
                  <Link to="/forgot-password" className="text-xs text-primary-light hover:underline" tabIndex={-1}>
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
                  className="input-field !py-3"
                  required
                />
              </div>

              <button type="submit" disabled={loading} className="btn-primary w-full !py-3 text-base mt-2">
                {loading ? 'Logging in...' : 'Log In'}
              </button>
            </form>

            <div className="flex items-center gap-3 my-6">
              <span className="h-px flex-1 bg-border" />
              <span className="text-xs text-muted">NEW HERE?</span>
              <span className="h-px flex-1 bg-border" />
            </div>

            <p className="text-center text-sm text-muted">
              Account nahi hai?{' '}
              <Link to="/signup" className="text-primary-light font-semibold hover:underline">
                Sign up karein
              </Link>
            </p>
          </div>

          {/*
            Admin login link intentionally removed.
            Admin access: /portal-7f9-admin (share only with the administrator)
          */}

          <div className="mt-4 card !p-5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white leading-tight">Need Help?</p>
              <p className="text-xs text-muted mt-1 leading-relaxed">
                Balance top-up ya account support ke liye WhatsApp karein: <span className="text-white font-semibold">0332-8910333</span>
              </p>
            </div>
            <button
              onClick={openWhatsApp}
              className="flex-shrink-0 rounded-lg px-4 py-2.5 bg-success/10 border border-success/30 text-success hover:bg-success/20 text-sm font-semibold transition-colors"
            >
              WhatsApp
            </button>
          </div>

          <p className="text-center text-xs text-muted mt-6">
            © Big Admin Laiba Store — Instant delivery, secure orders.
          </p>
        </div>
      </main>
    </div>
  )
}
