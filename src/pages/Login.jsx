import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import ThemeToggle from '../components/ThemeToggle'
import { SERVICES, PAYMENT, WHATSAPP_LINK } from '../lib/constants'
import { supabase } from '../lib/supabaseClient'

export default function Login() {
  const [email,    setEmail]    = useState('')
  const [password, setPassword] = useState('')
  const [error,    setError]    = useState('')
  const [loading,  setLoading]  = useState(false)

  const [stock, setStock] = useState({})

  useEffect(() => {
    supabase.rpc('get_product_stock').then(({ data }) => {
      if (!data) return
      const by = {}
      for (const row of data) by[row.service] = (by[row.service] || 0) + Number(row.available_count || 0)
      setStock(by)
    }).catch(() => {})
  }, [])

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
    <div className="min-h-screen bg-background">
      {/* ── Pink hero with live stock board ───────────────────────────── */}
      <section className="px-4 sm:px-6 lg:px-10 pt-4">
        <div className="max-w-7xl mx-auto rounded-3xl overflow-hidden shadow-card"
             style={{ background: 'linear-gradient(120deg, var(--hero-from) 0%, var(--hero-to) 100%)' }}>
          <div className="grid lg:grid-cols-2 gap-6 items-center px-6 py-7 sm:px-10 lg:px-12 lg:py-9">
            <div className="animate-fade-in">
              <span className="inline-flex items-center gap-2 rounded-full bg-white/25 px-4 py-1.5 text-xs font-bold tracking-widest text-white">
                🌸 TRUSTED STORE — INSTANT DELIVERY
              </span>
              <h1 className="mt-4 text-3xl sm:text-4xl font-extrabold text-white leading-tight">
                Facebook IDs &amp; USA Numbers, Super Easy.
              </h1>
              <p className="mt-3 text-sm sm:text-base text-white/90 leading-relaxed max-w-lg">
                Simple IDs, Verified IDs, Confirm Location IDs, USA Virtual &amp; Physical Numbers,
                WhatsApp and TikTok Numbers, Gmail IDs — everything in one place, with instant delivery.
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <a href="#login-box"
                   className="rounded-full bg-white px-7 py-3 font-bold text-primary shadow hover:opacity-90 transition-opacity">
                  Shop Now →
                </a>
                <a href="#how-it-works"
                   className="rounded-full border-2 border-white/70 px-7 py-3 font-semibold text-white hover:bg-white/10 transition-colors">
                  How It Works
                </a>
              </div>
            </div>

            <div className="rounded-2xl bg-white/15 border border-white/30 backdrop-blur px-6 py-4 animate-fade-in">
              <p className="flex items-center gap-2 text-sm font-bold tracking-widest text-white">
                <span className="h-2.5 w-2.5 rounded-full bg-red-500 animate-pulse" />
                LIVE STOCK BOARD
              </p>
              <ul className="mt-4 divide-y divide-white/20">
                {SERVICES.map(svc => {
                  const count = stock[svc.code] ?? 0
                  return (
                    <li key={svc.code} className="flex items-center justify-between gap-3 py-2">
                      <span className="text-white/95 text-sm sm:text-base">{svc.label}</span>
                      {count > 0
                        ? <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-primary">{count} left</span>
                        : <span className="rounded-full bg-white/25 px-3 py-1 text-xs font-semibold text-white">Out of stock</span>}
                    </li>
                  )
                })}
              </ul>
              <p className="mt-3 text-xs text-white/80">Login karke buy karein — credential purchase ke foran baad mil jata hai.</p>
            </div>
          </div>
        </div>
      </section>

      <div id="how-it-works" className="lg:grid lg:grid-cols-2 lg:-mt-6 relative">

      {/* ── Left: store detailing ─────────────────────────────────────── */}
      <aside className="hero-gradient relative overflow-hidden px-6 py-8 sm:px-10 lg:px-14 lg:py-10 flex flex-col justify-center">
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
      <main id="login-box" className="relative flex items-start lg:items-center justify-center px-4 py-8 lg:py-10 sm:px-8">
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

      {/* Floating WhatsApp button */}
      <button
        onClick={openWhatsApp}
        aria-label="Chat on WhatsApp"
        title="Chat on WhatsApp — 0332-8910333"
        className="fixed bottom-5 right-5 z-50 h-14 w-14 rounded-full bg-[#25D366] shadow-lg flex items-center justify-center hover:scale-105 transition-transform"
      >
        <svg className="w-7 h-7 text-white" viewBox="0 0 24 24" fill="currentColor">
          <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
        </svg>
        <span className="absolute top-0 right-0 h-3.5 w-3.5 rounded-full bg-red-500 border-2 border-white" />
      </button>
    </div>
  )
}
