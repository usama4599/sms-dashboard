import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import ThemeToggle from '../components/ThemeToggle'

const MALE = ['Ali','Ahmed','Usman','Bilal','Hassan','Hamza','Omar','Yusuf','Ibrahim','Adam','Ryan','James','Michael','David','Daniel','Kevin','Brian','Chris','Alex','Jason','Mark','Paul','John','Robert','William','Richard','Thomas','Charles','George','Frank']
const FEMALE = ['Fatima','Ayesha','Maryam','Zainab','Hira','Mahnoor','Amna','Iqra','Noor','Laiba','Emma','Olivia','Sophia','Ava','Mia','Ella','Grace','Chloe','Lily','Zoe','Ruby','Eva','Nora','Ivy','Rosa','Sara','Anna','Julia','Maya','Tara']
const LAST = ['Khan','Ahmed','Ali','Malik','Shah','Chaudhry','Sheikh','Qureshi','Butt','Raza','Smith','Johnson','Brown','Taylor','Miller','Davis','Garcia','Wilson','Moore','Anderson','Thomas','Jackson','White','Harris','Martin','Clark','Lewis','Walker','Hall','Young']

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]

export default function NameGenerator() {
  const navigate = useNavigate()
  const [type, setType] = useState('male')
  const [style, setStyle] = useState('fullname')
  const [count, setCount] = useState(10)
  const [names, setNames] = useState([])
  const [copied, setCopied] = useState('')

  const generate = () => {
    const firsts = type === 'female' ? FEMALE : type === 'mix' ? [...MALE, ...FEMALE] : MALE
    const out = new Set()
    while (out.size < count) {
      const first = pick(firsts)
      const last = pick(LAST)
      if (style === 'username') {
        const sep = pick(['.', '_', ''])
        const num = Math.random() < 0.6 ? Math.floor(Math.random() * 900 + 10) : ''
        out.add(`${first.toLowerCase()}${sep}${last.toLowerCase()}${num}`)
      } else {
        out.add(`${first} ${last}`)
      }
    }
    setNames([...out])
    setCopied('')
  }

  const copy = async (name) => {
    try { await navigator.clipboard.writeText(name); setCopied(name) } catch { /* ignore */ }
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 bg-surface/85 backdrop-blur-md border-b border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <button onClick={() => navigate('/')} className="text-xl sm:text-2xl font-black tracking-tight">
            <span className="text-white">BIG</span> <span className="text-primary">ADMIN</span>
          </button>
          <nav className="flex items-center gap-1 sm:gap-2 text-sm font-semibold">
            <button onClick={() => navigate('/')} className="px-3 py-2 rounded-lg text-muted hover:text-white hover:bg-surface-light">Home</button>
            <button onClick={() => navigate('/dashboard')} className="px-3 py-2 rounded-lg text-muted hover:text-white hover:bg-surface-light hidden sm:block">Products</button>
            <span className="px-3 py-2 rounded-lg text-primary">Name Generator</span>
            <ThemeToggle />
            <button onClick={() => navigate('/login')} className="btn-primary !px-5 !py-2 !rounded-full">Login</button>
          </nav>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-10">
        <h1 className="text-2xl font-bold text-white text-center">Name Generator</h1>
        <p className="text-muted text-sm text-center mt-1">Random names generate karein — IDs aur accounts ke liye perfect.</p>

        <div className="card mt-6 flex flex-col gap-4">
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="input-label">Type</label>
              <select value={type} onChange={e => setType(e.target.value)} className="input-field w-full">
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="mix">Mix</option>
              </select>
            </div>
            <div>
              <label className="input-label">Style</label>
              <select value={style} onChange={e => setStyle(e.target.value)} className="input-field w-full">
                <option value="fullname">Full Name</option>
                <option value="username">Username</option>
              </select>
            </div>
            <div>
              <label className="input-label">Kitne Names</label>
              <select value={count} onChange={e => setCount(Number(e.target.value))} className="input-field w-full">
                {[5, 10, 20, 50].map(n => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
          </div>
          <button onClick={generate} className="btn-primary w-full !rounded-full">Generate Names</button>
        </div>

        {names.length > 0 && (
          <div className="card mt-4">
            <div className="flex items-center justify-between mb-3">
              <p className="font-semibold text-white">{names.length} Names</p>
              <button onClick={() => copy(names.join('\n'))} className="btn-secondary !px-3 !py-1.5 text-xs">
                {copied === names.join('\n') ? 'Copied ✓' : 'Copy All'}
              </button>
            </div>
            <ul className="divide-y divide-border">
              {names.map(name => (
                <li key={name} className="flex items-center justify-between py-2.5">
                  <span className="text-white text-sm font-medium">{name}</span>
                  <button onClick={() => copy(name)} className="text-xs font-semibold text-primary hover:opacity-80">
                    {copied === name ? 'Copied ✓' : 'Copy'}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </main>
    </div>
  )
}
