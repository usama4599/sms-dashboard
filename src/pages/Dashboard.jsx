import { useEffect, useState, useCallback, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import Navbar from '../components/Navbar'
import ClaimedNumberCard from '../components/ClaimedNumberCard'
import PurchasedNumberCard from '../components/PurchasedNumberCard'
import RefreshButton from '../components/RefreshButton'
import { WHATSAPP_LINK } from '../lib/constants'
import { usePaymentMethods } from '../lib/usePaymentMethods'
import { useServices } from '../lib/useServices'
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
  if (lower.includes('insufficient credit'))                   return 'Insufficient Balance (PKR)'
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


const SERVICE_ICONS = {
  facebook_simple_ids: { glyph: 'f', bg: '#1877F2' },
  fb_verified_ids: { glyph: '✓', bg: '#0ea5e9' },
  fb_confirm_location_ids: { glyph: '◎', bg: '#2563eb' },
  usa_virtual: { glyph: 'US', bg: '#b91c1c' },
  usa_physical_numbers: { glyph: 'US', bg: '#1d4ed8' },
  whatsapp_numbers: { glyph: '✆', bg: '#25D366' },
  tiktok_numbers: { glyph: '♪', bg: '#111111' },
  gmail_ids: { glyph: 'M', bg: '#ea4335' },
}

export default function Dashboard() {
  const { services: SERVICES } = useServices()
  const { methods: paymentMethods } = usePaymentMethods()
  const PAYMENT = { methods: paymentMethods.map(m => m.label).join(' / '), number: paymentMethods[0]?.number || '', accountName: paymentMethods[0]?.account_name || '' }
  const { profile, credits, refreshProfile } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const tabParam = searchParams.get('tab')

  const [numberSource,  setNumberSource]  = useState('manual')
  const [sourceLoading, setSourceLoading] = useState(true)

  const [claimError,   setClaimError]   = useState('')
  const [claimSuccess, setClaimSuccess] = useState('')

  // Manual mode (products)
  const [stock,         setStock]         = useState([])
  const [stockLoading,  setStockLoading]  = useState(true)
  const [buyingService, setBuyingService] = useState(null)
  const [activeTab,     setActiveTab]     = useState('home')
  useEffect(() => { if (['home','products','orders','wallet'].includes(tabParam)) setActiveTab(tabParam) }, [tabParam])
  const [quantities,    setQuantities]    = useState({})
  const [selectedPrices, setSelectedPrices] = useState({})
  const [productSearch, setProductSearch] = useState('')
  const [productCategory, setProductCategory] = useState('All')
  const [claimedNumbers,  setClaimedNumbers]  = useState([])
  const [claimedLoading,  setClaimedLoading]  = useState(true)
  const [depositForm, setDepositForm] = useState({ amount: '', method: 'JazzCash', sender: '', txn: '' })
  const [depositFile, setDepositFile] = useState(null)
  const [depositMsg, setDepositMsg] = useState('')
  const [depositSending, setDepositSending] = useState(false)
  const [myDeposits, setMyDeposits] = useState([])
  const loadDeposits = useCallback(async () => {
    const { data } = await supabase.from('deposit_requests').select('*').order('created_at', { ascending: false })
    setMyDeposits(data || [])
  }, [])
  useEffect(() => { if (activeTab === 'wallet') loadDeposits() }, [activeTab, loadDeposits])
  const submitDeposit = async (e) => {
    e.preventDefault(); setDepositMsg('')
    const amount = parseInt(depositForm.amount, 10)
    if (!amount || amount <= 0 || !depositForm.sender.trim() || !depositForm.txn.trim()) {
      setDepositMsg('Amount, apna payment number aur Transaction ID lazmi likhein.'); return
    }
    setDepositSending(true)
    try {
      let screenshotUrl = null
      if (depositFile) {
        const path = `${profile.id}/${Date.now()}-${depositFile.name}`
        const { error: upErr } = await supabase.storage.from('deposit-screenshots').upload(path, depositFile)
        if (upErr) throw upErr
        screenshotUrl = supabase.storage.from('deposit-screenshots').getPublicUrl(path).data.publicUrl
      }
      const { error } = await supabase.from('deposit_requests').insert({
        user_id: profile.id, email: profile.email, amount,
        method: depositForm.method, sender_number: depositForm.sender.trim(),
        transaction_id: depositForm.txn.trim(), screenshot_url: screenshotUrl,
      })
      if (error) throw error
      setDepositMsg('Deposit request bhej di gayi hai. Admin approve karega to balance add ho jayega.')
      setDepositForm({ amount: '', method: 'JazzCash', sender: '', txn: '' }); setDepositFile(null)
      loadDeposits()
    } catch (err) { setDepositMsg(err.message || 'Deposit request fail ho gayi, dobara try karein.') }
    finally { setDepositSending(false) }
  }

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
    // SMSOTPS mode is disabled for now — manual products only.
    setNumberSource('manual')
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
      .eq('user_hidden', false)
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

  const handleBuyProduct = async (svc, price, qty = 1, expectedTotal = null) => {
    if (buyingService) return
    const total = price * qty
    if (!window.confirm(`Buy ${qty} x ${svc.label} for Rs ${total}? Credentials will be revealed in Orders after purchase.`)) return
    setClaimError(''); setClaimSuccess('')
    setBuyingService(`${svc.code}:${price}`)
    try {
      const { error: rpcError } = await supabase.rpc('buy_products', {
        p_service: svc.code,
        p_quantity: qty,
        p_expected_total: expectedTotal,
        p_cost: price,
      })
      if (rpcError) throw rpcError
      setClaimSuccess(`Purchase successful! Rs ${expectedTotal ?? ''} deducted. ${qty} x ${svc.label} added to your Orders.`)
      await Promise.all([refreshProfile(), fetchStock(), fetchClaimedNumbers()])
      setActiveTab('orders')
      setTimeout(() => setClaimSuccess(''), 6000)
    } catch (err) {
      const msg = err.message || ''
      if (msg.includes('Insufficient credits')) setClaimError('Insufficient Balance (PKR)')
      else if (msg.includes('Out of stock'))    setClaimError('This product just went out of stock.')
      else if (msg.includes('Price changed'))   setClaimError('Price just changed — stock refreshed, please check the new total and buy again.')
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
      setClaimError('Insufficient Balance (PKR)')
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
    const info = stockByService[row.service] || { count: 0, minCost: null, tiers: 0, tierList: [] }
    info.count += Number(row.available_count) || 0
    info.tiers += 1
    info.tierList.push({ cost: Number(row.cost), count: Number(row.available_count) || 0 })
    info.minCost = info.minCost === null ? Number(row.cost) : Math.min(info.minCost, Number(row.cost))
    stockByService[row.service] = info
  }
  const myNumbersCount   = numberSource === 'smsotps' ? smsPurchases.length : claimedNumbers.length
  const myNumbersLoading = numberSource === 'smsotps' ? smsPurchasesLoading : claimedLoading

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">

        {sourceLoading ? (
          <div className="card py-12 mb-8">
            <div className="flex items-center justify-center gap-2 text-muted text-sm">
              <div className="h-5 w-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              Loading dashboard…
            </div>
          </div>
        ) : (
          <>
            {/* TABS */}
            <div className="flex gap-2 mb-6 overflow-x-auto pb-1">
              {[['home','Home'],['products','Products'],['orders',`Orders${claimedNumbers.length ? ` (${claimedNumbers.length})` : ''}`],['wallet','Wallet']].map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setActiveTab(key)}
                  className={`tab-btn px-5 py-2.5 rounded-full text-sm font-semibold whitespace-nowrap border ${
                    activeTab === key
                      ? 'brand-gradient border-transparent shadow-glow'
                      : 'bg-surface text-muted border-border hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {claimSuccess && activeTab !== 'products' && (
              <div className="bg-success/10 border border-success/30 text-success text-sm rounded-lg px-4 py-3 mb-6">{claimSuccess}</div>
            )}

            {/* HOME TAB */}
            {activeTab === 'home' && (
              <div className="space-y-6 mb-8">
                <div className="hero-gradient rounded-2xl p-6 sm:p-8 shadow-card">
                  <p className="text-sm opacity-80">Welcome to</p>
                  <h2 className="text-2xl sm:text-3xl font-bold text-white mt-1">Big Admin Laiba Store</h2>
                  <p className="text-sm opacity-90 mt-2 max-w-lg">
                    Facebook IDs, Gmail IDs, WhatsApp &amp; TikTok numbers and USA virtual / physical numbers —
                    live stock, instant delivery, credentials revealed right after purchase.
                  </p>
                  <div className="flex flex-wrap items-center gap-3 mt-5">
                    <button onClick={() => setActiveTab('products')} className="bg-white text-primary font-semibold text-sm px-5 py-2.5 rounded-lg hover:opacity-90">
                      Browse Products
                    </button>
                    <span className="text-sm font-semibold bg-white/15 rounded-lg px-4 py-2.5">
                      Balance: Rs {credits}
                    </span>
                  </div>
                </div>

                <div>
                  <h3 className="text-2xl font-bold text-white text-center">All Products</h3>
                  <p className="text-sm text-muted text-center mb-5">Every product comes with instant delivery — stock updates live.</p>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                    {SERVICES.map(svc => {
                      const info = stockByService[svc.code]
                      const totalStock = info?.count ?? 0
                      const price = info?.minCost ?? null
                      return (
                        <div key={svc.code} className="rounded-2xl border border-border bg-surface-light p-4 flex flex-col items-center text-center gap-1.5 shadow-sm">
                          <img src={svc.icon_url || `/icons/${svc.code}.png`} alt="" className="h-14 w-14 object-contain" />
                          <p className="font-semibold text-white text-sm leading-tight mt-1">{svc.label}</p>
                          {price !== null ? <p className="text-primary font-bold">Rs {' '}{price}</p> : <p className="text-muted font-bold">—</p>}
                          {totalStock > 0
                            ? <p className="text-xs text-muted"><span className="inline-block h-1.5 w-1.5 rounded-full bg-success mr-1 align-middle" />{totalStock}{' '}in stock</p>
                            : <p className="text-xs text-muted">Out of stock</p>}
                          <button onClick={() => setActiveTab('products')} disabled={totalStock === 0}
                            className="btn-primary w-full mt-auto !rounded-full disabled:opacity-50 disabled:cursor-not-allowed">
                            {totalStock === 0 ? 'Out of Stock' : 'Buy Now'}
                          </button>
                        </div>
                      )
                    })}
                    <div className="rounded-2xl border border-border bg-surface-light p-4 flex flex-col items-center text-center gap-1.5 shadow-sm">
                      <img src="/icons/wallet.png" alt="" className="h-14 w-14 object-contain" />
                      <p className="font-semibold text-white text-sm mt-1">Wallet</p>
                      <p className="text-primary font-bold">Rs {' '}{credits}</p>
                      <p className="text-xs text-muted">Deposit balance once, then buy any product in one click.</p>
                      <button onClick={() => setActiveTab('wallet')} className="btn-primary w-full mt-auto !rounded-full">Add Balance</button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mt-8">
                    {[
                      ['⚡', 'Instant Delivery', 'You get your details right after payment.'],
                      ['🔄', '2 Hours Replacement', 'A faulty ID is replaced within 2 hours.'],
                      ['🔒', 'Secure Payment', 'Safe payment via JazzCash / EasyPaisa.'],
                      ['📦', 'Live Stock', 'The stock you see is the real stock.'],
                    ].map(([icon, title, text]) => (
                      <div key={title} className="rounded-2xl border border-border bg-surface-light p-5 text-center shadow-sm h-full">
                        <p className="text-2xl">{icon}</p>
                        <p className="font-semibold text-white text-sm mt-2">{title}</p>
                        <p className="text-xs text-muted mt-1">{text}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="card">
                  <h3 className="text-lg font-semibold text-white mb-3">Why buy from us?</h3>
                  <ul className="space-y-2 text-sm text-muted">
                    <li className="flex gap-2"><span className="text-success font-bold">✓</span> Instant delivery — buy karte hi credential Orders me mil jata hai</li>
                    <li className="flex gap-2"><span className="text-success font-bold">✓</span> Bulk purchase — ek saath 1, 2, 3 ya zyada buy karein</li>
                    <li className="flex gap-2"><span className="text-success font-bold">✓</span> Wallet top-up JazzCash / Easypaisa se, screenshot WhatsApp par bhejein</li>
                    <li className="flex gap-2"><span className="text-success font-bold">✓</span> Live stock aur price har product par clear show hota hai</li>
                  </ul>
                </div>
              </div>
            )}

            {/* WALLET TAB */}
            {/* WALLET TAB */}
            {activeTab === 'wallet' && (
              <div className="card mb-8">
                <div className="flex items-center justify-between gap-3 mb-5">
                  <h2 className="text-lg font-semibold text-white">Wallet</h2>
                  <span className="badge-success">Balance: {credits}</span>
                </div>
                <div className="rounded-2xl px-6 py-6 mb-5 text-white" style={{ background: 'linear-gradient(120deg, var(--hero-from) 0%, var(--hero-to) 100%)' }}>
                  <p className="text-xs font-semibold tracking-widest opacity-90">CURRENT BALANCE</p>
                  <p className="text-4xl font-black mt-1">Rs {credits}</p>
                </div>
                <p className="text-sm text-muted mb-4">
                  Balance add karne ke liye pese <span className="text-white font-semibold">{PAYMENT.methods}</span> me
                  send kar dein, phir screenshot WhatsApp par share kar dein. Balance confirm hote hi add kar diya jayega.
                </p>
                <div className="space-y-3 mb-5">
                  <div className="flex items-center justify-between rounded-lg bg-surface-light border border-border px-4 py-3">
                    <span className="text-sm text-muted">JazzCash / Easypaisa Number</span>
                    <span className="text-sm font-semibold text-white tracking-wide">{PAYMENT.number}</span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg bg-surface-light border border-border px-4 py-3">
                    <span className="text-sm text-muted">Account Name</span>
                    <span className="text-sm font-semibold text-white">{PAYMENT.accountName}</span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg bg-surface-light border border-border px-4 py-3">
                    <span className="text-sm text-muted">WhatsApp (screenshot bhejein)</span>
                    <span className="text-sm font-semibold text-white tracking-wide">+92 332 8910333</span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg bg-surface-light border border-border px-4 py-3">
                    <span className="text-sm text-muted">Exchange Rate</span>
                    <span className="text-sm font-semibold text-white">Balance in PKR</span>
                  </div>
                </div>
                <ol className="space-y-1.5 text-sm text-muted mb-5 list-decimal list-inside">
                  <li>JazzCash / Easypaisa {PAYMENT.number} ({PAYMENT.accountName}) par payment bhejein</li>
                  <li>Screenshot WhatsApp +92 332 8910333 par share karein</li>
                  <li>Apni account email bhi likh dein taake balance jaldi add ho</li>
                </ol>
                <h3 className="font-bold text-white mt-6 mb-1">Add Balance — Deposit Request</h3>
                <p className="text-sm text-muted mb-4">Payment bhejne ke baad ye form bharein. Admin verify karke approve karega, phir balance add hoga.</p>
                <div className="grid sm:grid-cols-2 gap-3 mb-4">
                  {paymentMethods.map(m => (
                    <div key={m.id} className="rounded-2xl border border-border bg-surface-light p-4 text-center">
                      <p className="font-bold text-white">{m.label}</p>
                      <p className="text-xl font-black text-white mt-1 tracking-wide">{m.number}</p>
                      <p className="text-xs text-muted">{m.account_name}</p>
                      <button onClick={() => navigator.clipboard?.writeText(m.number)} className="btn-secondary !px-4 !py-1.5 !rounded-full text-xs mt-2">📋 Copy Number</button>
                    </div>
                  ))}
                </div>
                <form onSubmit={submitDeposit} className="space-y-3">
                  <div><label className="input-label">Amount (Rs)</label>
                    <input type="number" min="1" value={depositForm.amount} onChange={e => setDepositForm(f => ({ ...f, amount: e.target.value }))} placeholder="Rs" className="input-field w-full" /></div>
                  <div><label className="input-label">Payment Method</label>
                    <select value={depositForm.method} onChange={e => setDepositForm(f => ({ ...f, method: e.target.value }))} className="input-field w-full">
                      {paymentMethods.map(m => <option key={m.id} value={m.label}>{m.label}</option>)}
                    </select></div>
                  <div><label className="input-label">Your Payment Number</label>
                    <input type="tel" value={depositForm.sender} onChange={e => setDepositForm(f => ({ ...f, sender: e.target.value }))} placeholder="03XX-XXXXXXX" className="input-field w-full" /></div>
                  <div><label className="input-label">Transaction ID</label>
                    <input value={depositForm.txn} onChange={e => setDepositForm(f => ({ ...f, txn: e.target.value }))} placeholder="Transaction ID likhein" className="input-field w-full" /></div>
                  <div><label className="input-label">Screenshot (optional)</label>
                    <input type="file" accept="image/*" onChange={e => setDepositFile(e.target.files?.[0] || null)} className="input-field w-full" /></div>
                  {depositMsg && <p className="text-sm text-primary font-semibold">{depositMsg}</p>}
                  <button type="submit" disabled={depositSending} className="btn-primary w-full !py-3 !rounded-full disabled:opacity-50">
                    {depositSending ? 'Bhej raha hai…' : '📤 Submit Deposit Request'}
                  </button>
                </form>
                <h3 className="font-bold text-white mt-8 mb-3">Deposit History</h3>
                {myDeposits.length === 0 ? (
                  <p className="text-sm text-muted">Abhi koi deposit request nahi hai.</p>
                ) : (
                  <div className="overflow-x-auto"><table className="w-full text-sm">
                    <thead><tr className="text-left text-muted text-xs uppercase">
                      <th className="py-2 pr-3">Amount</th><th className="py-2 pr-3">Method</th><th className="py-2 pr-3">Transaction ID</th><th className="py-2 pr-3">Date</th><th className="py-2">Status</th>
                    </tr></thead>
                    <tbody>{myDeposits.map(d => (
                      <tr key={d.id} className="border-t border-border">
                        <td className="py-2.5 pr-3 font-semibold text-white">Rs {d.amount}</td>
                        <td className="py-2.5 pr-3 text-muted">{d.method}</td>
                        <td className="py-2.5 pr-3 text-muted">{d.transaction_id}</td>
                        <td className="py-2.5 pr-3 text-muted">{new Date(d.created_at).toLocaleDateString()}</td>
                        <td className="py-2.5"><span className={d.status === 'approved' ? 'badge-success' : d.status === 'rejected' ? 'badge-muted' : 'badge-primary'}>{d.status}</span></td>
                      </tr>
                    ))}</tbody>
                  </table></div>
                )}
                <button
                  onClick={() => window.open(WHATSAPP_LINK, '_blank', 'noopener,noreferrer')}
                  className="w-full rounded-lg px-4 py-3 mt-5 bg-success text-white font-semibold hover:opacity-90 transition-opacity"
                >
                  Send Screenshot on WhatsApp
                </button>
              </div>
            )}

            {/* MANUAL MODE — PRODUCTS */}
            {numberSource === 'manual' && activeTab === 'products' && (
              <div className="mb-8">
                <h2 className="text-xl font-bold text-white">All Products</h2>
                <p className="text-muted text-sm mb-5">Every product comes with instant delivery — stock updates live.</p>
                <div className="flex flex-col sm:flex-row gap-3 mb-3">
                  <input value={productSearch} onChange={e => setProductSearch(e.target.value)} placeholder="🔍 Search products..." className="input-field flex-1 !rounded-full" />
                  <select value={productCategory} onChange={e => setProductCategory(e.target.value)} className="input-field sm:w-52 !rounded-full">
                    {['All', 'Facebook', 'USA Numbers', 'WhatsApp', 'TikTok', 'Gmail'].map(c => <option key={c} value={c}>{c === 'All' ? 'All Categories' : c}</option>)}
                  </select>
                </div>
                <div className="flex flex-wrap gap-2 mb-5">
                  {['All', 'Facebook', 'USA Numbers', 'WhatsApp', 'TikTok', 'Gmail'].map(c => (
                    <button key={c} onClick={() => setProductCategory(c)}
                      className={productCategory === c ? 'btn-primary !px-4 !py-1.5 !rounded-full text-sm' : 'btn-secondary !px-4 !py-1.5 !rounded-full text-sm'}>
                      {c}
                    </button>
                  ))}
                </div>

                {claimError   && <div className="bg-danger/10 border border-danger/30 text-danger text-sm rounded-lg px-4 py-3 mb-4">{claimError}</div>}
                {claimSuccess && <div className="bg-success/10 border border-success/30 text-success text-sm rounded-lg px-4 py-3 mb-4">{claimSuccess}</div>}

                {stockLoading ? (
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                    {[1,2,3,4,5,6,7,8].map(i => <Skeleton key={i} className="h-48" />)}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                    {SERVICES.filter(svc =>
                      svc.label.toLowerCase().includes(productSearch.toLowerCase()) &&
                      (productCategory === 'All' ||
                        (productCategory === 'Facebook' && svc.code.startsWith('f')) ||
                        (productCategory === 'USA Numbers' && svc.code.startsWith('usa')) ||
                        (productCategory === 'WhatsApp' && svc.code.startsWith('whatsapp')) ||
                        (productCategory === 'TikTok' && svc.code.startsWith('tiktok')) ||
                        (productCategory === 'Gmail' && svc.code.startsWith('gmail')))
                    ).map(svc => {
                      const info = stockByService[svc.code]
                      const tiers = info?.tierList?.length
                        ? [...info.tierList].sort((a, b) => a.cost - b.cost)
                        : []
                      const totalStock = info?.count ?? 0
                      const price = tiers.some(t => t.cost === selectedPrices[svc.code])
                        ? selectedPrices[svc.code]
                        : (tiers[0]?.cost ?? null)
                      const tier = tiers.find(t => t.cost === price)
                      const count = tier?.count ?? 0
                      const buying = buyingService === `${svc.code}:${price}`
                      const qty = Math.min(quantities[svc.code] || 1, Math.max(count, 1))
                      const total = price !== null ? price * qty : null
                      const setQty = (v) => setQuantities(q => ({ ...q, [svc.code]: Math.max(1, Math.min(v, Math.max(count, 1))) }))
                      const icon = SERVICE_ICONS[svc.code] || { glyph: '•', bg: '#666' }
                      return (
                        <div key={svc.code} className="rounded-2xl border border-border bg-surface-light p-4 flex flex-col items-center text-center gap-1.5 shadow-sm">
                          <img src={svc.icon_url || `/icons/${svc.code}.png`} alt={svc.label} className="h-14 w-14 object-contain" />
                          <p className="font-semibold text-white text-sm leading-tight mt-1">{svc.label}</p>
                          {price !== null
                            ? <p className="text-primary font-bold">Rs {price}</p>
                            : <p className="text-muted font-bold">—</p>}
                          {totalStock > 0
                            ? <p className="text-xs text-muted"><span className="inline-block h-1.5 w-1.5 rounded-full bg-success mr-1 align-middle" />{totalStock} in stock</p>
                            : <p className="text-xs text-muted">Out of stock</p>}
                          {tiers.length > 0 && (
                            <select
                              value={price}
                              onChange={e => {
                                setSelectedPrices(sp => ({ ...sp, [svc.code]: Number(e.target.value) }))
                                setQuantities(q => ({ ...q, [svc.code]: 1 }))
                              }}
                              className="input-field w-full !py-1.5 text-sm mt-1"
                              aria-label="Choose Price"
                            >
                              {tiers.map(t => (
                                <option key={t.cost} value={t.cost}>
                                  Rs {t.cost} — {t.count} available
                                </option>
                              ))}
                            </select>
                          )}
                          <div className="flex items-center gap-1 mt-1">
                            <button onClick={() => setQty(qty - 1)} disabled={count === 0 || qty <= 1}
                              className="h-7 w-7 rounded-lg bg-surface border border-border text-white font-bold disabled:opacity-40">−</button>
                            <input
                              type="number" min="1" max={Math.max(count, 1)} value={qty}
                              onChange={e => setQty(parseInt(e.target.value, 10) || 1)}
                              disabled={count === 0}
                              className="input-field !w-14 !py-1 text-center text-sm"
                            />
                            <button onClick={() => setQty(qty + 1)} disabled={count === 0 || qty >= count}
                              className="h-7 w-7 rounded-lg bg-surface border border-border text-white font-bold disabled:opacity-40">+</button>
                          </div>
                          {total !== null && credits < total && (
                            <p className="text-xs text-danger/80">Not enough PKR balance — top up in Wallet.</p>
                          )}
                          <button
                            onClick={() => handleBuyProduct(svc, price, qty, total)}
                            disabled={count === 0 || price === null || credits < total || buyingService !== null}
                            className="btn-primary w-full mt-auto !rounded-full disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {buying ? 'Buying…' : count === 0 ? 'Out of Stock' : qty > 1 ? `Buy Now · Rs ${total}` : 'Buy Now'}
                          </button>
                        </div>
                      )
                    })}
                    <div className="rounded-2xl border border-border bg-surface-light p-4 flex flex-col items-center text-center gap-1.5 shadow-sm">
                      <img src="/icons/wallet.png" alt="Wallet" className="h-14 w-14 object-contain" />
                      <p className="font-semibold text-white text-sm mt-1">Wallet</p>
                      <p className="text-xs text-muted">Deposit balance once, then buy any product in one click.</p>
                      <p className="text-primary font-bold">Rs {credits}</p>
                      <button onClick={() => setActiveTab('wallet')} className="btn-primary w-full mt-auto !rounded-full">
                        Add Balance
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mt-10 pt-2">
                  {[
                    ['⚡', 'Instant Delivery', 'You get your details right after payment.'],
                    ['🔄', '2 Hours Replacement', 'A faulty ID is replaced within 2 hours.'],
                    ['🔒', 'Secure Payment', 'Safe payment via JazzCash / EasyPaisa.'],
                    ['📦', 'Live Stock', 'The stock you see is the real stock.'],
                  ].map(([icon, title, text]) => (
                    <div key={title} className="rounded-2xl border border-border bg-surface-light p-5 text-center shadow-sm">
                      <p className="text-2xl">{icon}</p>
                      <p className="font-semibold text-white text-sm mt-2">{title}</p>
                      <p className="text-xs text-muted mt-1">{text}</p>
                    </div>
                  ))}
                </div>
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

            {/* ORDERS */}
            {activeTab === 'orders' && (
            <section>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold text-white">
                  Orders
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
                    No orders yet. Products tab se buy karein, order yahan show hoga.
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
            )}
          </>
        )}
      </main>
    </div>
  )
}