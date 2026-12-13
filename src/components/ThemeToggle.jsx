import { useEffect, useRef, useState } from 'react'

export const THEMES = [
  { id: 'baby-pink',     label: 'Baby Pink',     dot: '#f472b6' },
  { id: 'midnight-gold', label: 'Midnight Gold', dot: '#b45309' },
  { id: 'royal-purple',  label: 'Royal Purple',  dot: '#7c3aed' },
  { id: 'emerald-noir',  label: 'Emerald Noir',  dot: '#059669' },
  { id: 'ocean-sapphire',label: 'Ocean Sapphire',dot: '#0284c7' },
  { id: 'pearl-gold',    label: 'Pearl Gold',    dot: '#d4af37' },
  { id: 'ruby-crimson',  label: 'Ruby Crimson',  dot: '#b91c1c' },
]

export default function ThemeToggle() {
  const [theme, setTheme] = useState(
    () => document.documentElement.dataset.theme || 'baby-pink'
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

  const current = THEMES.find(t => t.id === theme) || THEMES[0]

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="btn-secondary !px-3 !py-2"
        title="Change theme"
        aria-label="Change theme"
      >
        <span className="h-3.5 w-3.5 rounded-full border border-white/40" style={{ background: current.dot }} />
        <span className="hidden sm:inline">🎨 Theme</span>
        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
        </svg>
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-surface border border-border shadow-card p-2 z-50 animate-fade-in">
          {THEMES.map(t => (
            <button
              key={t.id}
              type="button"
              onClick={() => { setTheme(t.id); setOpen(false) }}
              className="w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-white hover:bg-surface-light transition-colors text-left"
            >
              <span className="h-5 w-5 rounded-full flex-shrink-0 border border-white/30" style={{ background: t.dot }} />
              <span className="flex-1">{t.label}</span>
              {theme === t.id && <span className="text-primary-light font-bold">✓</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
