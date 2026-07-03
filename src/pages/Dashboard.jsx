import { useEffect, useState, useCallback } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import Navbar from '../components/Navbar'
import ClaimedNumberCard from '../components/ClaimedNumberCard'
import RefreshButton from '../components/RefreshButton'

// Each option maps to a (service, country) pair in phone_numbers.
// "USA Virtual" is the usa_virtual service (country = US).
const COUNTRY_OPTIONS = [
  { value: 'facebook:US',       label: 'USA',             flag: '🇺🇸', service: 'facebook',    country: 'US' },
  { value: 'usa_virtual:US',    label: 'USA Virtual',     flag: '🇺🇸', service: 'usa_virtual', country: 'US' },
  { value: 'facebook:CA',       label: 'Canada',          flag: '🇨🇦', service: 'facebook',    country: 'CA' },
  { value: 'facebook:GB',       label: 'United Kingdom',  flag: '🇬🇧', service: 'facebook',    country: 'GB' },
]

export default function Dashboard() {
  const { profile, credits, refreshProfile } = useAuth()

  // ── Buy Numbers state ─────────────────────────────────────────────────────
  const [selectedValue, setSelectedValue]   = useState(COUNTRY_OPTIONS[0].value)
  const [tiers, setTiers]                   = useState([])   // [{ cost, count }]
  const [selectedCost, setSelectedCost]     = useState(null) // cost of selected tier
  const [tiersLoading, setTiersLoading]     = useState(false)
  const [claiming, setClaiming]             = useState(false)
  const [claimError, setClaimError]         = useState('')
  const [claimSuccess, setClaimSuccess]     = useState('')

  // ── My Numbers state ──────────────────────────────────────────────────────
  const [claimedNumbers, setClaimedNumbers] = useState([])
  const [claimedLoading, setClaimedLoading] = useState(true)

  const selectedOption = COUNTRY_OPTIONS.find(o => o.value === selectedValue)

  // ── Fetch price tiers for the selected (service, country) ─────────────────
  // Groups available phone_numbers by cost, counts each group, sorts asc.
  const fetchTiers = useCallback(async (option) => {
    setTiersLoading(true)
    setTiers([])
    setSelectedCost(null)

    const { data, error } = await supabase
      .from('phone_numbers')
      .select('cost')
      .eq('status', 'available')
      .eq('service', option.service)
      .eq('country', option.country)

    if (!error && data) {
      const grouped = {}
      for (const row of data) {
        grouped[row.cost] = (grouped[row.cost] || 0) + 1
      }
      const list = Object.entries(grouped)
        .map(([cost, count]) => ({ cost: Number(cost), count }))
        .filter(t => t.count > 0)
        .sort((a, b) => a.cost - b.cost)

      setTiers(list)
      if (list.length > 0) setSelectedCost(list[0].cost)
    }

    setTiersLoading(false)
  }, [])

  // ── Fetch this user's claimed numbers (RLS scopes to current user) ────────
  const fetchClaimedNumbers = useCallback(async () => {
    const { data } = await supabase
      .from('claimed_numbers')
      .select('id, number, cost_paid, claimed_at, phone_numbers(service, country)')
      .order('claimed_at', { ascending: false })

    setClaimedNumbers(data || [])
    setClaimedLoading(false)
  }, [])

  // ── Full refresh (used by <RefreshButton>) ────────────────────────────────
  const handleRefresh = useCallback(async () => {
    await Promise.all([
      refreshProfile(),
      fetchTiers(selectedOption),
      fetchClaimedNumbers(),
    ])
  }, [refreshProfile, fetchTiers, fetchClaimedNumbers, selectedOption])

  // Reload tiers whenever the country/service selection changes.
  useEffect(() => {
    fetchTiers(selectedOption)
    setClaimError('')
    setClaimSuccess('')
  }, [selectedValue]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { fetchClaimedNumbers() }, [fetchClaimedNumbers])

  // ── Claim one number from the selected tier ───────────────────────────────
  const handleGetNumber = async () => {
    if (!selectedCost) { setClaimError('Please select a price tier.'); return }

    setClaimError('')
    setClaimSuccess('')
    setClaiming(true)

    try {
      const { data, error: rpcError } = await supabase.rpc('claim_phone_numbers_bulk', {
        p_service:  selectedOption.service,
        p_country:  selectedOption.country,
        p_quantity: 1,
      })

      if (rpcError) throw rpcError

      const num = Array.isArray(data?.numbers) ? data.numbers[0] : null
      setClaimSuccess(`Number ${num ? num.split('|')[0] : ''} claimed successfully!`)

      await Promise.all([
        refreshProfile(),
        fetchTiers(selectedOption),
        fetchClaimedNumbers(),
      ])

      setTimeout(() => setClaimSuccess(''), 4000)
    } catch (err) {
      const msg = err.message || 'Failed to claim number'
      if (msg.includes('Insufficient credits')) setClaimError('Insufficient Credits')
      else if (msg.includes('No numbers')) setClaimError('No numbers available for this selection right now.')
      else setClaimError(msg)
    } finally {
      setClaiming(false)
    }
  }

  const handleNumberDeleted = (id) => {
    setClaimedNumbers(prev => prev.filter(c => c.id !== id))
  }

  // ── Derived ───────────────────────────────────────────────────────────────
  const canClaim = selectedCost !== null && credits >= selectedCost && !claiming

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <main className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8">

        {/* ── Page header ─────────────────────────────────────────────────── */}
        <div className="flex items-start justify-between mb-8 gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white">Buy Numbers</h1>
            <p className="text-muted text-sm mt-1">
              Get virtual numbers for Facebook verification
            </p>
          </div>

          <div className="flex items-center gap-3">
            {/* Credit counter — mirrors the reference UI */}
            <div className="hidden sm:flex items-center gap-2 bg-surface border border-border rounded-lg px-3 py-1.5 text-sm">
              <span className="text-muted">Credits:</span>
              <span className="font-bold text-danger">{credits}</span>
            </div>
            <RefreshButton onRefresh={handleRefresh} />
          </div>
        </div>

        {/* ── Buy Numbers card ─────────────────────────────────────────────── */}
        <div className="card mb-8">

          {/* Service + Country row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">

            {/* Service — locked to Facebook */}
            <div>
              <label className="input-label">Service</label>
              <div className="input-field flex items-center gap-2.5 bg-surface-light cursor-not-allowed select-none">
                {/* Facebook "f" icon */}
                <span className="h-5 w-5 rounded bg-blue-600 flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
                  f
                </span>
                <span className="text-white flex-1">Facebook</span>
                {/* Lock icon */}
                <svg className="w-4 h-4 text-muted flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
              </div>
            </div>

            {/* Country dropdown */}
            <div>
              <label className="input-label">Country</label>
              <div className="relative">
                {/* Flag shown inside the select via overlay — real flag shown beside */}
                <div className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none text-base leading-none">
                  {selectedOption.flag}
                </div>
                <select
                  value={selectedValue}
                  onChange={e => setSelectedValue(e.target.value)}
                  className="input-field pl-9 pr-8 appearance-none"
                >
                  {COUNTRY_OPTIONS.map(o => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <svg
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted pointer-events-none"
                  fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
              </div>
            </div>
          </div>

          {/* ── Price tiers ─────────────────────────────────────────────────── */}
          <div className="mb-6">
            <p className="text-sm font-semibold text-white mb-3">Select Price Tier</p>

            {tiersLoading ? (
              <div className="flex items-center justify-center py-10 gap-2 text-muted text-sm">
                <div className="h-4 w-4 rounded-full border-2 border-primary border-t-transparent animate-spin" />
                Loading tiers…
              </div>
            ) : tiers.length === 0 ? (
              <div className="rounded-lg border border-border bg-surface-light text-center py-10 text-muted text-sm">
                No numbers available for this selection right now.
              </div>
            ) : (
              <div className="space-y-2">
                {tiers.map(tier => {
                  const isSelected = selectedCost === tier.cost
                  return (
                    <div
                      key={tier.cost}
                      onClick={() => setSelectedCost(tier.cost)}
                      role="radio"
                      aria-checked={isSelected}
                      tabIndex={0}
                      onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && setSelectedCost(tier.cost)}
                      className={`
                        flex items-center gap-3 px-4 py-3 rounded-lg border cursor-pointer
                        transition-colors duration-150 select-none outline-none
                        focus-visible:ring-2 focus-visible:ring-danger/50
                        ${isSelected
                          ? 'border-danger bg-danger/10'
                          : 'border-border bg-surface-light hover:border-muted hover:bg-surface'}
                      `}
                    >
                      {/* Custom radio dot */}
                      <div className={`
                        w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0
                        transition-colors duration-150
                        ${isSelected ? 'border-danger' : 'border-muted'}
                      `}>
                        {isSelected && (
                          <div className="w-2.5 h-2.5 rounded-full bg-danger" />
                        )}
                      </div>

                      <span className="text-sm">
                        <span className={isSelected ? 'text-white font-semibold' : 'text-white'}>
                          {tier.cost} credits
                        </span>
                        {' '}
                        <span className="text-muted">({tier.count} pcs)</span>
                      </span>

                      {/* Affordability warning inline */}
                      {credits < tier.cost && (
                        <span className="ml-auto text-xs text-danger/70 flex-shrink-0">
                          Not enough credits
                        </span>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Errors / success inside the card */}
          {claimError && (
            <div className="bg-danger/10 border border-danger/30 text-danger text-sm rounded-lg px-4 py-3 mb-4">
              {claimError}
            </div>
          )}
          {claimSuccess && (
            <div className="bg-success/10 border border-success/30 text-success text-sm rounded-lg px-4 py-3 mb-4">
              {claimSuccess}
            </div>
          )}

          {/* ── Get Number button ─────────────────────────────────────────── */}
          <button
            onClick={handleGetNumber}
            disabled={!canClaim || tiers.length === 0}
            className={`
              w-full flex items-center justify-center gap-2.5
              py-3.5 rounded-lg font-semibold text-base text-white
              transition-colors duration-150
              ${canClaim && tiers.length > 0
                ? 'bg-danger hover:bg-red-700 active:bg-red-800'
                : 'bg-danger/40 cursor-not-allowed'}
            `}
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
            </svg>
            {claiming ? 'Getting Number…' : 'Get Number'}
          </button>

          {/* Low-credits nudge below the button */}
          {!claiming && selectedCost !== null && credits < selectedCost && (
            <p className="text-center text-xs text-warning mt-3">
              You need {selectedCost} credits but only have {credits}. Contact an admin to top up.
            </p>
          )}
        </div>

        {/* ── My Numbers ──────────────────────────────────────────────────── */}
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-white">
              My Numbers
              {claimedNumbers.length > 0 && (
                <span className="ml-2 badge-muted">{claimedNumbers.length}</span>
              )}
            </h2>
          </div>

          {claimedLoading ? (
            <div className="card text-center text-muted text-sm py-10">
              Loading your numbers…
            </div>
          ) : claimedNumbers.length === 0 ? (
            <div className="card text-center text-muted text-sm py-10">
              You haven't claimed any numbers yet. Get one above to get started.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {claimedNumbers.map(claim => (
                <ClaimedNumberCard
                  key={claim.id}
                  claimedNumber={claim}
                  onDeleted={handleNumberDeleted}
                />
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  )
}