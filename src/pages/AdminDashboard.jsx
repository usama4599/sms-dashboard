import { useEffect, useState, useCallback, useMemo } from 'react'
import { supabase } from '../lib/supabaseClient'
import Navbar from '../components/Navbar'
import UserRow from '../components/UserRow'
import PhoneNumberRow from '../components/PhoneNumberRow'
import RefreshButton from '../components/RefreshButton'
import { SERVICES as FALLBACK_SERVICES } from '../lib/constants'
import { useServices } from '../lib/useServices'
import { usePaymentMethods } from '../lib/usePaymentMethods'

const TABS = [
  { id: 'users',    label: 'All Users' },
  { id: 'numbers',  label: 'Manage Products' },
  { id: 'claimed',  label: 'Sold Products' },
  { id: 'deposits', label: 'Deposit Requests' },
]

export default function AdminDashboard() {
  const { services: SERVICES, reloadServices } = useServices()
  const { methods: paymentMethods, reloadMethods } = usePaymentMethods()
  const [payEdits, setPayEdits] = useState({})
  const [newPay, setNewPay] = useState({ label: '', number: '', account_name: '' })
  const [payMsg, setPayMsg] = useState('')
  const [priceEdits, setPriceEdits] = useState({})
  const [priceMsg, setPriceMsg] = useState('')
  const [editingSvc, setEditingSvc] = useState(null)
  const [editSvcLabel, setEditSvcLabel] = useState('')
  const [editSvcIcon, setEditSvcIcon] = useState('')
  const [editSvcIconFile, setEditSvcIconFile] = useState(null)
  const getService = (code) => SERVICES.find(x => x.code === code) || { code, label: code }
  const [activeTab, setActiveTab] = useState('users')

  const [users,          setUsers]          = useState([])
  const [phoneNumbers,   setPhoneNumbers]   = useState([])
  const [claimedNumbers, setClaimedNumbers] = useState([])
  const [depositRequests, setDepositRequests] = useState([])
  const [loading,        setLoading]        = useState(true)
  const [error,          setError]          = useState('')

  // Search
  const [userSearch,   setUserSearch]   = useState('')
  const [numberSearch, setNumberSearch] = useState('')

  // Bulk add
  const [bulkService,     setBulkService]     = useState(FALLBACK_SERVICES[0].code)
  const [bulkCost,        setBulkCost]        = useState('1')
  const [bulkNumbersText, setBulkNumbersText] = useState('')
  const [bulkAdding,      setBulkAdding]      = useState(false)
  const [bulkError,       setBulkError]       = useState('')
  const [bulkResult,      setBulkResult]      = useState(null)

  // Delete all available
  const [deletingAll,    setDeletingAll]    = useState(false)
  const [deleteAllToast, setDeleteAllToast] = useState('')
  const [deleteAllError, setDeleteAllError] = useState('')

  // Delete all claimed
  const [deletingAllClaimed, setDeletingAllClaimed] = useState(false)
  const [deleteClaimedToast, setDeleteClaimedToast] = useState('')
  const [deleteClaimedError, setDeleteClaimedError] = useState('')

  // Settings tab
  const [currentSource,  setCurrentSource]  = useState('manual')
  const [pendingSource,  setPendingSource]  = useState('manual')
  const [savingSettings, setSavingSettings] = useState(false)
  const [settingsMsg,    setSettingsMsg]    = useState(null)

  const [newSvcLabel, setNewSvcLabel] = useState('')
  const [newSvcIcon, setNewSvcIcon] = useState(null)
  const [newSvcIconPreset, setNewSvcIconPreset] = useState('')
  const [newSvcBusy, setNewSvcBusy] = useState(false)
  const [newSvcMsg, setNewSvcMsg] = useState('')
  const handleAddService = async (e) => {
    e.preventDefault()
    const label = newSvcLabel.trim()
    if (!label) return
    setNewSvcBusy(true); setNewSvcMsg('')
    try {
      const code = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') + '_' + Math.random().toString(36).slice(2, 6)
      let iconUrl = newSvcIconPreset || null
      if (newSvcIcon) {
        const ext = (newSvcIcon.name.split('.').pop() || 'png').toLowerCase()
        const path = `${code}.${ext}`
        const { error: upErr } = await supabase.storage.from('service-icons').upload(path, newSvcIcon)
        if (upErr) throw upErr
        iconUrl = supabase.storage.from('service-icons').getPublicUrl(path).data.publicUrl
      }
      const { error } = await supabase.from('services').insert({ code, label, icon_url: iconUrl, sort_order: 100 + SERVICES.length })
      if (error) throw error
      await reloadServices()
      setBulkService(code)
      setNewSvcLabel(''); setNewSvcIcon(null); setNewSvcIconPreset('')
      setNewSvcMsg(`Service "${label}" add ho gayi — ab is me stock add karein, user side par show ho jayegi.`)
    } catch (err) { setNewSvcMsg('Error: ' + (err.message || 'service add nahi hui')) }
    finally { setNewSvcBusy(false) }
  }

  const handleDeleteService = async (svc) => {
    if (!window.confirm(`"${svc.label}" service delete kar dein? User dashboard se hat jayegi.`)) return
    const { error } = await supabase.from('services').update({ active: false }).eq('code', svc.code)
    if (error) { setNewSvcMsg('Error: ' + error.message); return }
    await reloadServices()
    setNewSvcMsg(`Service "${svc.label}" delete ho gayi — user side se hat gayi hai.`)
  }

  const savePaymentMethod = async (m) => {
    const edit = payEdits[m.id] || {}
    const { error } = await supabase.from('payment_methods').update({
      label: edit.label ?? m.label, number: edit.number ?? m.number, account_name: edit.account_name ?? m.account_name,
    }).eq('id', m.id)
    setPayMsg(error ? 'Error: ' + error.message : 'Payment method update ho gaya — user side par live hai.')
    if (!error) reloadMethods()
  }
  const deletePaymentMethod = async (m) => {
    if (!window.confirm(`"${m.label}" payment method delete kar dein?`)) return
    const { error } = await supabase.from('payment_methods').update({ active: false }).eq('id', m.id)
    setPayMsg(error ? 'Error: ' + error.message : 'Payment method delete ho gaya.')
    if (!error) reloadMethods()
  }
  const addPaymentMethod = async (e) => {
    e.preventDefault()
    const { error } = await supabase.from('payment_methods').insert({ ...newPay, sort_order: 100 + paymentMethods.length })
    setPayMsg(error ? 'Error: ' + error.message : 'Naya payment method add ho gaya — user side par live hai.')
    if (!error) { setNewPay({ label: '', number: '', account_name: '' }); reloadMethods() }
  }

  const updatePrice = async (service, oldCost) => {
    const key = `${service}|${oldCost}`
    const newCost = parseInt(priceEdits[key], 10)
    if (!newCost || newCost < 1) { setPriceMsg('Sahi price likhein (Rs).'); return }
    const { error } = await supabase.from('phone_numbers')
      .update({ cost: newCost })
      .eq('service', service).eq('cost', oldCost).eq('status', 'available')
    setPriceMsg(error ? 'Error: ' + error.message : `Price Rs ${oldCost} → Rs ${newCost} update ho gayi — user side par live hai.`)
    if (!error) fetchAll()
  }

  const saveServiceEdit = async () => {
    if (!editingSvc) return
    let iconUrl = editSvcIcon || editingSvc.icon_url
    if (editSvcIconFile) {
      const path = `${editingSvc.code}-${Date.now()}-${editSvcIconFile.name.replace(/[^a-zA-Z0-9.]/g, '_')}`
      const { error: upErr } = await supabase.storage.from('service-icons').upload(path, editSvcIconFile)
      if (upErr) { setNewSvcMsg('Icon upload error: ' + upErr.message); return }
      iconUrl = supabase.storage.from('service-icons').getPublicUrl(path).data.publicUrl
    }
    const { error } = await supabase.from('services')
      .update({ label: editSvcLabel.trim() || editingSvc.label, icon_url: iconUrl })
      .eq('code', editingSvc.code)
    if (error) { setNewSvcMsg('Error: ' + error.message); return }
    setEditingSvc(null); setEditSvcIconFile(null)
    await reloadServices()
    setNewSvcMsg('Service update ho gayi — user side par live hai.')
  }

  // ── Core data fetch ───────────────────────────────────────────────────────
  const fetchAll = useCallback(async () => {
    setError('')

    const [usersRes, numbersRes, claimedRes] = await Promise.all([
      supabase
        .from('users')
        .select('id, email, role, credits, created_at')
        .order('created_at', { ascending: false }),
      supabase
        .from('phone_numbers')
        .select('id, number, service, cost, status, created_at, deleted_by_user_id, deleted_at')
        .order('created_at', { ascending: false }),
      supabase
        .from('claimed_numbers')
        .select('id, number, cost_paid, claimed_at, service, user_id, users(email)')
        .eq('admin_hidden', false)
        .order('claimed_at', { ascending: false }),
    ])

    if (usersRes.error)   throw new Error(usersRes.error.message)
    setUsers(usersRes.data || [])

    if (numbersRes.error) throw new Error(numbersRes.error.message)
    setPhoneNumbers(numbersRes.data || [])

    if (claimedRes.error) throw new Error(claimedRes.error.message)
    setClaimedNumbers(claimedRes.data || [])
    const depRes = await supabase.from('deposit_requests').select('*').order('created_at', { ascending: false })
    setDepositRequests(depRes.data || [])

    setLoading(false)
  }, [])

  // ── Settings fetch ────────────────────────────────────────────────────────
  const fetchSettings = useCallback(async () => {
    const { data } = await supabase
      .from('app_settings')
      .select('value')
      .eq('key', 'number_source')
      .single()
    if (data?.value) {
      setCurrentSource(data.value)
      setPendingSource(data.value)
    }
  }, [])

  useEffect(() => {
    fetchAll()
    fetchSettings()
  }, [fetchAll, fetchSettings])

  // ── Save app settings ─────────────────────────────────────────────────────
  const handleSaveSettings = async () => {
    setSavingSettings(true)
    setSettingsMsg(null)
    const { error: updateError } = await supabase
      .from('app_settings')
      .update({ value: pendingSource })
      .eq('key', 'number_source')

    if (updateError) {
      setSettingsMsg({ text: `Failed to save: ${updateError.message}`, type: 'error' })
    } else {
      setCurrentSource(pendingSource)
      setSettingsMsg({ text: 'Settings saved. Users will see the new source on their next page load.', type: 'success' })
      setTimeout(() => setSettingsMsg(null), 4000)
    }
    setSavingSettings(false)
  }

  // ── Bulk Add ──────────────────────────────────────────────────────────────
  const handleBulkAdd = async (e) => {
    e.preventDefault()
    setBulkError('')
    setBulkResult(null)

    const lines = bulkNumbersText
      .split('\n').map(l => l.trim()).filter(l => l.length > 0)
    const parsedCost = parseInt(bulkCost, 10)

    if (lines.length === 0) { setBulkError('Please paste at least one product (one credential per line).'); return }
    if (isNaN(parsedCost) || parsedCost <= 0) { setBulkError('Cost must be a positive number'); return }

    setBulkAdding(true)
    try {
      const { data, error: rpcError } = await supabase.rpc('admin_bulk_add_products', {
        p_items: lines, p_service: bulkService, p_cost: parsedCost,
      })
      if (rpcError) throw rpcError
      setBulkResult({ inserted: data.inserted, duplicates: data.duplicates })
      setBulkNumbersText('')
      await fetchAll()
    } catch (err) {
      setBulkError(err.message || 'Failed to add products')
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
      setDeleteAllError('No available products to delete.')
      setTimeout(() => setDeleteAllError(''), 3000)
      return
    }
    if (!window.confirm('Delete all available products? This action cannot be undone.')) return
    setDeletingAll(true)
    try {
      const { data, error: rpcError } = await supabase.rpc('admin_delete_available_numbers')
      if (rpcError) throw rpcError
      await fetchAll()
      const count = data?.deleted_count ?? 0
      setDeleteAllToast(`Successfully deleted ${count} available product${count !== 1 ? 's' : ''}.`)
      setTimeout(() => setDeleteAllToast(''), 3500)
    } catch (err) {
      setDeleteAllError(err.message || 'Failed to delete available products')
      setTimeout(() => setDeleteAllError(''), 4000)
    } finally {
      setDeletingAll(false)
    }
  }

  // ── Delete All Claimed ────────────────────────────────────────────────────
  const handleDeleteAllClaimed = async () => {
    setDeleteClaimedError('')
    setDeleteClaimedToast('')
    if (claimedNumbers.length === 0) {
      setDeleteClaimedError('There are no sold products to delete.')
      setTimeout(() => setDeleteClaimedError(''), 3000)
      return
    }
    const confirmed = window.confirm(
      '⚠️ Delete All Sold Products?\n\n' +
      'This will remove ALL sold product records from the Admin Dashboard only.\n' +
      'Buyers will still see their products in their Orders.\n\n' +
      '• PKR will NOT be refunded.\n' +
      '• Products will NOT return to Available.\n' +
      '• This action cannot be undone.\n\n' +
      'Are you sure?'
    )
    if (!confirmed) return
    setDeletingAllClaimed(true)
    try {
      const { data, error: rpcError } = await supabase.rpc('admin_delete_all_claimed_numbers')
      if (rpcError) throw rpcError
      setClaimedNumbers([])
      const count = data?.deleted_count ?? 0
      setDeleteClaimedToast(`All sold products deleted successfully. (${count} record${count !== 1 ? 's' : ''} removed)`)
      setTimeout(() => setDeleteClaimedToast(''), 4000)
    } catch (err) {
      setDeleteClaimedError(err.message || 'Failed to delete sold products')
      setTimeout(() => setDeleteClaimedError(''), 4000)
    } finally {
      setDeletingAllClaimed(false)
    }
  }

  // ── Derived stats ─────────────────────────────────────────────────────────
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
    return users.filter(u => u.email?.toLowerCase().includes(q) || u.id?.toLowerCase().includes(q))
  }, [users, userSearch])

  const filteredPhoneNumbers = useMemo(() => {
    const availableOnly = phoneNumbers.filter(n => n.status === 'available')
    const q = numberSearch.trim().toLowerCase()
    if (!q) return availableOnly
    return availableOnly.filter(n => {
      const serviceLabel = getService(n.service).label.toLowerCase()
      return (
        n.number?.toLowerCase().includes(q) ||
        n.service?.toLowerCase().includes(q) ||
        serviceLabel.includes(q)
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
            <p className="text-muted text-sm mt-1">Manage users, credits, and product stock.</p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <RefreshButton onRefresh={fetchAll} />
          </div>
        </div>

        {/* ── Stat cards ───────────────────────────────────────────────────── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <div className="stat-card">
            <span className="text-muted text-sm">Total Users</span>
            <span className="text-3xl font-bold text-white">{users.length}</span>
          </div>
          <div className="stat-card">
            <span className="text-muted text-sm">PKR in Circulation</span>
            <span className="text-3xl font-bold text-white">{totalCreditsInCirculation}</span>
          </div>
          <div className="stat-card">
            <span className="text-muted text-sm">Available Products</span>
            <span className="text-3xl font-bold text-success">{availableCount}</span>
          </div>
          <div className="stat-card">
            <span className="text-muted text-sm">Sold Products</span>
            <span className="text-3xl font-bold text-primary-light">{claimedCount}</span>
          </div>
        </div>

        {/* ── Deleted-by-user banner ───────────────────────────────────────── */}
        {deletedByUserCount > 0 && (
          <div className="card mb-6 flex items-center gap-3 py-3">
            <span className="badge bg-warning/10 text-warning border border-warning/20">Deleted by User</span>
            <span className="text-muted text-sm">
              {deletedByUserCount} product{deletedByUserCount !== 1 ? 's' : ''} were deleted by users and removed from circulation.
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
            {/* ── ALL USERS ─────────────────────────────────────────────── */}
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
                          <th>PKR Balance</th>
                          <th>Joined</th>
                          <th>Adjust PKR</th>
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

            {/* ── MANAGE NUMBERS ────────────────────────────────────────── */}
            {activeTab === 'numbers' && (
              <section>
                {/* Per-service quick stats */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                  {serviceStats.map(s => (
                    <div key={s.code} className="card">
                      <h3 className="text-sm font-semibold text-white mb-2">{s.label}</h3>
                      <div className="flex items-center gap-4 text-sm">
                        <span className="text-muted">
                          Available: <span className="text-success font-semibold">{s.available}</span>
                        </span>
                        <span className="text-muted">
                          Sold: <span className="text-primary-light font-semibold">{s.claimed}</span>
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Bulk Add Numbers */}
                <div className="card mb-6">
                  <h2 className="text-lg font-semibold text-white mb-1">Bulk Add Products</h2>
                  <p className="text-muted text-sm mb-4">
                    Paste one credential per line. Blank lines and duplicates are skipped automatically. Users only see the stock count and price — the credential is revealed after they buy.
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

                  <form onSubmit={handleAddService} className="space-y-3 mb-8 rounded-2xl border border-border bg-surface-light p-4">
                    <h3 className="font-bold text-white">➕ Add New Service</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div><label className="input-label">Service Name</label>
                        <input value={newSvcLabel} onChange={e => setNewSvcLabel(e.target.value)} placeholder="e.g. FB Simple Very Old IDs" className="input-field" required /></div>
                      <div><label className="input-label">Icon upload (optional)</label>
                        <input type="file" accept="image/*" onChange={e => setNewSvcIcon(e.target.files?.[0] || null)} className="input-field" /></div>
                    </div>
                    <div>
                      <label className="input-label">Ya in icons me se choose karein</label>
                      <div className="flex flex-wrap gap-2 mt-1">
                        {['facebook_simple_ids','fb_verified_ids','fb_confirm_location_ids','usa_virtual','usa_physical_numbers','whatsapp_numbers','tiktok_numbers','gmail_ids','wallet','vpn','hotmail','outlook'].map(ic => {
                          const url = `/icons/${ic}.png`
                          const selected = newSvcIconPreset === url && !newSvcIcon
                          return (
                            <button type="button" key={ic} onClick={() => { setNewSvcIconPreset(url); setNewSvcIcon(null) }}
                              className={`rounded-xl border-2 p-2 bg-surface ${selected ? 'border-primary shadow-glow' : 'border-border hover:border-primary/50'}`}
                              title={ic}>
                              <img src={url} alt="" className="h-10 w-10 object-contain" />
                            </button>
                          )
                        })}
                      </div>
                      {newSvcIcon && <p className="text-xs text-muted mt-1">Uploaded icon use hoga: {newSvcIcon.name}</p>}
                    </div>
                    {newSvcMsg && <p className="text-sm text-primary font-semibold">{newSvcMsg}</p>}
                    <button type="submit" disabled={newSvcBusy} className="btn-primary disabled:opacity-50">{newSvcBusy ? 'Adding...' : 'Add Service'}</button>
                    <div className="flex flex-wrap gap-2 pt-2">
                      {SERVICES.map(svc => (
                        <span key={svc.code} className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-white">
                          {svc.icon_url && <img src={svc.icon_url} alt="" className="h-4 w-4 object-contain" />}
                          {svc.label}
                          <button type="button" onClick={() => { setEditingSvc(svc); setEditSvcLabel(svc.label); setEditSvcIcon(svc.icon_url || ''); setEditSvcIconFile(null) }} title="Edit service" className="hover:opacity-70">✏️</button>
                          <button type="button" onClick={() => handleDeleteService(svc)} title="Delete service" className="text-danger font-bold hover:opacity-70">🗑</button>
                        </span>
                      ))}
                    </div>
                    {editingSvc && (
                      <div className="rounded-xl border border-primary/40 bg-surface p-3 space-y-2">
                        <p className="text-sm font-bold text-white">✏️ Edit: {editingSvc.label}</p>
                        <input value={editSvcLabel} onChange={e => setEditSvcLabel(e.target.value)} className="input-field w-full" placeholder="Service name" />
                        <div className="flex flex-wrap gap-2">
                          {['facebook_simple_ids','fb_verified_ids','fb_confirm_location_ids','usa_virtual','usa_physical_numbers','whatsapp_numbers','tiktok_numbers','gmail_ids','wallet','vpn','hotmail','outlook'].map(ic => {
                            const url = `/icons/${ic}.png`
                            return (
                              <button type="button" key={ic} onClick={() => { setEditSvcIcon(url); setEditSvcIconFile(null) }}
                                className={`rounded-xl border-2 p-2 bg-surface ${editSvcIcon === url && !editSvcIconFile ? 'border-primary shadow-glow' : 'border-border hover:border-primary/50'}`}>
                                <img src={url} alt="" className="h-8 w-8 object-contain" />
                              </button>
                            )
                          })}
                        </div>
                        <input type="file" accept="image/*" onChange={e => setEditSvcIconFile(e.target.files?.[0] || null)} className="input-field w-full" />
                        <div className="flex gap-2">
                          <button type="button" onClick={saveServiceEdit} className="btn-primary !px-4 !py-2">Save</button>
                          <button type="button" onClick={() => setEditingSvc(null)} className="btn-secondary !px-4 !py-2">Cancel</button>
                        </div>
                      </div>
                    )}
                  </form>

                  <form onSubmit={handleBulkAdd} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                        <label className="input-label">Price (PKR per product)</label>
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
                      <label className="input-label">Products (one credential per line)</label>
                      <textarea
                        value={bulkNumbersText}
                        onChange={e => setBulkNumbersText(e.target.value)}
                        placeholder={'email1@example.com|password1\nemail2@example.com|password2'}
                        disabled={bulkAdding}
                        rows={8}
                        className="input-field font-mono resize-y"
                        required
                      />
                    </div>

                    <button type="submit" disabled={bulkAdding} className="btn-primary">
                      {bulkAdding ? 'Adding...' : 'Add Products'}
                    </button>
                  </form>
                </div>

                {/* Delete All Available toasts */}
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
                  <h2 className="text-lg font-semibold text-white">
                    Available Products ({filteredPhoneNumbers.length})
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
                        placeholder="Search credential or service..."
                        className="input-field !pl-9"
                      />
                    </div>
                    <button
                      onClick={handleDeleteAllAvailable}
                      disabled={deletingAll}
                      className="btn-danger whitespace-nowrap"
                      title="Permanently delete every available (unsold) product"
                    >
                      {deletingAll ? 'Deleting...' : 'Delete All Available Products'}
                    </button>
                  </div>
                </div>

                {filteredPhoneNumbers.length === 0 ? (
                  <div className="card text-center text-muted text-sm py-10">
                    {phoneNumbers.filter(n => n.status === 'available').length === 0
                      ? 'No available products. Use the Bulk Add form above to add stock.'
                      : 'No available products match your search.'}
                  </div>
                ) : (
                  <div className="table-wrap">
                    <table className="app-table">
                      <thead>
                        <tr>
                          <th>Credential</th>
                          <th>Service</th>
                          <th>Price</th>
                          <th>Status</th>
                          <th>Added</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredPhoneNumbers.map(n => (
                          <PhoneNumberRow key={n.id} phoneNumber={n} onDeleted={handleNumberDeleted} serviceLabel={SERVICES.find(x => x.code === n.service)?.label} serviceIcon={SERVICES.find(x => x.code === n.service)?.icon_url} />
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {/* ── CLAIMED NUMBERS ───────────────────────────────────────── */}
            {activeTab === 'claimed' && (
              <section>
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
                  <h2 className="text-lg font-semibold text-white">
                    All Sold Products ({claimedNumbers.length})
                  </h2>
                  <button
                    onClick={handleDeleteAllClaimed}
                    disabled={deletingAllClaimed}
                    className="btn-danger whitespace-nowrap"
                    title="Permanently remove all sold product records (no refunds)"
                  >
                    {deletingAllClaimed ? 'Deleting...' : 'Delete All Sold Products'}
                  </button>
                </div>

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
                    No products have been sold yet.
                  </div>
                ) : (
                  <div className="table-wrap">
                    <table className="app-table">
                      <thead>
                        <tr>
                          <th>Credential</th>
                          <th>Service</th>
                          <th>Bought By</th>
                          <th>Price Paid</th>
                          <th>Sold At</th>
                        </tr>
                      </thead>
                      <tbody>
                        {claimedNumbers.map(c => {
                          const service = getService(c.service)
                          return (
                            <tr key={c.id}>
                              <td className="font-medium text-white tracking-wide">{c.number}</td>
                              <td><span className="badge-primary">{service.label}</span></td>
                              <td className="text-muted">{c.users?.email ?? 'Unknown'}</td>
                              <td>
                                <span className="font-semibold text-white">{c.cost_paid}</span>
                                <span className="text-muted text-xs ml-1">
                                  credit{c.cost_paid !== 1 ? 's' : ''}
                                </span>
                              </td>
                              <td className="text-muted text-xs">
                                {new Date(c.claimed_at).toLocaleDateString('en-US', {
                                  month: 'short', day: 'numeric', year: 'numeric',
                                  hour: '2-digit', minute: '2-digit',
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

            {/* ── SETTINGS ──────────────────────────────────────────────── */}
            {activeTab === 'deposits' && (
              <div className="card">
                <div className="rounded-2xl border border-border bg-surface-light p-4 mb-6">
                  <h3 className="font-bold text-white mb-3">💳 Payment Methods (edit / add)</h3>
                  {paymentMethods.map(m => (
                    <div key={m.id} className="grid grid-cols-1 sm:grid-cols-4 gap-2 mb-2">
                      <input defaultValue={m.label} onChange={e => setPayEdits(x => ({ ...x, [m.id]: { ...x[m.id], label: e.target.value } }))} className="input-field" placeholder="Method name" />
                      <input defaultValue={m.number} onChange={e => setPayEdits(x => ({ ...x, [m.id]: { ...x[m.id], number: e.target.value } }))} className="input-field" placeholder="Number" />
                      <input defaultValue={m.account_name} onChange={e => setPayEdits(x => ({ ...x, [m.id]: { ...x[m.id], account_name: e.target.value } }))} className="input-field" placeholder="Account name" />
                      <div className="flex gap-2">
                        <button onClick={() => savePaymentMethod(m)} className="btn-primary !px-4 !py-2">Save</button>
                        <button onClick={() => deletePaymentMethod(m)} className="btn-secondary !px-3 !py-2" title="Delete">🗑</button>
                      </div>
                    </div>
                  ))}
                  <form onSubmit={addPaymentMethod} className="grid grid-cols-1 sm:grid-cols-4 gap-2 mt-3">
                    <input value={newPay.label} onChange={e => setNewPay({ ...newPay, label: e.target.value })} className="input-field" placeholder="New method (e.g. Bank)" required />
                    <input value={newPay.number} onChange={e => setNewPay({ ...newPay, number: e.target.value })} className="input-field" placeholder="Number / IBAN" required />
                    <input value={newPay.account_name} onChange={e => setNewPay({ ...newPay, account_name: e.target.value })} className="input-field" placeholder="Account name" />
                    <button type="submit" className="btn-primary !px-4 !py-2">➕ Add Method</button>
                  </form>
                  {payMsg && <p className="text-sm text-primary font-semibold mt-2">{payMsg}</p>}
                </div>
                <h2 className="text-lg font-semibold text-white mb-4">Deposit Requests ({depositRequests.filter(d => d.status === 'pending').length} pending)</h2>
                {depositRequests.length === 0 ? (
                  <p className="text-sm text-muted">No deposit requests yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead><tr className="text-left text-muted text-xs uppercase">
                        <th className="py-2 pr-3">User</th><th className="py-2 pr-3">Amount</th><th className="py-2 pr-3">Method</th>
                        <th className="py-2 pr-3">Sender Number</th><th className="py-2 pr-3">Transaction ID</th>
                        <th className="py-2 pr-3">Screenshot</th><th className="py-2 pr-3">Date</th><th className="py-2 pr-3">Status</th><th className="py-2">Action</th>
                      </tr></thead>
                      <tbody>
                        {depositRequests.map(d => (
                          <tr key={d.id} className="border-t border-border">
                            <td className="py-2.5 pr-3 text-white">{d.email || d.user_id}</td>
                            <td className="py-2.5 pr-3 font-semibold text-white">Rs {d.amount}</td>
                            <td className="py-2.5 pr-3 text-muted">{d.method}</td>
                            <td className="py-2.5 pr-3 text-muted">{d.sender_number}</td>
                            <td className="py-2.5 pr-3 text-muted">{d.transaction_id}</td>
                            <td className="py-2.5 pr-3">{d.screenshot_url ? <a href={d.screenshot_url} target="_blank" rel="noreferrer" className="text-primary font-semibold">View</a> : <span className="text-muted">—</span>}</td>
                            <td className="py-2.5 pr-3 text-muted">{new Date(d.created_at).toLocaleDateString()}</td>
                            <td className="py-2.5 pr-3"><span className={d.status === 'approved' ? 'badge-success' : d.status === 'rejected' ? 'badge-muted' : 'badge-primary'}>{d.status}</span></td>
                            <td className="py-2.5">
                              {d.status === 'pending' && (
                                <div className="flex gap-2">
                                  <button className="btn-success !px-3 !py-1.5 text-xs" onClick={async () => {
                                    if (!window.confirm(`Approve Rs ${d.amount} deposit? Balance user ke account me add ho jayega.`)) return
                                    const { error } = await supabase.rpc('admin_approve_deposit', { p_id: d.id })
                                    if (error) alert(error.message); else fetchAll()
                                  }}>Approve</button>
                                  <button className="btn-danger !px-3 !py-1.5 text-xs" onClick={async () => {
                                    if (!window.confirm('Reject this deposit request?')) return
                                    const { error } = await supabase.rpc('admin_reject_deposit', { p_id: d.id })
                                    if (error) alert(error.message); else fetchAll()
                                  }}>Reject</button>
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'settings' && (
              <section>
                <div className="max-w-lg">
                  <div className="card mb-4">
                    <h2 className="text-base font-semibold text-white mb-1">Product Source</h2>
                    <p className="text-muted text-sm mb-5">
                      Controls which purchasing system all users see on their dashboard.
                      Changing this takes effect immediately on the next page load.
                    </p>

                    {settingsMsg && (
                      <div className={`text-sm rounded-lg px-4 py-3 mb-4 border ${
                        settingsMsg.type === 'error'
                          ? 'bg-danger/10 border-danger/30 text-danger'
                          : 'bg-success/10 border-success/30 text-success'
                      }`}>
                        {settingsMsg.text}
                      </div>
                    )}

                    <div className="space-y-3 mb-6">
                      {[
                        {
                          value: 'manual',
                          label: 'Manual Products',
                          desc:  'Use the built-in product stock. Admin adds credentials via Bulk Add. Users buy from the available stock and the credential is revealed after payment.',
                        },
                        {
                          value: 'smsotps',
                          label: 'SMSOTPS API',
                          desc:  'Purchase live numbers from the SMSOTPS API on demand. Users select network, country and service. Requires SMSOTPS_API_KEY in Supabase Secrets.',
                        },
                      ].map(opt => {
                        const isSelected = pendingSource === opt.value
                        const isActive   = currentSource === opt.value
                        return (
                          <div
                            key={opt.value}
                            onClick={() => setPendingSource(opt.value)}
                            role="radio"
                            aria-checked={isSelected}
                            tabIndex={0}
                            onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && setPendingSource(opt.value)}
                            className={`
                              flex items-start gap-3 px-4 py-4 rounded-lg border cursor-pointer
                              transition-colors duration-150 outline-none
                              focus-visible:ring-2 focus-visible:ring-primary/50
                              ${isSelected ? 'border-primary bg-primary/10' : 'border-border bg-surface-light hover:border-muted'}
                            `}
                          >
                            <div className={`
                              w-5 h-5 rounded-full border-2 flex-shrink-0 flex items-center
                              justify-center mt-0.5 transition-colors duration-150
                              ${isSelected ? 'border-primary' : 'border-muted'}
                            `}>
                              {isSelected && <div className="w-2.5 h-2.5 rounded-full bg-primary" />}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="text-sm font-semibold text-white">{opt.label}</p>
                                {isActive && (
                                  <span className="badge-success text-xs">Currently active</span>
                                )}
                              </div>
                              <p className="text-xs text-muted mt-0.5 leading-relaxed">{opt.desc}</p>
                            </div>
                          </div>
                        )
                      })}
                    </div>

                    <button
                      onClick={handleSaveSettings}
                      disabled={savingSettings || pendingSource === currentSource}
                      className="btn-primary"
                    >
                      {savingSettings ? 'Saving…' : 'Save Settings'}
                    </button>

                    {pendingSource === currentSource && (
                      <p className="text-xs text-muted mt-2">No changes to save.</p>
                    )}
                  </div>
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  )
}
