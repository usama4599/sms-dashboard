import { useEffect, useRef, useState } from 'react'

const COLOR_THEMES = [
  { id: 'midnight-red',   label: 'Midnight Red',   from: '#e7000b', to: '#0a0a0a' },
  { id: 'baby-pink',      label: 'Baby Pink',      from: '#f9a8d4', to: '#ec4899' },
  { id: 'emerald-light',  label: 'Emerald Green',  from: '#34d399', to: '#059669' },
  { id: 'midnight-gold',  label: 'Midnight Gold',  from: '#d9a441', to: '#451a03' },
  { id: 'royal-purple',   label: 'Royal Purple',   from: '#a78bfa', to: '#4c1d95' },
  { id: 'emerald-noir',   label: 'Emerald Noir',   from: '#34d399', to: '#022c22' },
  { id: 'ocean-sapphire', label: 'Ocean Sapphire', from: '#38bdf8', to: '#082f49' },
  { id: 'pearl-gold',     label: 'Pearl Gold',     from: '#e7c873', to: '#b48a2c' },
  { id: 'ruby-crimson',   label: 'Ruby Crimson',   from: '#f87171', to: '#450a0a' },
]

export default function ThemeToggle() {
  const [theme, setTheme] = useState(
    () => document.documentElement.dataset.theme || 'midnight-red'
  )
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try { localStorage.setItem('theme', theme) } catch { /* ignore */ }
  }, [theme])

  useEffect(() => {
    const onClick = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  const pick = (id) => { setTheme(id); setOpen(false) }

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="btn-secondary !px-3 !py-2"
        title="Change theme"
        aria-label="Change theme"
      >
        <span>🎨</span>
        <span className="hidden sm:inline">Theme</span>
        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
        </svg>
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-72 rounded-3xl bg-surface border border-border shadow-card p-4 z-50 animate-fade-in">
          <p className="text-sm font-bold text-white">Appearance</p>
          <p className="text-xs text-muted mt-0.5 mb-3">Apni pasand ka look choose karein</p>

          {/* Light / Dark */}
          <div className="grid grid-cols-2 gap-2 mb-4">
            <button
              type="button"
              onClick={() => pick('light')}
              className={`rounded-2xl border px-3 py-3 text-left transition-all ${
                theme === 'light' ? 'border-primary ring-2 ring-primary/30' : 'border-border hover:border-primary/50'
              }`}
              style={{ background: 'linear-gradient(135deg,#ffffff,#e0e7ff)' }}
            >
              <span className="text-lg">☀️</span>
              <span className="block text-sm font-bold text-slate-800 mt-1">Light</span>
              {theme === 'light' && <span className="text-xs font-semibold text-primary">Selected ✓</span>}
            </button>
            <button
              type="button"
              onClick={() => pick('dark')}
              className={`rounded-2xl border px-3 py-3 text-left transition-all ${
                theme === 'dark' ? 'border-primary ring-2 ring-primary/30' : 'border-border hover:border-primary/50'
              }`}
              style={{ background: 'linear-gradient(135deg,#1e293b,#020617)' }}
            >
              <span className="text-lg">🌙</span>
              <span className="block text-sm font-bold text-white mt-1">Dark</span>
              {theme === 'dark' && <span className="text-xs font-semibold text-primary-light">Selected ✓</span>}
            </button>
          </div>

          <p className="text-xs font-semibold uppercase tracking-wider text-muted mb-2">Color Themes</p>
          <div className="grid grid-cols-2 gap-2">
            {COLOR_THEMES.map(t => (
              <button
                key={t.id}
                type="button"
                onClick={() => pick(t.id)}
                className={`relative overflow-hidden rounded-2xl px-3 py-3 text-left transition-all hover:scale-[1.02] ${
                  theme === t.id ? 'ring-2 ring-white/80 ring-offset-2 ring-offset-surface' : ''
                }`}
                style={{ background: `linear-gradient(135deg, ${t.from}, ${t.to})` }}
              >
                <span className="block text-[13px] font-bold text-white leading-tight drop-shadow">{t.label}</span>
                {theme === t.id && (
                  <span className="absolute top-1.5 right-2 text-white text-xs font-bold drop-shadow">✓</span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
