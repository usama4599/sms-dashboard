import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import ThemeToggle from '../components/ThemeToggle'
import { WHATSAPP_LINK, WHATSAPP_DISPLAY } from '../lib/constants'
import { usePaymentMethods } from '../lib/usePaymentMethods'
import { useServices } from '../lib/useServices'
import { supabase } from '../lib/supabaseClient'

const FEATURES = [
  ['Instant Delivery', 'Buy karte hi credential Orders me reveal ho jata hai — koi waiting nahi.'],
  ['Bulk Purchase', 'Ek saath 1, 2, 3 ya zyada IDs/numbers buy karein, total price pehle clear show hota hai.'],
  ['Live Stock & Prices', 'Har product ka stock aur price real-time show hota hai, credential purchase se pehle hidden rehta hai.'],
  ['Easy Wallet Top-Up', 'JazzCash / Easypaisa se balance add karein, screenshot WhatsApp par bhejein.'],
  ['Secure Account', 'Aapke orders aur credentials sirf aapke account me save rehte hain, one-click copy ke saath.'],
]

export default function Landing() {
  const { services: SERVICES } = useServices()
  const { methods: paymentMethods } = usePaymentMethods()
  const PAYMENT = { methods: paymentMethods.map(m => m.label).join(' / '), number: paymentMethods[0]?.number || '', accountName: paymentMethods[0]?.account_name || '' }
  const { user, signIn } = useAuth()
  const navigate = useNavigate()
  const [stock, setStock] = useState({})
  const [showSignIn, setShowSignIn] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    supabase.rpc('get_product_stock').then(({ data }) => {
      if (!data) return
      const by = {}
      for (const row of data) {
        const info = by[row.service] || { count: 0, minCost: null, tierList: [] }
        info.count += Number(row.available_count || 0)
        info.minCost = info.minCost === null ? Number(row.cost) : Math.min(info.minCost, Number(row.cost))
        info.tierList.push({ cost: Number(row.cost), count: Number(row.available_count || 0) })
        by[row.service] = info
      }
      setStock(by)
    }).catch(() => {})
  }, [])

  const openWhatsApp = () => window.open(WHATSAPP_LINK, '_blank', 'noopener,noreferrer')

  const handleSignIn = async (e) => {
    e.preventDefault()
    setError('')
    if (!email || !password) { setError('Please enter both email and password'); return }
    setLoading(true)
    try {
      await signIn(email, password)
      setShowSignIn(false)
      navigate('/dashboard', { replace: true })
    } catch (err) {
      setError(err.message === 'Invalid login credentials' ? 'Incorrect email or password' : err.message || 'Failed to log in')
    } finally { setLoading(false) }
  }

  const scrollTo = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })

  return (
    <div className="min-h-screen bg-background">
      {/* ── Top Nav ─────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-40 bg-surface/85 backdrop-blur-md border-b border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <button onClick={() => scrollTo('home')} className="text-xl sm:text-2xl font-black tracking-tight flex-shrink-0">
            <span className="text-white">BIG</span> <span className="text-primary">ADMIN</span>
          </button>
          <nav className="flex items-center gap-1 sm:gap-2 text-sm font-semibold">
            <button onClick={() => scrollTo('home')} className="px-3 py-2 rounded-lg text-muted hover:text-white hover:bg-surface-light hidden sm:block">Home</button>
            <button onClick={() => scrollTo('order')} className="px-3 py-2 rounded-lg text-muted hover:text-white hover:bg-surface-light">Products</button>
            <button onClick={() => user ? navigate('/dashboard') : setShowSignIn(true)} className="px-3 py-2 rounded-lg text-muted hover:text-white hover:bg-surface-light hidden md:block">Orders</button>
            <button onClick={() => navigate('/name-generator')} className="px-3 py-2 rounded-lg text-muted hover:text-white hover:bg-surface-light">Name Generator</button>
            <ThemeToggle />
            {user ? (
              <button onClick={() => navigate('/dashboard')} className="btn-primary !px-5 !py-2 !rounded-full">Dashboard</button>
            ) : (
              <button onClick={() => setShowSignIn(true)} className="btn-primary !px-5 !py-2 !rounded-full">Login</button>
            )}
          </nav>
        </div>
      </header>

      {/* ── HOME: hero + live stock board ───────────────────────────────── */}
      <section id="home" className="px-4 sm:px-6 lg:px-10 pt-4 scroll-mt-20">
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
              <p className="mt-3 text-sm sm:text-base text-white leading-relaxed max-w-lg">
                Simple IDs, Verified IDs, Confirm Location IDs, USA Virtual &amp; Physical Numbers,
                WhatsApp and TikTok Numbers, Gmail IDs — everything in one place, with instant delivery.
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <button onClick={() => scrollTo('order')}
                   className="rounded-full bg-white px-7 py-3 font-bold text-primary shadow hover:opacity-90 transition-opacity">
                  Shop Now →
                </button>
                <button onClick={() => scrollTo('how-it-works')}
                   className="rounded-full border-2 border-white/70 px-7 py-3 font-semibold text-white hover:bg-white/10 transition-colors">
                  How It Works
                </button>
              </div>
            </div>

            <div className="rounded-2xl bg-white/15 border border-white/30 backdrop-blur px-6 py-4 animate-fade-in">
              <p className="flex items-center gap-2 text-sm font-bold tracking-widest text-white">
                <span className="h-2.5 w-2.5 rounded-full bg-red-500 animate-pulse" />
                LIVE STOCK BOARD
              </p>
              <ul className="mt-3 divide-y divide-white/20">
                {SERVICES.flatMap(svc => {
                  const tiers = stock[svc.code]?.tierList?.length
                    ? [...stock[svc.code].tierList].sort((a, b) => a.cost - b.cost)
                    : [{ cost: null, count: 0 }]
                  return tiers.map(tier => ({ svc, info: stock[svc.code], tier }))
                }).map(({ svc, info, tier }) => {
                  const count = tier.count
                  return (
                    <li key={`${svc.code}:${tier.cost}`} className="flex items-center justify-between gap-3 py-2">
                      <span className="text-white text-sm sm:text-base">{svc.label}{tier.cost !== null ? ` — Rs ${tier.cost}` : ''}</span>
                      {count > 0
                        ? <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-primary">{info.count}{' '}in stock{info.tierList.length > 1 ? ` · ${count} at this price` : ''}</span>
                        : <span className="rounded-full bg-white/25 px-3 py-1 text-xs font-semibold text-white">Out of stock</span>}
                    </li>
                  )
                })}
              </ul>
              <p className="mt-3 text-xs text-white">Sign in karke buy karein — credential purchase ke foran baad mil jata hai.</p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Detailing / How it works ────────────────────────────────────── */}
      <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-8 scroll-mt-20">
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="hero-gradient relative overflow-hidden rounded-3xl px-6 py-8 sm:px-10">
            <p className="text-xs font-semibold uppercase tracking-widest opacity-80">Available Services</p>
            <div className="flex flex-wrap gap-2 mt-3 mb-7">
              {SERVICES.map(svc => (
                <span key={svc.code} className="rounded-full bg-white/15 border border-white/20 px-3 py-1.5 text-xs font-medium text-white">{svc.label}</span>
              ))}
            </div>
            <ul className="space-y-4">
              {FEATURES.map(([t, d]) => (
                <li key={t} className="flex gap-3">
                  <span className="mt-0.5 h-6 w-6 flex-shrink-0 rounded-full bg-white/15 flex items-center justify-center text-xs font-bold text-white">✓</span>
                  <span>
                    <span className="font-semibold text-white">{t}</span>
                    <span className="block text-sm opacity-85 mt-0.5">{d}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="card !p-7">
            <h2 className="text-xl font-bold text-white mb-5">How It Works</h2>
            <ol className="space-y-5">
              {[
                ['Account banayein', 'Sign In button se login karein, account na ho to free sign up karein.'],
                ['Wallet me balance add karein', `${paymentMethods.map(m => `${m.label} ${m.number} (${m.account_name})`).join(' ya ')} par payment bhejein aur screenshot WhatsApp par share karein.`],
                ['Product order karein', 'Order section se product aur quantity choose karke buy karein — balance auto cut hoga.'],
                ['Credential foran milega', 'Buy karte hi ID/number aapke Orders me show ho jayega, one-click copy ke saath.'],
              ].map(([t, d], i) => (
                <li key={t} className="flex gap-4">
                  <span className="h-9 w-9 flex-shrink-0 rounded-full brand-gradient flex items-center justify-center font-bold text-white">{i + 1}</span>
                  <span>
                    <span className="font-semibold text-white block">{t}</span>
                    <span className="text-sm text-muted">{d}</span>
                  </span>
                </li>
              ))}
            </ol>
            <button onClick={() => user ? navigate('/dashboard') : setShowSignIn(true)} className="btn-primary w-full !py-3 mt-7">
              {user ? 'Go to Dashboard' : 'Sign In & Start Ordering'}
            </button>
          </div>
        </div>
      </section>

      {/* ── ORDER ───────────────────────────────────────────────────────── */}
      <section id="order" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 pb-8 scroll-mt-20">
        <h2 className="text-2xl font-bold text-white">All Products</h2>
        <p className="text-sm text-muted mb-5">Every product comes with instant delivery — stock updates live.</p>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {SERVICES.map(svc => {
            const info = stock[svc.code]
            const totalStock = info?.count ?? 0
            const price = info?.minCost ?? null
            return (
              <div key={svc.code} className="rounded-2xl border border-border bg-surface-light p-4 flex flex-col items-center text-center gap-1.5 shadow-sm">
                <img src={svc.icon_url || `/icons/${svc.code}.png`} alt="" className="h-14 w-14 object-contain" />
                <p className="font-semibold text-white text-sm leading-tight mt-1">{svc.label}</p>
                {price !== null ? <p className="text-primary font-bold">Rs {' '}{price}</p> : <p className="text-muted font-bold">—</p>}
                {totalStock > 0
                  ? <p className="text-xs text-muted"><span className="inline-block h-1.5 w-1.5 rounded-full bg-success mr-1 align-middle" />{totalStock}{' '}in stock</p>
                  : <p className="text-xs text-muted">Out of stock</p>}
                <button
                  onClick={() => user ? navigate('/dashboard?tab=products') : setShowSignIn(true)}
                  disabled={totalStock === 0}
                  className="btn-primary w-full mt-auto !rounded-full disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {totalStock === 0 ? 'Out of Stock' : 'Buy Now'}
                </button>
              </div>
            )
          })}
          <div className="rounded-2xl border border-border bg-surface-light p-4 flex flex-col items-center text-center gap-1.5 shadow-sm">
            <img src="/icons/wallet.png" alt="" className="h-14 w-14 object-contain" />
            <p className="font-semibold text-white text-sm mt-1">Wallet</p>
            <p className="text-xs text-muted">Deposit balance once, then buy any product in one click.</p>
            <button onClick={() => user ? navigate('/dashboard?tab=wallet') : setShowSignIn(true)} className="btn-primary w-full mt-auto !rounded-full">
              Add Balance
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mt-10">
          {[
            ['⚡', 'Instant Delivery', 'You get your details right after payment.'],
            ['🔄', '2 Hours Replacement', 'A faulty ID is replaced within 2 hours.'],
            ['🔒', 'Secure Payment', 'Safe payment via JazzCash / EasyPaisa.'],
            ['📦', 'Live Stock', 'The stock you see is the real stock.'],
          ].map(([icon, title, text]) => (
            <div key={title} className="rounded-2xl border border-border bg-surface-light p-5 text-center shadow-sm h-full">
              <p className="text-2xl">{icon}</p>
              <p className="font-semibold text-white text-sm mt-2">{title}</p>
              <p className="text-xs text-muted mt-1">{text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── CONTACT ─────────────────────────────────────────────────────── */}
      <section id="contact" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 pb-12 scroll-mt-20">
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="card !p-6">
            <p className="text-2xl mb-2">💬</p>
            <h3 className="font-bold text-white">WhatsApp Support</h3>
            <p className="text-sm text-muted mt-1">Balance top-up, order help ya koi bhi sawal — WhatsApp par message karein.</p>
            <p className="text-sm font-semibold text-white mt-3">+92 332 8910333</p>
            <button onClick={openWhatsApp} className="mt-4 w-full rounded-lg px-4 py-2.5 bg-success text-white font-semibold hover:opacity-90">
              Chat on WhatsApp
            </button>
          </div>
          <div className="card !p-6">
            <p className="text-2xl mb-2">💳</p>
            <h3 className="font-bold text-white">Payment Details</h3>
            <p className="text-sm text-muted mt-1">Wallet balance add karne ke liye payment yahan bhejein:</p>
            {paymentMethods.map(m => (
              <p key={m.id} className="text-sm text-white mt-3">{m.label}<br /><span className="font-semibold">{m.number}</span><br />Account:{' '}{m.account_name}</p>
            ))}
            <p className="text-xs text-muted mt-2">Payment ke baad screenshot WhatsApp par share karein.</p>
          </div>
          <div className="card !p-6">
            <p className="text-2xl mb-2">🛒</p>
            <h3 className="font-bold text-white">Store</h3>
            <p className="text-sm text-muted mt-1">Big Admin Laiba Store — Facebook IDs, Gmail IDs, WhatsApp &amp; TikTok numbers, USA virtual &amp; physical numbers.</p>
            <p className="text-sm text-white mt-3">WhatsApp:{' '}{WHATSAPP_DISPLAY}</p>
            <button onClick={() => scrollTo('order')} className="btn-secondary w-full mt-4">View Products</button>
          </div>
        </div>
        <p className="text-center text-xs text-muted mt-8">© Big Admin Laiba Store — Instant delivery, secure orders.</p>
      </section>

      {/* Floating WhatsApp */}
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

      {/* ── Sign In popup ───────────────────────────────────────────────── */}
      {showSignIn && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center px-4 bg-black/60 backdrop-blur-sm"
             onClick={() => setShowSignIn(false)}>
          <div className="card w-full max-w-md !p-7 animate-fade-in relative" onClick={e => e.stopPropagation()}>
            <button
              onClick={() => setShowSignIn(false)}
              aria-label="Close"
              className="absolute top-4 right-4 h-8 w-8 rounded-full bg-surface-light border border-border text-muted hover:text-white font-bold"
            >✕</button>
            <div className="flex items-center gap-2.5 mb-5">
              <span className="h-10 w-10 rounded-lg brand-gradient flex items-center justify-center font-bold text-white">B</span>
              <div>
                <h2 className="text-xl font-bold text-white leading-tight">Welcome back</h2>
                <p className="text-xs text-muted">Big Admin Laiba Store me sign in karein</p>
              </div>
            </div>
            {error && (
              <div className="bg-danger/10 border border-danger/30 text-danger text-sm rounded-lg px-4 py-3 mb-4">{error}</div>
            )}
            <form onSubmit={handleSignIn} className="space-y-4">
              <div>
                <label htmlFor="popup-email" className="input-label">Email address</label>
                <input id="popup-email" type="email" value={email} onChange={e => setEmail(e.target.value)}
                  placeholder="you@example.com" autoComplete="email" disabled={loading}
                  className="input-field !py-3" required autoFocus />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="popup-password" className="input-label !mb-0">Password</label>
                  <Link to="/forgot-password" className="text-xs text-primary-light hover:underline">Forgot Password?</Link>
                </div>
                <input id="popup-password" type="password" value={password} onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••" autoComplete="current-password" disabled={loading}
                  className="input-field !py-3" required />
              </div>
              <button type="submit" disabled={loading} className="btn-primary w-full !py-3 text-base">
                {loading ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
            <p className="text-center text-sm text-muted mt-5">
              Account nahi hai?{' '}
              <Link to="/signup" className="text-primary-light font-semibold hover:underline">Sign up karein</Link>
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
