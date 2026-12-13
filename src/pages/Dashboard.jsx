import { useEffect, useState, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import Navbar from '../components/Navbar'
import ClaimedNumberCard from '../components/ClaimedNumberCard'
import PurchasedNumberCard from '../components/PurchasedNumberCard'
import RefreshButton from '../components/RefreshButton'
import { SERVICES } from '../lib/constants'
import { useInterval } from '../hooks/useInterval'
import { getBalance as getSmsotpsBalance, getOffers } from '../services/smsotpsService'
import { buyNumber, getOtpStatus, loadPurchases } from '../services/smsotpsPhase2Service'
import { applyPricingToOffers, getPricingRules } from '../services/pricingService'          // ← NEW
import { isPurchaseExpired } from '../utils/purchaseExpiry'                                  // ← NEW Phase 3A

// ── Provider display mapping ───────────────────────────────────────────────────
const PROVIDER_LABELS = { a: 'Gamma', b: 'Beta', d: 'Alpha' }

const VISIBLE_PROVIDERS = [
  { code: 'd', label: 'Alpha' },
  { code: 'b', label: 'Beta'  },
  { code: 'a', label: 'Gamma' },
]


function normalizeOffers(raw) {
  if (!Array.isArray(raw)) return []
  return raw.flatMap(o => {
    if (o.operator !== undefined) {
      return [{ operator: o.operator, price: o.price, available: o.available }]
    }
    if (o.name !== undefined && Array.isArray(o.offers)) {
      return o.offers.map(inner => ({
        operator: o.name, price: inner.price, available: inner.count,
      }))
    }
    return []
  }).filter(o => (o.available ?? 1) > 0)
}

function friendlyError(raw) {
  if (!raw) return 'Something went wrong. Please try again.'
  const lower = raw.toLowerCase()
  if (lower.includes('insufficient credit'))                   return 'Insufficient Credits'
  if (lower.includes('balance') || lower.includes('credit'))  return 'Insufficient balance. Please top up and try again.'
  if (lower.includes('available') || lower.includes('no numbers')) return 'No numbers are available for this selection right now. Try a different country or service.'
  if (lower.includes('timeout') || lower.includes('network'))  return 'Connection issue. Please check your internet and try again.'
  if (lower.includes('invalid') || lower.includes('auth'))     return 'Service temporarily unavailable. Please contact support.'
  if (lower.includes('rate limit'))                            return 'Too many requests. Please wait a moment and try again.'
  return 'Unable to complete request. Please try again.'
}

function Skeleton({ className = '' }) {
  return <div className={`animate-pulse bg-surface-light rounded-lg ${className}`} />
}
function DropdownSkeleton() {
  return <div><Skeleton className="h-3.5 w-20 mb-1.5" /><Skeleton className="h-10 w-full" /></div>
}
function PriceSkeleton() {
  return (
    <div className="grid grid-cols-3 gap-3 mt-4">
      {[1,2,3].map(i => (
        <div key={i} className="bg-surface-light border border-border rounded-lg px-4 py-3">
          <Skeleton className="h-3 w-16 mb-2" />
          <Skeleton className="h-5 w-24" />
        </div>
      ))}
    </div>
  )
}

export default function Dashboard() {
  const { profile, credits, refreshProfile } = useAuth()
  const navigate = useNavigate()

  const [numberSource,  setNumberSource]  = useState('manual')
  const [sourceLoading, setSourceLoading] = useState(true)

  const [claimError,   setClaimError]   = useState('')
  const [claimSuccess, setClaimSuccess] = useState('')

  // Manual mode (products)
  const [stock,         setStock]         = useState([])
  const [stockLoading,  setStockLoading]  = useState(true)
  const [buyingService, setBuyingService] = useState(null)
  const [claimedNumbers,  setClaimedNumbers]  = useState([])
  const [claimedLoading,  setClaimedLoading]  = useState(true)

  // SMSOTPS mode
  const [smsProvider,          setSmsProvider]          = useState('d')
  const [smsCountries,         setSmsCountries]         = useState({})
  const [smsServices,          setSmsServices]          = useState({})
  const [smsSelectedCountry,   setSmsSelectedCountry]   = useState('')
  const [smsSelectedService,   setSmsSelectedService]   = useState('')
  const [smsOffers,            setSmsOffers]            = useState([])
  const [smsSelectedOffer,     setSmsSelectedOffer]     = useState(null)
  const [smsCountriesLoading,  setSmsCountriesLoading]  = useState(false)
  const [smsServicesLoading,   setSmsServicesLoading]   = useState(false)
  const [smsOffersLoading,     setSmsOffersLoading]     = useState(false)
  const [smsBuying,            setSmsBuying]            = useState(false)
  const [smsPurchases,         setSmsPurchases]         = useState([])
  const [smsPurchasesLoading,  setSmsPurchasesLoading]  = useState(false)
  const [smsBalance,           setSmsBalance]           = useState(null)
  const [smsCurrency,          setSmsCurrency]          = useState(null)
  const [smsOffersError,       setSmsOffersError]       = useState('')

  const pollingRef = useRef(false)

  // Offers now carry both sellingPrice (shown to user) and providerCost (never rendered)
  // lowestPrice reads sellingPrice — provider cost is never surfaced to user
  const lowestPrice = smsOffers.length > 0
    ? Math.min(...smsOffers.map(o => o.sellingPrice ?? Number(o.price))).toFixed(2)
    : null

  const totalAvailable = smsOffers.length > 0
    ? smsOffers.reduce((sum, o) => sum + (Number(o.available) || 0), 0)
    : 0

  const loadNumberSource = useCallback(async () => {
    const { data } = await supabase
      .from('app_settings').select('value').eq('key', 'number_source').single()
    if (data?.value) setNumberSource(data.value)
    setSourceLoading(false)
  }, [])

  // Stock counts + prices only — credentials are never sent to the
  // browser before purchase (enforced in the database, not just the UI).
  const fetchStock = useCallback(async () => {
    setStockLoading(true)
    const { data, error } = await supabase.rpc('get_product_stock')
    if (!error) setStock(data || [])
    setStockLoading(false)
  }, [])

  const fetchClaimedNumbers = useCallback(async () => {
    const { data } = await supabase
      .from('claimed_numbers')
      .select('id, number, cost_paid, claimed_at, service')
      .order('claimed_at', { ascending: false })
    setClaimedNumbers(data || [])
    setClaimedLoading(false)
  }, [])

  const fetchSmsBalance = useCallback(async () => {
    const result = await getSmsotpsBalance()
    if (result.ok) { setSmsBalance(result.balance); setSmsCurrency(result.currency) }
  }, [])

  // ── Countries: derived from pricing_rules for the selected network ──────────
  // A rule with country_id = NULL is a wildcard ("all countries"). If the
  // network has any wildcard-country rule, every country known to the
  // pricing_rules table (across all networks) becomes selectable for it.
  const fetchSmsCountries = useCallback(async (prov) => {
    setSmsCountriesLoading(true)
    setSmsCountries({})
    setSmsSelectedCountry('')
    setSmsOffers([])
    setSmsSelectedOffer(null)
    setSmsOffersError('')
    try {
      const rules = await getPricingRules()
      const networkRules = rules.filter(r => r.provider === prov)
      const hasWildcardCountry = networkRules.some(r => !r.country_id)

      // IMPORTANT: country IDs are provider-specific (Alpha/Beta/Gamma each
      // have their own ID namespace). Only ever build the known-country list
      // from rules that belong to THIS provider — never from other networks.
      const knownCountries = {}
      networkRules.forEach(r => {
        if (r.country_id) knownCountries[r.country_id] = { name: r.country_name || r.country_id }
      })

      let available = {}
      if (hasWildcardCountry) {
        available = knownCountries
      } else {
        networkRules.forEach(r => {
          if (r.country_id) available[r.country_id] = knownCountries[r.country_id]
        })
      }
      setSmsCountries(available)
    } catch { setSmsCountries({}) }
    setSmsCountriesLoading(false)
  }, [])

  // ── Services: derived from pricing_rules for the selected network + country ─
  // A rule with service_code = NULL is a wildcard ("all services"). Only rules
  // that apply to the chosen country (exact match or a country-wildcard rule)
  // are considered.
  const fetchSmsServices = useCallback(async (prov, countryId) => {
    if (!countryId) {
      setSmsServices({})
      setSmsSelectedService('')
      setSmsOffers([])
      setSmsSelectedOffer(null)
      return
    }
    setSmsServicesLoading(true)
    setSmsServices({})
    setSmsSelectedService('')
    setSmsOffers([])
    setSmsSelectedOffer(null)
    setSmsOffersError('')
    try {
      const rules = await getPricingRules()
      const networkRules = rules.filter(r => r.provider === prov)
      const relevant = networkRules.filter(r => r.country_id === countryId || !r.country_id)
      const hasWildcardService = relevant.some(r => !r.service_code)

      // IMPORTANT: service codes are also provider-specific — only ever build
      // the known-service list from rules that belong to THIS provider.
      const knownServices = {}
      networkRules.forEach(r => {
        if (r.service_code) knownServices[r.service_code] = r.service_name || r.service_code
      })

      let available = {}
      if (hasWildcardService) {
        available = knownServices
      } else {
        relevant.forEach(r => {
          if (r.service_code) available[r.service_code] = knownServices[r.service_code]
        })
      }
      setSmsServices(available)
    } catch { setSmsServices({}) }
    setSmsServicesLoading(false)
  }, [])

  // ── Fetch offers and apply pricing layer ────────────────────────────────────
  const fetchSmsOffers = useCallback(async (service, country, prov) => {
    if (!service || !country) { setSmsOffers([]); setSmsSelectedOffer(null); return }
    setSmsOffersLoading(true)
    setSmsOffersError('')
    try {
      const result     = await getOffers(service, country, prov)
      const normalized = normalizeOffers(result.offers)

      // ── PRICING LAYER ────────────────────────────────────────────────────
      // applyPricingToOffers adds sellingPrice to each offer.
      // providerCost is also attached but NEVER rendered in the user UI.
      const priced = await applyPricingToOffers(normalized, prov, country, service)
      // ─────────────────────────────────────────────────────────────────────

      setSmsOffers(priced)
      setSmsSelectedOffer(priced[0] ?? null)
    } catch {
      setSmsOffers([])
      setSmsSelectedOffer(null)
      setSmsOffersError('Unable to fetch pricing. Please try again.')
    }
    setSmsOffersLoading(false)
  }, [])

  const fetchSmsPurchases = useCallback(async () => {
    setSmsPurchasesLoading(true)
    try {
      const data = await loadPurchases()
      setSmsPurchases(data)
    } catch (e) { console.error('Failed to load purchases:', e) }
    setSmsPurchasesLoading(false)
  }, [])

  const handleRefresh = useCallback(async () => {
    await loadNumberSource()
    if (numberSource === 'manual') {
      await Promise.all([refreshProfile(), fetchStock(), fetchClaimedNumbers()])
    } else {
      await Promise.all([
        refreshProfile(), fetchSmsBalance(),
        fetchSmsCountries(smsProvider), fetchSmsServices(smsProvider, smsSelectedCountry), fetchSmsPurchases(),
      ])
    }
  }, [numberSource, refreshProfile, fetchStock, fetchClaimedNumbers,
      fetchSmsBalance, fetchSmsCountries, fetchSmsServices, fetchSmsPurchases,
      smsProvider, smsSelectedCountry, loadNumberSource])

  const pollWaiting = useCallback(async () => {
    if (pollingRef.current) return
    const waiting = smsPurchases.filter(p => p.status === 'waiting' && !isPurchaseExpired(p))
    if (!waiting.length) return
    pollingRef.current = true
    try {
      const results = await Promise.allSettled(
        waiting.map(p => getOtpStatus({
          provider: p.provider, activationId: p.activation_id, purchaseId: p.id,
        }))
      )
      setSmsPurchases(prev => {
        const next = [...prev]
        results.forEach((r, i) => {
          if (r.status === 'fulfilled' && r.value) {
            const idx = next.findIndex(p => p.id === waiting[i].id)
            if (idx !== -1) next[idx] = { ...next[idx], ...r.value }
          }
        })
        return next
      })
    } finally { pollingRef.current = false }
  }, [smsPurchases])

  const hasWaiting = numberSource === 'smsotps' && smsPurchases.some(p => p.status === 'waiting' && !isPurchaseExpired(p))
  useInterval(pollWaiting, hasWaiting ? 5000 : null)

  // ── Phase 3C: live notifications for server-driven lifecycle events ────────
  // Separate from OTP polling above — this only listens for changes made by
  // the background expiry job / refund functions (server/cron-driven), and
  // merges them into local state + shows a friendly toast, with no manual
  // page refresh needed (Feature 7).
  useEffect(() => {
    if (numberSource !== 'smsotps' || !profile?.id) return

    const channel = supabase
      .channel(`smsotps-lifecycle-${profile.id}`)
      .on('postgres_changes', {
        event: 'UPDATE', schema: 'public', table: 'smsotps_purchases',
        filter: `user_id=eq.${profile.id}`,
      }, (payload) => {
        const updated = payload.new
        setSmsPurchases(prev => prev.map(p => p.id === updated.id ? { ...p, ...updated } : p))
        // Cancellation already shows its own toast synchronously from the
        // card itself — only notify here for the case with no other
        // originator: the background expiry sweep.
        if (updated.status === 'expired' && payload.old?.status !== 'expired') {
          setClaimSuccess('Activation expired.')
          setTimeout(() => setClaimSuccess(''), 4000)
        }
      })
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'refund_transactions',
        filter: `user_id=eq.${profile.id}`,
      }, async () => {
        setClaimSuccess('Refund completed.')
        setTimeout(() => setClaimSuccess(''), 4000)
        await Promise.all([refreshProfile(), fetchSmsBalance()])
      })
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [numberSource, profile?.id]) // eslint-disable-line

  useEffect(() => { loadNumberSource() }, [loadNumberSource])

  useEffect(() => {
    if (sourceLoading) return
    if (numberSource === 'manual') {
      fetchStock()
      fetchClaimedNumbers()
    } else {
      fetchSmsBalance()
      fetchSmsCountries(smsProvider)
      fetchSmsPurchases()
    }
  }, [numberSource, sourceLoading]) // eslint-disable-line


  useEffect(() => {
    if (numberSource !== 'smsotps' || sourceLoading) return
    fetchSmsCountries(smsProvider)
  }, [smsProvider]) // eslint-disable-line

  useEffect(() => {
    if (numberSource !== 'smsotps' || sourceLoading) return
    fetchSmsServices(smsProvider, smsSelectedCountry)
  }, [smsSelectedCountry, smsProvider]) // eslint-disable-line

  useEffect(() => {
    if (numberSource !== 'smsotps') return
    fetchSmsOffers(smsSelectedService, smsSelectedCountry, smsProvider)
  }, [smsSelectedService, smsSelectedCountry, smsProvider]) // eslint-disable-line

  const handleBuyProduct = async (svc, price) => {
    if (buyingService) return
    if (!window.confirm(`Buy ${svc.label} for ${price} credits? The credential will be revealed after purchase.`)) return
    setClaimError(''); setClaimSuccess('')
    setBuyingService(svc.code)
    try {
      const { error: rpcError } = await supabase.rpc('buy_product', {
        p_service: svc.code,
      })
      if (rpcError) throw rpcError
      setClaimSuccess(`Purchase successful! Your ${svc.label} credential is in My Products below.`)
      await Promise.all([refreshProfile(), fetchStock(), fetchClaimedNumbers()])
      setTimeout(() => setClaimSuccess(''), 6000)
    } catch (err) {
      const msg = err.message || ''
      if (msg.includes('Insufficient credits')) setClaimError('Insufficient Credits')
      else if (msg.includes('Out of stock'))    setClaimError('This product just went out of stock.')
      else                                       setClaimError(friendlyError(msg))
      fetchStock()
    } finally { setBuyingService(null) }
  }

  const handleSmsBuy = async () => {
    // Purchase safety: never allow a second purchase request while one is
    // already in flight (belt-and-suspenders alongside the disabled button).
    if (smsBuying) return

    setClaimError(''); setClaimSuccess('')
    if (!smsSelectedCountry) { setClaimError('Please select a country.'); return }
    if (!smsSelectedService) { setClaimError('Please select a service.'); return }
    if (!smsOffers.length)   { setClaimError('No numbers available for this selection.'); return }

    const countryData = smsCountries[smsSelectedCountry]
    const serviceName = typeof smsServices[smsSelectedService] === 'string'
      ? smsServices[smsSelectedService] : smsSelectedService
    const operator = smsSelectedOffer?.operator ?? 'any'
    const sellingPrice = Number(smsSelectedOffer?.sellingPrice ?? smsOffers[0]?.sellingPrice)

    if (!Number.isFinite(sellingPrice)) {
      setClaimError('Unable to determine price. Please try again.')
      return
    }

    // Requirement: check credits BEFORE calling SMSOTPS. If insufficient,
    // never contact the provider — just show the error.
    if (credits < sellingPrice) {
      setClaimError('Insufficient Credits')
      return
    }

    setSmsBuying(true)
    try {
      const purchase = await buyNumber({
        provider: smsProvider, service: smsSelectedService,
        country: smsSelectedCountry, operator,
        countryName: countryData?.name ?? smsSelectedCountry,
        serviceName,
        sellingPrice,
      })
      setSmsPurchases(prev => [purchase, ...prev])
      setClaimSuccess(`Number secured: ${purchase.phone_number}`)
      // Live credit refresh — navbar + dashboard both update immediately,
      // without a page reload, right after credits are actually deducted.
      await Promise.all([refreshProfile(), fetchSmsBalance()])
      setTimeout(() => setClaimSuccess(''), 4000)
    } catch (e) {
      setClaimError(friendlyError(e.message || ''))
    } finally { setSmsBuying(false) }
  }

  const handlePurchaseUpdate = useCallback((updated) => {
    setSmsPurchases(prev => prev.map(p => p.id === updated.id ? { ...p, ...updated } : p))
  }, [])
  const handlePurchaseDelete = useCallback((id) => {
    setSmsPurchases(prev => prev.filter(p => p.id !== id))
  }, [])
  const handleNumberDeleted = (id) => {
    setClaimedNumbers(prev => prev.filter(c => c.id !== id))
  }

  const countryList = Object.entries(smsCountries)
    .map(([id, d]) => ({ id, name: d?.name ?? id }))
    .sort((a, b) => a.name.localeCompare(b.name))
  const serviceList = Object.entries(smsServices)
    .map(([code, name]) => ({ code, name: typeof name === 'string' ? name : code }))
    .sort((a, b) => a.name.localeCompare(b.name))
  const stockByService = {}
  for (const row of stock) {
    const info = stockByService[row.service] || { count: 0, minCost: null, tiers: 0 }
    info.count += Number(row.available_count) || 0
    info.tiers += 1
    info.minCost = info.minCost === null ? Number(row.cost) : Math.min(info.minCost, Number(row.cost))
    stockByService[row.service] = info
  }
  const myNumbersCount   = numberSource === 'smsotps' ? smsPurchases.length : claimedNumbers.length
  const myNumbersLoading = numberSource === 'smsotps' ? smsPurchasesLoading : claimedLoading

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <main className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8">

        {/* Header */}
        <div className="flex items-start justify-between mb-8 gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white">{numberSource === 'smsotps' ? 'Buy Numbers' : 'Buy Products'}</h1>
            <p className="text-muted text-sm mt-1">
              {numberSource === 'smsotps'
                ? 'Secure virtual numbers for account verification.'
                : 'IDs and numbers — credentials are revealed after purchase.'}
            </p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <div className="hidden sm:flex items-center gap-2 bg-surface border border-border rounded-lg px-3 py-2 text-sm h-9">
              <span className="text-muted">Credits:</span>
              <span className="font-bold text-primary-light">{credits}</span>
            </div>
            {numberSource === 'smsotps' && smsBalance !== null && (
              <div className="hidden sm:flex items-center gap-2 bg-surface border border-border rounded-lg px-3 py-2 text-sm h-9">
                <span className="text-muted">Balance:</span>
                <span className="font-bold text-success">{smsBalance}</span>
                {smsCurrency && <span className="text-xs text-muted">{smsCurrency}</span>}
              </div>
            )}
            <button onClick={() => navigate('/top-up')} className="btn-secondary !px-3 !py-2 gap-1.5" title="Top up credits">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
              </svg>
              <span className="text-sm hidden sm:inline">Top Up</span>
            </button>
            <RefreshButton onRefresh={handleRefresh} />
          </div>
        </div>

        {sourceLoading ? (
          <div className="card py-12 mb-8">
            <div className="flex items-center justify-center gap-2 text-muted text-sm">
              <div className="h-5 w-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              Loading dashboard…
            </div>
          </div>
        ) : (
          <>
            {/* MANUAL MODE — PRODUCTS */}
            {numberSource === 'manual' && (
              <div className="card mb-8">
                <div className="flex items-center justify-between gap-3 mb-5">
                  <h2 className="text-lg font-semibold text-white">Products</h2>
                  <span className="text-muted text-xs">Credentials stay hidden until you buy</span>
                </div>

                {claimError   && <div className="bg-danger/10 border border-danger/30 text-danger text-sm rounded-lg px-4 py-3 mb-4">{claimError}</div>}
                {claimSuccess && <div className="bg-success/10 border border-success/30 text-success text-sm rounded-lg px-4 py-3 mb-4">{claimSuccess}</div>}

                {stockLoading ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {[1,2,3,4].map(i => <Skeleton key={i} className="h-36" />)}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {SERVICES.map(svc => {
                      const info   = stockByService[svc.code]
                      const count  = info?.count ?? 0
                      const price  = info?.minCost ?? null
                      const buying = buyingService === svc.code
                      return (
                        <div key={svc.code} className="rounded-lg border border-border bg-surface-light p-4 flex flex-col gap-3">
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-semibold text-white">{svc.label}</p>
                            {count > 0
                              ? <span className="badge-success text-xs flex-shrink-0">{count} in stock</span>
                              : <span className="badge-muted text-xs flex-shrink-0">Out of stock</span>}
                          </div>
                          <p className="text-sm text-muted">
                            {price !== null
                              ? <span className="text-white font-semibold">{info.tiers > 1 ? 'from ' : ''}{price} credits</span>
                              : 'Not available right now'}
                          </p>
                          {price !== null && credits < price && (
                            <p className="text-xs text-danger/80">Not enough credits — top up to buy.</p>
                          )}
                          <button
                            onClick={() => handleBuyProduct(svc, price)}
                            disabled={count === 0 || price === null || credits < price || buyingService !== null}
                            className="btn-primary w-full mt-auto disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {buying ? 'Buying…' : count === 0 ? 'Out of Stock' : `Buy for ${price} credits`}
                          </button>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )}

            {/* SMSOTPS MODE */}
            {numberSource === 'smsotps' && (
              <div className="card mb-8">
                {claimError   && <div className="bg-danger/10 border border-danger/30 text-danger text-sm rounded-lg px-4 py-3 mb-4">{claimError}</div>}
                {claimSuccess && <div className="bg-success/10 border border-success/30 text-success text-sm rounded-lg px-4 py-3 mb-4">{claimSuccess}</div>}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
                  <div>
                    <label className="input-label">Network</label>
                    <select value={smsProvider} onChange={e => setSmsProvider(e.target.value)} className="input-field">
                      {VISIBLE_PROVIDERS.map(p => <option key={p.code} value={p.code}>{p.label}</option>)}
                    </select>
                  </div>
                  <div>
                    {smsCountriesLoading ? <DropdownSkeleton /> : (
                      <>
                        <label className="input-label">Country</label>
                        <select value={smsSelectedCountry} onChange={e => setSmsSelectedCountry(e.target.value)} disabled={!countryList.length} className="input-field">
                          <option value="">Select country…</option>
                          {countryList.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                      </>
                    )}
                  </div>
                  <div>
                    {smsServicesLoading ? <DropdownSkeleton /> : (
                      <>
                        <label className="input-label">Service</label>
                        <select value={smsSelectedService} onChange={e => setSmsSelectedService(e.target.value)} disabled={!serviceList.length} className="input-field">
                          <option value="">Select service…</option>
                          {serviceList.map(s => <option key={s.code} value={s.code}>{s.name}</option>)}
                        </select>
                      </>
                    )}
                  </div>
                </div>

                {/* Price / Availability / Delivery */}
                {smsOffersLoading && smsSelectedCountry && smsSelectedService && <PriceSkeleton />}
                {!smsOffersLoading && smsOffersError && (
                  <div className="bg-danger/10 border border-danger/30 text-danger text-xs rounded-lg px-3 py-2 mb-4">{smsOffersError}</div>
                )}
                {!smsOffersLoading && !smsOffersError && smsSelectedCountry && smsSelectedService && (
                  smsOffers.length > 0 ? (
                    <div className="grid grid-cols-3 gap-3 mb-4">
                      <div className="bg-surface-light rounded-lg border border-border px-4 py-3">
                        <p className="text-xs text-muted mb-1">Price</p>
                        {/* ── sellingPrice shown to user — providerCost is never rendered ── */}
                        <p className="text-sm font-bold text-white">${lowestPrice} <span className="text-xs font-normal text-muted">USD</span></p>
                      </div>
                      <div className="bg-surface-light rounded-lg border border-border px-4 py-3">
                        <p className="text-xs text-muted mb-1">Available</p>
                        <p className="text-sm font-bold text-success">{totalAvailable.toLocaleString()} <span className="text-xs font-normal text-muted">Numbers</span></p>
                      </div>
                      <div className="bg-surface-light rounded-lg border border-border px-4 py-3">
                        <p className="text-xs text-muted mb-1">Delivery</p>
                        <p className="text-sm font-bold text-white">5–20 <span className="text-xs font-normal text-muted">seconds</span></p>
                      </div>
                    </div>
                  ) : (
                    <div className="text-center text-muted text-sm py-4 rounded-lg border border-border bg-surface-light mb-4">
                      No numbers available for this selection. Try a different country or service.
                    </div>
                  )
                )}

                {/* Offer selector (multiple operators) */}
                {!smsOffersLoading && smsOffers.length > 1 && (
                  <div className="mb-4">
                    <label className="input-label">Select Offer</label>
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                      {smsOffers.map((offer, i) => {
                        const isSelected = smsSelectedOffer?.operator === offer.operator && i === smsOffers.indexOf(offer)
                        return (
                          <div
                            key={`${offer.operator}-${i}`}
                            onClick={() => setSmsSelectedOffer(offer)}
                            role="radio" aria-checked={isSelected} tabIndex={0}
                            onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && setSmsSelectedOffer(offer)}
                            className={`flex items-center justify-between px-4 py-2.5 rounded-lg border cursor-pointer transition-colors duration-150 select-none outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${isSelected ? 'border-primary bg-primary/10' : 'border-border bg-surface-light hover:border-muted'}`}
                          >
                            <div className="flex items-center gap-2.5">
                              <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${isSelected ? 'border-primary' : 'border-muted'}`}>
                                {isSelected && <div className="w-2 h-2 rounded-full bg-primary" />}
                              </div>
                              <span className="text-sm text-white capitalize">{offer.operator ?? 'Standard'}</span>
                            </div>
                            <div className="flex items-center gap-3 text-sm">
                              {/* sellingPrice only — providerCost (offer.price) never rendered */}
                              <span className="font-semibold text-white">${Number(offer.sellingPrice ?? offer.price).toFixed(2)}</span>
                              {offer.available != null && (
                                <span className="text-muted text-xs">{Number(offer.available).toLocaleString()} avail.</span>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}

                <button
                  onClick={handleSmsBuy}
                  disabled={smsBuying || !smsSelectedCountry || !smsSelectedService || smsOffers.length === 0 || smsOffersLoading}
                  className="btn-primary w-full py-3.5 text-base"
                >
                  {smsBuying ? (
                    <span className="flex items-center justify-center gap-2">
                      <span className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      Securing number…
                    </span>
                  ) : 'Get Number'}
                </button>
              </div>
            )}

            {/* MY NUMBERS */}
            <section>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold text-white">
                  {numberSource === 'smsotps' ? 'My Numbers' : 'My Products'}
                  {myNumbersCount > 0 && <span className="ml-2 badge-muted">{myNumbersCount}</span>}
                </h2>
                {hasWaiting && (
                  <div className="flex items-center gap-1.5 text-xs text-warning">
                    <div className="w-2 h-2 rounded-full bg-warning animate-pulse" />
                    Checking for SMS…
                  </div>
                )}
              </div>
              {myNumbersLoading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[1,2].map(i => <Skeleton key={i} className="h-48" />)}
                </div>
              ) : numberSource === 'manual' ? (
                claimedNumbers.length === 0 ? (
                  <div className="card text-center text-muted text-sm py-10">
                    You haven't bought any products yet. Pick one above to get started.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {claimedNumbers.map(claim => (
                      <ClaimedNumberCard key={claim.id} claimedNumber={claim} onDeleted={handleNumberDeleted} />
                    ))}
                  </div>
                )
              ) : (
                smsPurchases.length === 0 ? (
                  <div className="card text-center text-muted text-sm py-10">
                    No purchases yet. Use the form above to get your first number.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {smsPurchases.map(p => (
                      <PurchasedNumberCard
                        key={p.id}
                        purchase={p}
                        providerLabel={PROVIDER_LABELS[p.provider] ?? p.provider}
                        onUpdate={handlePurchaseUpdate}
                        onDelete={handlePurchaseDelete}
                      />
                    ))}
                  </div>
                )
              )}
            </section>
          </>
        )}
      </main>
    </div>
  )
}