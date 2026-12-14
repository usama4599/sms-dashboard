import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import ThemeToggle from '../components/ThemeToggle'

const FIRST = ['James','John','Robert','Michael','William','David','Richard','Joseph','Thomas','Charles','Christopher','Daniel','Matthew','Anthony','Mark','Donald','Steven','Paul','Andrew','Joshua','Kenneth','Kevin','Brian','George','Timothy','Ronald','Edward','Jeffrey','Ryan','Jacob','Gary','Nicholas','Eric','Jonathan','Stephen','Larry','Justin','Scott','Frank','Brandon','Benjamin','Samuel','Gregory','Alexander','Patrick','Jack','Dennis','Jerry','Tyler','Aaron']
const LAST = ['Smith','Johnson','Williams','Brown','Jones','Garcia','Miller','Davis','Rodriguez','Martinez','Hernandez','Lopez','Gonzalez','Wilson','Anderson','Thomas','Taylor','Moore','Jackson','Martin','Lee','Perez','Thompson','White','Harris','Sanchez','Clark','Ramirez','Lewis','Robinson','Walker','Young','Allen','King','Wright','Scott','Torres','Nguyen','Hill','Flores','Green','Adams','Nelson','Baker','Hall','Rivera','Campbell','Mitchell','Carter','Roberts']

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]

export default function NameGenerator() {
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [recent, setRecent] = useState([])
  const [toast, setToast] = useState('')

  const generate = () => {
    const next = `${pick(FIRST)} ${pick(LAST)}`
    setName(next)
    setRecent(r => [next, ...r].slice(0, 20))
  }

  const copy = async () => {
    if (!name) return
    try {
      await navigator.clipboard.writeText(name)
      setToast(`Copied: ${name}`)
      setTimeout(() => setToast(''), 2000)
    } catch { /* ignore */ }
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 bg-surface/85 backdrop-blur-md border-b border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <button onClick={() => navigate('/')} className="text-xl sm:text-2xl font-black tracking-tight">
            <span className="text-white">BIG</span> <span className="text-primary">ADMIN</span>
          </button>
          <nav className="flex items-center gap-1 sm:gap-2 text-sm font-semibold">
            <button onClick={() => navigate('/')} className="px-3 py-2 rounded-lg text-muted hover:text-white hover:bg-surface-light hidden sm:block">Home</button>
            <button onClick={() => navigate('/dashboard?tab=products')} className="px-3 py-2 rounded-lg text-muted hover:text-white hover:bg-surface-light hidden sm:block">Products</button>
            <button onClick={() => navigate('/dashboard?tab=orders')} className="px-3 py-2 rounded-lg text-muted hover:text-white hover:bg-surface-light hidden md:block">Orders</button>
            <span className="px-3 py-2 rounded-lg text-primary">Name Generator</span>
            <ThemeToggle />
            <button onClick={() => navigate('/login')} className="btn-primary !px-5 !py-2 !rounded-full">Login</button>
          </nav>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-10">
        <div className="card !p-8 text-center">
          <h1 className="text-2xl font-bold text-white">🎲 USA Name Generator</h1>
          <p className="text-muted text-sm mt-1">Random USA-style names generate karein — account creation ke liye perfect.</p>

          <div className="flex items-center justify-center gap-3 mt-6">
            <button onClick={generate} className="btn-primary !px-6 !py-3 !rounded-full">🎲 Generate Name</button>
            <button onClick={copy} className="btn-secondary !px-6 !py-3 !rounded-full">📋 Copy</button>
          </div>

          <div className="mt-6 rounded-2xl bg-surface-light border border-border px-6 py-8">
            {name
              ? <p className="text-3xl font-bold text-white">{name}</p>
              : <p className="text-muted">Generate Name dabayein, name yahan show hoga</p>}
          </div>

          {recent.length > 0 && (
            <div className="mt-6 text-left">
              <p className="text-xs font-semibold text-muted mb-2">Recent:</p>
              {recent.map((n, i) => (
                <p key={`${n}-${i}`} className="text-sm text-white py-0.5">{n}</p>
              ))}
            </div>
          )}
        </div>
      </main>

      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 rounded-full bg-black text-white text-sm font-semibold px-5 py-2.5 shadow-lg">
          {toast}
        </div>
      )}
    </div>
  )
}
