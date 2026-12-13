import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabaseClient'

export default function AdminLogin() {
  const [email,    setEmail]    = useState('')
  const [password, setPassword] = useState('')
  const [error,    setError]    = useState('')
  const [loading,  setLoading]  = useState(false)

  const { signIn, signOut } = useAuth()
  const navigate             = useNavigate()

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

      // Re-verify role server-side immediately after signIn — this is the
      // real security check, not the route guard.
      const { data: profileRow, error: profileError } = await supabase
        .from('users')
        .select('role')
        .eq('id', user.id)
        .single()

      if (profileError) throw profileError

      if (profileRow?.role !== 'admin') {
        // Valid credentials but not an admin — sign them back out silently.
        // Show a generic error; do not reveal that an admin portal exists.
        await signOut()
        setError('Incorrect email or password')
        return
      }

      navigate('/admin', { replace: true })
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
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-md">

        {/* Brand — intentionally identical to user login so the page
            gives no visual hint that this is an admin-specific URL */}
        <div className="flex items-center justify-center gap-2.5 mb-8">
          <div className="h-10 w-10 rounded-lg bg-primary flex items-center justify-center font-bold text-lg text-white">
            B
          </div>
          <span className="text-xl font-semibold text-white tracking-tight">
            Big Admin Laiba Store
          </span>
        </div>

        <div className="card animate-fade-in">
          <h1 className="text-2xl font-semibold text-white mb-1">Staff Login</h1>
          <p className="text-muted text-sm mb-6">
            Authorized access only.
          </p>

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
              <label htmlFor="password" className="input-label">Password</label>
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
              {loading ? 'Verifying...' : 'Log In'}
            </button>
          </form>
        </div>

        {/*
          "Not an admin? Go to regular login" link intentionally removed.
          No link on this page reveals the existence of a separate admin area.
          Direct users to /login by sharing that URL with them separately.
        */}
      </div>
    </div>
  )
}