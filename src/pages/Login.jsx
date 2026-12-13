import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import ThemeToggle from '../components/ThemeToggle'
import { WHATSAPP_LINK, WHATSAPP_DISPLAY } from '../lib/constants'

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
      if (!user) throw new Error('Login succeeded but no user was returned')
      navigate('/dashboard', { replace: true })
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

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="flex items-center justify-between px-4 sm:px-8 py-4">
        <Link to="/" className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary-light to-primary flex items-center justify-center font-extrabold text-white">B</span>
          <span className="font-bold">Big Admin Laiba Store</span>
        </Link>
        <ThemeToggle />
      </header>

      <main className="flex-1 flex items-center justify-center px-4 pb-16">
        <div className="w-full max-w-md card p-6 sm:p-8">
          <h1 className="text-2xl font-extrabold text-center">Welcome back</h1>
          <p className="text-muted text-sm text-center mt-1 mb-6">Sign in to your account</p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1.5">Email</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)}
                className="input-field" placeholder="you@example.com" autoComplete="email" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Password</label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)}
                className="input-field" placeholder="Your password" autoComplete="current-password" />
            </div>

            {error && (
              <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-sm rounded-lg px-3 py-2.5">{error}</div>
            )}

            <button type="submit" disabled={loading} className="btn-primary w-full !py-3 text-base">
              {loading ? 'Logging in...' : 'Log In'}
            </button>
          </form>

          <div className="flex items-center justify-between text-sm mt-5">
            <Link to="/forgot-password" className="text-muted hover:text-primary-light">Forgot Password?</Link>
            <span className="text-muted">
              New here?{' '}
              <Link to="/signup" className="text-primary-light font-semibold hover:underline">Create account</Link>
            </span>
          </div>

          <p className="text-center text-sm text-muted mt-6">
            Need help?{' '}
            <a href={WHATSAPP_LINK} target="_blank" rel="noopener noreferrer" className="text-green-400 font-semibold hover:underline">
              WhatsApp {WHATSAPP_DISPLAY}
            </a>
          </p>
        </div>
      </main>
    </div>
  )
}
