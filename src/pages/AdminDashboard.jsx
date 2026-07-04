import { useEffect, useState, useCallback, useMemo } from 'react'
import { supabase } from '../lib/supabaseClient'
import Navbar from '../components/Navbar'
import UserRow from '../components/UserRow'
import PhoneNumberRow from '../components/PhoneNumberRow'
import RefreshButton from '../components/RefreshButton'
import { SERVICES, COUNTRIES, getService, getCountry } from '../lib/constants'

const TABS = [
  { id: 'users',   label: 'All Users' },
  { id: 'numbers', label: 'Manage Numbers' },
  { id: 'claimed', label: 'Claimed Numbers' },
]

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState('users')

  const [users,          setUsers]          = useState([])
  const [phoneNumbers,   setPhoneNumbers]   = useState([])
  const [claimedNumbers, setClaimedNumbers] = useState([])
  const [loading,        setLoading]        = useState(true)
  const [error,          setError]          = useState('')

  // Search
  const [userSearch,   setUserSearch]   = useState('')
  const [numberSearch, setNumberSearch] = useState('')

  // Bulk add
  const [bulkService,      setBulkService]      = useState(SERVICES[0].code)
  const [bulkCountry,      setBulkCountry]      = useState(COUNTRIES[0].code)
  const [bulkCost,         setBulkCost]         = useState('1')
  const [bulkNumbersText,  setBulkNumbersText]  = useState('')
  const [bulkAdding,       setBulkAdding]       = useState(false)
  const [bulkError,        setBulkError]        = useState('')
  const [bulkResult,       setBulkResult]       = useState(null)

  // Delete all available
  const [deletingAll,     setDeletingAll]     = useState(false)
  const [deleteAllToast,  setDeleteAllToast]  = useState('')
  const [deleteAllError,  setDeleteAllError]  = useState('')

  // Delete all claimed
  const [deletingAllClaimed,    setDeletingAllClaimed]    = useState(false)
  const [deleteClaimedToast,    setDeleteClaimedToast]    = useState('')
  const [deleteClaimedError,    setDeleteClaimedError]    = useState('')

  useEffect(() => {
    if (bulkService === 'usa_virtual') setBulkCountry('US')
  }, [bulkService])

  // ── Core fetch (reused by initial load + RefreshButton) ─────────────────
  const fetchAll = useCallback(async () => {
    setError('')

    const [usersRes, numbersRes, claimedRes] = await Promise.all([
      supabase
        .from('users')
        .select('id, email, role, credits, created_at')
        .order('created_at', { ascending: false }),

      // Fetch ALL phone_numbers (needed for correct stat cards).
      // The Manage Numbers tab filters to available-only client-side.
      supabase
        .from('phone_numbers')
        .select(
          'id, number, country, service, cost, status, created_at, deleted_by_user_id, deleted_at'
        )
        .order('created_at', { ascending: false }),

      supabase
        .from('claimed_numbers')
        .select(
          'id, number, cost_paid, claimed_at, user_id, users(email), phone_numbers(service, country)'
        )
        .order('claimed_at', { ascending: false }),
    ])

    if (usersRes.error)   throw new Error(usersRes.error.message)
    setUsers(usersRes.data || [])

    if (numbersRes.error) throw new Error(numbersRes.error.message)
    setPhoneNumbers(numbersRes.data || [])

    if (claimedRes.error) throw new Error(claimedRes.error.message)
    setClaimedNumbers(claimedRes.data || [])

    setLoading(false)
  }, [])

  useEffect(() => { fetchAll() }, [fetchAll])

  // ── Bulk Add ─────────────────────────────────────────────────────────────
  const handleBulkAdd = async (e) => {
    e.preventDefault()
    setBulkError('')
    setBulkResult(null)

    const lines = bulkNumbersText
      .split('\n')
      .map(l => l.trim())
      .filter(l => l.length > 0)

    const parsedCost = parseInt(bulkCost, 10)

    if (lines.length === 0) { setBulkError('Please paste at least one phone number (one per line).'); return }
    if (isNaN(parsedCost) || parsedCost <= 0) { setBulkError('Cost must be a positive number'); return }

    setBulkAdding(true)
    try {
      const { data, error: rpcError } = await supabase.rpc('admin_bulk_add_numbers', {
        p_numbers: lines,
        p_service: bulkService,
        p_country: bulkCountry,
        p_cost:    parsedCost,
      })
      if (rpcError) throw rpcError
      setBulkResult({ inserted: data.inserted, duplicates: data.duplicates })
      setBulkNumbersText('')
      await fetchAll()
    } catch (err) {
      setBulkError(err.message || 'Failed to add numbers')
    } finally {
      setBulkAdding(false)
    }
  }

  const handleNumberDeleted = (deletedId) => {
    setPhoneNumbers(prev => prev.filter(n => n.id !== deletedId))
  }

  // ── Delete All Available ──────────────────────────────────────────────────
  const handleDeleteAllAvailable = async () => {
    setDeleteAllError('')
    setDeleteAllToast('')

    const availableCountLocal = phoneNumbers.filter(n => n.status === 'available').length
    if (availableCountLocal === 0) {
      setDeleteAllError('No available numbers to delete.')
      setTimeout(() => setDeleteAllError(''), 3000)
      return
    }

    if (!window.confirm('Delete all available numbers? This action cannot be undone.')) return

    setDeletingAll(true)
    try {
      const { data, error: rpcError } = await supabase.rpc('admin_delete_available_numbers')
      if (rpcError) throw rpcError
      await fetchAll()
      const count = data?.deleted_count ?? 0
      setDeleteAllToast(`Successfully deleted ${count} available number${count !== 1 ? 's' : ''}.`)
      setTimeout(() => setDeleteAllToast(''), 3500)
    } catch (err) {
      setDeleteAllError(err.message || 'Failed to delete available numbers')
      setTimeout(() => setDeleteAllError(''), 4000)
    } finally {
      setDeletingAll(false)
    }
  }

  // ── Delete All Claimed Numbers (claimed_numbers table only) ───────────────
  // Deletes every row from claimed_numbers.
  // phone_numbers.status stays 'claimed' — numbers never return to Available.
  // User credits are never touched.
  const handleDeleteAllClaimed = async () => {
    setDeleteClaimedError('')
    setDeleteClaimedToast('')

    if (claimedNumbers.length === 0) {
      setDeleteClaimedError('There are no claimed numbers to delete.')
      setTimeout(() => setDeleteClaimedError(''), 3000)
      return
    }

    const confirmed = window.confirm(
      '⚠️ Delete All Claimed Numbers?\n\n' +
      'This will permanently remove ALL claimed numbers from the Admin Dashboard.\n\n' +
      '• Credits will NOT be refunded.\n' +
      '• Numbers will NOT return to Available.\n' +
      '• This action cannot be undone.\n\n' +
      'Are you sure?'
    )
    if (!confirmed) return

    setDeletingAllClaimed(true)
    try {
      const { data, error: rpcError } = await supabase.rpc('admin_delete_all_claimed_numbers')
      if (rpcError) throw rpcError
      // Remove claimed records from local state immediately.
      setClaimedNumbers([])
      const count = data?.deleted_count ?? 0
      setDeleteClaimedToast(`All claimed numbers deleted successfully. (${count} record${count !== 1 ? 's' : ''} removed)`)
      setTimeout(() => setDeleteClaimedToast(''), 4000)
    } catch (err) {
      setDeleteClaimedError(err.message || 'Failed to delete claimed numbers')
      setTimeout(() => setDeleteClaimedError(''), 4000)
    } finally {
      setDeletingAllClaimed(false)
    }
  }

  // ── Derived stats (from full phoneNumbers array) ──────────────────────────
  const totalCreditsInCirculation = users.reduce((sum, u) => sum + (u.credits || 0), 0)
  const availableCount     = phoneNumbers.filter(n => n.status === 'available').length
  const claimedCount       = phoneNumbers.filter(n => n.status === 'claimed').length
  const deletedByUserCount = phoneNumbers.filter(n => n.status === 'deleted_by_user').length

  const serviceStats = SERVICES.map(s => ({
    ...s,
    available: phoneNumbers.filter(n => n.service === s.code && n.status === 'available').length,
    claimed:   phoneNumbers.filter(n => n.service === s.code && n.status === 'claimed').length,
  }))

  // ── Filtered lists ────────────────────────────────────────────────────────

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase()
    if (!q) return users
    return users.filter(
      u => u.email?.toLowerCase().includes(q) || u.id?.toLowerCase().includes(q)
    )
  }, [users, userSearch])

  // Manage Numbers shows ONLY available numbers.
  // When a user claims a number its status becomes 'claimed' and it
  // immediately drops out of this list on the next fetchAll() call
  // (triggered by the RefreshButton or any bulk-add/delete action).
  const filteredPhoneNumbers = useMemo(() => {
    const availableOnly = phoneNumbers.filter(n => n.status === 'available')
    const q = numberSearch.trim().toLowerCase()
    if (!q) return availableOnly
    return availableOnly.filter(n => {
      const serviceLabel = getService(n.service).label.toLowerCase()
      const countryLabel = getCountry(n.country).label.toLowerCase()
      return (
        n.number?.toLowerCase().includes(q) ||
        n.service?.toLowerCase().includes(q) ||
        serviceLabel.includes(q) ||
        n.country?.toLowerCase().includes(q) ||
        countryLabel.includes(q)
      )
    })
  }, [phoneNumbers, numberSearch])

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">

        {/* ── Page header ──────────────────────────────────────────────────── */}
        <div className="flex items-start justify-between mb-8 gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-white">Admin Dashboard</h1>
            <p className="text-muted text-sm mt-1">
              Manage users, credits, and the phone number pool.
            </p>
          </div>
          <RefreshButton onRefresh={fetchAll} />
        </div>

        {/* ── Stat cards ───────────────────────────────────────────────────── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <div className="stat-card">
            <span className="text-muted text-sm">Total Users</span>
            <span className="text-3xl font-bold text-white">{users.length}</span>
          </div>
          <div className="stat-card">
            <span className="text-muted text-sm">Credits in Circulation</span>
            <span className="text-3xl font-bold text-white">{totalCreditsInCirculation}</span>
          </div>
          <div className="stat-card">
            <span className="text-muted text-sm">Available Numbers</span>
            <span className="text-3xl font-bold text-success">{availableCount}</span>
          </div>
          <div className="stat-card">
            <span className="text-muted text-sm">Claimed Numbers</span>
            <span className="text-3xl font-bold text-primary-light">{claimedCount}</span>
          </div>
        </div>

        {deletedByUserCount > 0 && (
          <div className="card mb-6 flex items-center gap-3 py-3">
            <span className="badge bg-warning/10 text-warning border border-warning/20">
              Deleted by User
            </span>
            <span className="text-muted text-sm">
              {deletedByUserCount} number{deletedByUserCount !== 1 ? 's' : ''} were deleted by users and removed from circulation.
            </span>
          </div>
        )}

        {error && (
          <div className="bg-danger/10 border border-danger/30 text-danger text-sm rounded-lg px-4 py-3 mb-6">
            {error}
          </div>
        )}

        {/* ── Tabs ─────────────────────────────────────────────────────────── */}
        <div className="flex gap-2 border-b border-border mb-6 overflow-x-auto">
          {TABS.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors duration-150 whitespace-nowrap ${
                activeTab === tab.id
                  ? 'border-primary text-white'
                  : 'border-transparent text-muted hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="card text-center text-muted text-sm py-10">Loading admin data...</div>
        ) : (
          <>
            {/* ──────────────────────────────────────────────────────────────
                ALL USERS TAB
            ────────────────────────────────────────────────────────────── */}
            {activeTab === 'users' && (
              <section>
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
                  <h2 className="text-lg font-semibold text-white">
                    All Users ({filteredUsers.length})
                  </h2>
                  <div className="relative w-full sm:w-72">
                    <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z" />
                    </svg>
                    <input
                      type="text"
                      value={userSearch}
                      onChange={e => setUserSearch(e.target.value)}
                      placeholder="Search by email or user ID..."
                      className="input-field !pl-9"
                    />
                  </div>
                </div>

                {filteredUsers.length === 0 ? (
                  <div className="card text-center text-muted text-sm py-10">No users found.</div>
                ) : (
                  <div className="table-wrap">
                    <table className="app-table">
                      <thead>
                        <tr>
                          <th>User</th>
                          <th>Role</th>
                          <th>Credits</th>
                          <th>Joined</th>
                          <th>Adjust Credits</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredUsers.map(u => (
                          <UserRow key={u.id} user={u} onCreditsUpdated={fetchAll} />
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {/* ──────────────────────────────────────────────────────────────
                MANAGE NUMBERS TAB
                Shows ONLY available numbers.
                Claimed numbers are intentionally excluded — they appear in
                the Claimed Numbers tab instead.
            ────────────────────────────────────────────────────────────── */}
            {activeTab === 'numbers' && (
              <section>
                {/* Per-service stats */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
                  {serviceStats.map(s => (
                    <div key={s.code} className="card">
                      <h3 className="text-sm font-semibold text-white mb-2">{s.label}</h3>
                      <div className="flex items-center gap-4 text-sm">
                        <span className="text-muted">
                          Available: <span className="text-success font-semibold">{s.available}</span>
                        </span>
                        <span className="text-muted">
                          Claimed: <span className="text-primary-light font-semibold">{s.claimed}</span>
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Bulk Add Numbers */}
                <div className="card mb-6">
                  <h2 className="text-lg font-semibold text-white mb-1">Bulk Add Numbers</h2>
                  <p className="text-muted text-sm mb-4">
                    Paste one phone number per line. Blank lines and duplicates are skipped automatically.
                  </p>

                  {bulkError && (
                    <div className="bg-danger/10 border border-danger/30 text-danger text-sm rounded-lg px-4 py-3 mb-4">
                      {bulkError}
                    </div>
                  )}
                  {bulkResult && (
                    <div className="bg-success/10 border border-success/30 text-success text-sm rounded-lg px-4 py-3 mb-4 space-y-0.5">
                      <p>Successfully Added: {bulkResult.inserted}</p>
                      <p>Duplicates Skipped: {bulkResult.duplicates}</p>
                    </div>
                  )}

                  <form onSubmit={handleBulkAdd} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="input-label">Service</label>
                        <select
                          value={bulkService}
                          onChange={e => setBulkService(e.target.value)}
                          disabled={bulkAdding}
                          className="input-field"
                        >
                          {SERVICES.map(s => (
                            <option key={s.code} value={s.code}>{s.label}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="input-label">Country</label>
                        {bulkService === 'usa_virtual' ? (
                          <input
                            type="text"
                            value="🇺🇸 USA"
                            disabled
                            className="input-field bg-surface-light text-muted cursor-not-allowed"
                          />
                        ) : (
                          <select
                            value={bulkCountry}
                            onChange={e => setBulkCountry(e.target.value)}
                            disabled={bulkAdding}
                            className="input-field"
                          >
                            {COUNTRIES.map(c => (
                              <option key={c.code} value={c.code}>{c.flag} {c.label}</option>
                            ))}
                          </select>
                        )}
                      </div>
                      <div>
                        <label className="input-label">Price (credits per number)</label>
                        <input
                          type="number"
                          min="1"
                          value={bulkCost}
                          onChange={e => setBulkCost(e.target.value)}
                          disabled={bulkAdding}
                          className="input-field"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <label className="input-label">Phone Numbers (one per line)</label>
                      <textarea
                        value={bulkNumbersText}
                        onChange={e => setBulkNumbersText(e.target.value)}
                        placeholder={'+12025550111\n+12025550112\n+12025550113'}
                        disabled={bulkAdding}
                        rows={8}
                        className="input-field font-mono resize-y"
                        required
                      />
                    </div>

                    <button type="submit" disabled={bulkAdding} className="btn-primary">
                      {bulkAdding ? 'Adding...' : 'Add Numbers'}
                    </button>
                  </form>
                </div>

                {/* Delete All Available — toasts */}
                {deleteAllToast && (
                  <div className="bg-success/10 border border-success/30 text-success text-sm rounded-lg px-4 py-3 mb-4 animate-fade-in">
                    {deleteAllToast}
                  </div>
                )}
                {deleteAllError && (
                  <div className="bg-danger/10 border border-danger/30 text-danger text-sm rounded-lg px-4 py-3 mb-4 animate-fade-in">
                    {deleteAllError}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
                  {/* Heading: "Available Numbers" — makes it clear claimed are excluded */}
                  <h2 className="text-lg font-semibold text-white">
                    Available Numbers ({filteredPhoneNumbers.length})
                  </h2>

                  <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
                    <div className="relative w-full sm:w-72">
                      <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z" />
                      </svg>
                      <input
                        type="text"
                        value={numberSearch}
                        onChange={e => setNumberSearch(e.target.value)}
                        placeholder="Search number, service, or country..."
                        className="input-field !pl-9"
                      />
                    </div>
                    <button
                      onClick={handleDeleteAllAvailable}
                      disabled={deletingAll}
                      className="btn-danger whitespace-nowrap"
                      title="Permanently delete every available (unclaimed) phone number"
                    >
                      {deletingAll ? 'Deleting...' : 'Delete All Available Numbers'}
                    </button>
                  </div>
                </div>

                {filteredPhoneNumbers.length === 0 ? (
                  <div className="card text-center text-muted text-sm py-10">
                    {phoneNumbers.filter(n => n.status === 'available').length === 0
                      ? 'No available numbers. Use the Bulk Add form above to add some.'
                      : 'No available numbers match your search.'}
                  </div>
                ) : (
                  <div className="table-wrap">
                    <table className="app-table">
                      <thead>
                        <tr>
                          <th>Number</th>
                          <th>Service</th>
                          <th>Country</th>
                          <th>Cost</th>
                          <th>Status</th>
                          <th>Added</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredPhoneNumbers.map(n => (
                          <PhoneNumberRow
                            key={n.id}
                            phoneNumber={n}
                            onDeleted={handleNumberDeleted}
                          />
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {/* ──────────────────────────────────────────────────────────────
                CLAIMED NUMBERS TAB
                Shows claimed_numbers records (which user claimed what + when).
                "Delete All Claimed Numbers" purges these records only —
                phone_numbers.status stays 'claimed', credits are untouched.
            ────────────────────────────────────────────────────────────── */}
            {activeTab === 'claimed' && (
              <section>
                {/* Header row with Delete All button */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
                  <h2 className="text-lg font-semibold text-white">
                    All Claimed Numbers ({claimedNumbers.length})
                  </h2>
                  <button
                    onClick={handleDeleteAllClaimed}
                    disabled={deletingAllClaimed}
                    className="btn-danger whitespace-nowrap"
                    title="Permanently remove all claimed number records (no refunds)"
                  >
                    {deletingAllClaimed ? 'Deleting...' : 'Delete All Claimed Numbers'}
                  </button>
                </div>

                {/* Toasts for the claimed-delete action */}
                {deleteClaimedToast && (
                  <div className="bg-success/10 border border-success/30 text-success text-sm rounded-lg px-4 py-3 mb-4 animate-fade-in">
                    {deleteClaimedToast}
                  </div>
                )}
                {deleteClaimedError && (
                  <div className="bg-danger/10 border border-danger/30 text-danger text-sm rounded-lg px-4 py-3 mb-4 animate-fade-in">
                    {deleteClaimedError}
                  </div>
                )}

                {claimedNumbers.length === 0 ? (
                  <div className="card text-center text-muted text-sm py-10">
                    No numbers have been claimed yet.
                  </div>
                ) : (
                  <div className="table-wrap">
                    <table className="app-table">
                      <thead>
                        <tr>
                          <th>Number</th>
                          <th>Service</th>
                          <th>Country</th>
                          <th>Claimed By</th>
                          <th>Cost Paid</th>
                          <th>Claimed At</th>
                        </tr>
                      </thead>
                      <tbody>
                        {claimedNumbers.map(c => {
                          const service = getService(c.phone_numbers?.service)
                          const country = getCountry(c.phone_numbers?.country)
                          return (
                            <tr key={c.id}>
                              <td className="font-medium text-white tracking-wide">{c.number}</td>
                              <td><span className="badge-primary">{service.label}</span></td>
                              <td><span className="badge-muted">{country.flag} {country.label}</span></td>
                              <td className="text-muted">{c.users?.email ?? 'Unknown'}</td>
                              <td>
                                <span className="font-semibold text-white">{c.cost_paid}</span>
                                <span className="text-muted text-xs ml-1">
                                  credit{c.cost_paid !== 1 ? 's' : ''}
                                </span>
                              </td>
                              <td className="text-muted text-xs">
                                {new Date(c.claimed_at).toLocaleDateString('en-US', {
                                  month: 'short',
                                  day: 'numeric',
                                  year: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </main>
    </div>
  )
}