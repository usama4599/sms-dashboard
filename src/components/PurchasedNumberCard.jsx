import { useState, useEffect } from 'react'
import { cancelActivation, finishActivation, getOtpStatus, deletePurchase } from '../services/smsotpsPhase2Service'
import { getPurchaseExpiryTime } from '../utils/purchaseExpiry'                              // ← NEW Phase 3A

// ── Status display config ────────────────────────────────────────────────────
const STATUS_CONFIG = {
  waiting:   { label: 'Waiting for SMS', dot: 'bg-warning animate-pulse',   badge: 'bg-warning/10 border-warning/30 text-warning' },
  received:  { label: 'SMS Received',    dot: 'bg-success',                 badge: 'bg-success/10 border-success/30 text-success' },
  cancelled: { label: 'Cancelled',       dot: 'bg-danger',                  badge: 'bg-danger/10 border-danger/30 text-danger' },
  expired:   { label: 'Expired',         dot: 'bg-muted',                   badge: 'bg-surface-light border-border text-muted' },
  finished:  { label: 'Complete',        dot: 'bg-primary-light',           badge: 'bg-primary/10 border-primary/30 text-primary-light' },
}

// ── Countdown timer ───────────────────────────────────────────────────────────
// Phase 3A: fixed 20-minute window computed from created_at (see
// utils/purchaseExpiry.js) — NOT the provider's expires_at, which is often
// null/inconsistent. Starts at 20:00, ticks every second, calls onExpire()
// exactly once when it reaches zero.
function ExpiryTimer({ expiryTime, onExpire }) {
  const calc = () => Math.max(0, expiryTime - Date.now())
  const [remainingMs, setRemainingMs] = useState(calc)

  useEffect(() => {
    if (remainingMs <= 0) return
    const id = setInterval(() => {
      setRemainingMs(prev => {
        const next = Math.max(0, prev - 1000)
        if (next <= 0) onExpire?.()
        return next
      })
    }, 1000)
    return () => clearInterval(id)
  }, [expiryTime]) // eslint-disable-line

  const expired = remainingMs <= 0
  const m = Math.floor(remainingMs / 60000)
  const s = Math.floor((remainingMs % 60000) / 1000)

  return (
    <div className="flex justify-between items-center">
      <span className="text-muted text-xs">Expires in</span>
      <span className={`text-xs font-semibold ${expired ? 'text-danger' : 'text-warning'}`}>
        {expired ? 'Expired' : `${m}:${s.toString().padStart(2, '0')}`}
      </span>
    </div>
  )
}

// ── Friendly error mapper ─────────────────────────────────────────────────────
// The Edge Function already returns sanitized, user-friendly messages (never
// raw provider responses) — pass those straight through. Fallbacks below only
// handle errors that never reached the Edge Function (e.g. local network
// failures) or older/unexpected message shapes.
const KNOWN_MESSAGES = new Set([
  'The request timed out. Please try again.',
  'Unable to reach the provider right now. Please try again.',
  'Service temporarily unavailable. Please contact support.',
  'Too many requests. Please wait a moment and try again.',
  'This activation could not be found. It may have expired or already been cancelled.',
  'The provider is temporarily unavailable. Please try again.',
])

function friendlyError(raw = '') {
  const message = String(raw || '').trim()
  if (KNOWN_MESSAGES.has(message)) return message

  const lower = message.toLowerCase()
  if (lower.includes('network') || lower.includes('fetch') || lower.includes('connection'))
    return 'Unable to reach the provider right now. Please try again.'
  if (lower.includes('timeout'))
    return 'The request timed out. Please try again.'
  if (lower.includes('not found'))
    return 'This activation could not be found. It may have expired or already been cancelled.'
  if (lower.includes('balance') || lower.includes('credit'))
    return 'Insufficient balance.'
  if (lower.includes('cancel'))
    return 'Unable to cancel. Please try again.'
  return 'Something went wrong. Please try again.'
}

// ── Button base class ─────────────────────────────────────────────────────────
const BTN = `
  inline-flex items-center justify-center gap-1.5 w-full
  rounded-lg px-2 py-2 text-xs font-semibold
  transition-colors duration-150
  focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-offset-surface
  disabled:opacity-50 disabled:cursor-not-allowed
`

export default function PurchasedNumberCard({ purchase, providerLabel, onUpdate, onDelete }) {
  const { id, phone_number, country_name, country_id, service_name, service_code,
          status, otp, price, currency, claimed_at, created_at } = purchase

  const [loading, setLoading] = useState(false)
  const [toast,   setToast]   = useState(null)

  // ── Phase 3A: 20-minute countdown / expiry ─────────────────────────────────
  const expiryTime = getPurchaseExpiryTime(purchase)
  const [ttlExpired, setTtlExpired] = useState(() => expiryTime != null && Date.now() >= expiryTime)

  const showToast = (message, type = 'success') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 2500)
  }

  const copy = async (text, label) => {
    try {
      await navigator.clipboard.writeText(String(text ?? ''))
      showToast(`${label} copied!`)
    } catch {
      showToast('Copy failed', 'error')
    }
  }

  const handleRefreshSms = async () => {
    if (ttlExpired) return
    setLoading(true)
    try {
      const updated = await getOtpStatus({
        provider: purchase.provider, activationId: purchase.activation_id, purchaseId: id,
      })
      onUpdate(updated)
      if (updated.otp) showToast('SMS received!')
      else              showToast('No SMS received yet.')
    } catch (e) {
      showToast(friendlyError(e.message), 'error')
    } finally { setLoading(false) }
  }

  const handleCancel = async () => {
    if (ttlExpired) return
    if (!window.confirm('Cancel this number? This action cannot be undone.')) return
    setLoading(true)
    try {
      const updated = await cancelActivation({
        provider: purchase.provider, activationId: purchase.activation_id, purchaseId: id,
      })
      onUpdate(updated)
      showToast('Number cancelled')
    } catch (e) {
      showToast(friendlyError(e.message), 'error')
    } finally { setLoading(false) }
  }

  const handleFinish = async () => {
    setLoading(true)
    try {
      const updated = await finishActivation({
        provider: purchase.provider, activationId: purchase.activation_id, purchaseId: id,
      })
      onUpdate(updated)
      showToast('Marked as complete!')
    } catch (e) {
      showToast(friendlyError(e.message), 'error')
    } finally { setLoading(false) }
  }

  const handleDelete = async () => {
    if (!window.confirm('Remove this record permanently?')) return
    try {
      await deletePurchase(id)
      onDelete(id)
    } catch (e) {
      showToast(friendlyError(e.message), 'error')
    }
  }

  const cfg        = STATUS_CONFIG[status] ?? STATUS_CONFIG.waiting
  const isWaiting  = status === 'waiting'
  const isReceived = status === 'received'
  const isFinal    = ['cancelled', 'expired', 'finished'].includes(status)

  // Phase 3A: once the 20-minute window passes while still "waiting" locally,
  // show the Expired badge even if the backend status hasn't caught up yet.
  const showExpiredBadge = isWaiting && ttlExpired
  const displayCfg = showExpiredBadge ? STATUS_CONFIG.expired : cfg
  const isDimmed = showExpiredBadge || status === 'expired'

  const purchaseTime = new Date(created_at ?? claimed_at).toLocaleString('en-US', {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  })

  return (
    <div className={`
      bg-surface border rounded-xl shadow-card
      hover:border-primary/20 transition-all duration-200 overflow-hidden
      ${isWaiting ? 'border-warning/30' : isReceived ? 'border-success/30' : 'border-border'}
      ${isDimmed ? 'opacity-60' : ''}
    `}>
      {/* Top accent bar reflects status colour */}
      <div className={`h-0.5 w-full ${showExpiredBadge ? 'bg-border' : isWaiting ? 'bg-warning' : isReceived ? 'bg-success' : isFinal ? 'bg-border' : 'bg-primary'}`} />

      <div className="p-4 flex flex-col gap-3">

        {/* ── Header ───────────────────────────────────────────────────────── */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className={`w-2 h-2 rounded-full flex-shrink-0 ${displayCfg.dot}`} />
            <p className="text-base font-bold text-white font-mono tracking-wide truncate">
              {phone_number}
            </p>
          </div>
          <span className={`flex-shrink-0 inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${displayCfg.badge}`}>
            {displayCfg.label}
          </span>
        </div>

        {/* ── SMS code — shown prominently when received ─────────────────── */}
        {otp && (
          <div className="bg-success/10 border border-success/30 rounded-lg px-4 py-3">
            <p className="text-xs text-muted mb-1">Received SMS</p>
            <div className="flex items-center justify-between gap-3">
              <p className="text-2xl font-bold text-success tracking-widest font-mono">{otp}</p>
              <button
                onClick={() => copy(otp, 'SMS code')}
                className={`${BTN} flex-shrink-0 !w-auto bg-success/20 border border-success/40 text-success hover:bg-success/30 focus:ring-success/40 !px-3`}
              >
                Copy
              </button>
            </div>
          </div>
        )}

        {/* ── Waiting indicator ─────────────────────────────────────────── */}
        {isWaiting && !otp && !showExpiredBadge && (
          <div className="flex items-center gap-2 bg-warning/10 border border-warning/20 rounded-lg px-3 py-2">
            <div className="w-2 h-2 rounded-full bg-warning animate-pulse flex-shrink-0" />
            <p className="text-xs text-warning">Waiting for SMS to arrive…</p>
          </div>
        )}

        {/* ── Expired notice (Phase 3A: 20-minute window elapsed) ─────────── */}
        {showExpiredBadge && !otp && (
          <div className="flex items-center gap-2 bg-surface-light border border-border rounded-lg px-3 py-2">
            <div className="w-2 h-2 rounded-full bg-muted flex-shrink-0" />
            <p className="text-xs text-muted">This number has expired. Refresh and Cancel are disabled.</p>
          </div>
        )}

        {/* ── Details grid ──────────────────────────────────────────────── */}
        <div className="space-y-1 text-xs border-t border-border pt-2.5">
          {[
            ['Phone Number', <span className="font-mono">{phone_number}</span>],
            ['Country',      country_name ?? country_id],
            ['Service',      service_name ?? service_code],
            ['Network',      providerLabel],           // White-label name, no internal IDs
            ['Price',        price ? `$${Number(price).toFixed(4)} ${currency ?? 'USD'}` : '—'],
            ['Purchased',    purchaseTime],
          ].map(([label, value]) => (
            <div key={label} className="flex items-start justify-between gap-2">
              <span className="text-muted flex-shrink-0">{label}</span>
              <span className="text-white text-right">{value}</span>
            </div>
          ))}

          {!isFinal && expiryTime != null && (
            <ExpiryTimer expiryTime={expiryTime} onExpire={() => setTtlExpired(true)} />
          )}
        </div>

        {/* ── 2×2 action grid ───────────────────────────────────────────── */}
        <div className="grid grid-cols-2 gap-1.5">

          {/* Copy Number — always visible */}
          <button
            onClick={() => copy(phone_number, 'Phone number')}
            className={`${BTN} bg-surface-light border border-border text-white hover:bg-border focus:ring-primary/40`}
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
            Copy Number
          </button>

          {/* Refresh SMS — waiting only, disabled once TTL-expired */}
          {isWaiting && (
            <button
              onClick={handleRefreshSms}
              disabled={loading || ttlExpired}
              className={`${BTN} bg-surface-light border border-border text-white hover:bg-border focus:ring-primary/40`}
            >
              <svg className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 12a9 9 0 019-9 9.75 9.75 0 016.74 2.74L21 8M21 3v5h-5M21 12a9 9 0 01-9 9 9.75 9.75 0 01-6.74-2.74L3 16M3 21v-5h5" />
              </svg>
              Refresh SMS
            </button>
          )}

          {/* Cancel — waiting only, disabled once TTL-expired */}
          {isWaiting && (
            <button
              onClick={handleCancel}
              disabled={loading || ttlExpired}
              className={`${BTN} bg-danger/10 border border-danger/30 text-danger hover:bg-danger/20 focus:ring-danger/40`}
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
              Cancel Number
            </button>
          )}

          {/* Mark complete — received only */}
          {isReceived && (
            <button
              onClick={handleFinish}
              disabled={loading}
              className={`${BTN} bg-success/10 border border-success/30 text-success hover:bg-success/20 focus:ring-success/40`}
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
              Mark Complete
            </button>
          )}

          {/* Delete record — final states only */}
          {isFinal && (
            <button
              onClick={handleDelete}
              className={`${BTN} col-span-2 bg-surface-light border border-border text-muted hover:text-danger hover:border-danger/30 focus:ring-danger/40`}
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
              Remove Record
            </button>
          )}
        </div>

        {/* Toast */}
        {toast && (
          <div className={`text-xs text-center py-1.5 px-3 rounded-lg border animate-fade-in ${
            toast.type === 'error'
              ? 'bg-danger/10 border-danger/30 text-danger'
              : 'bg-success/10 border-success/30 text-success'
          }`}>
            {toast.message}
          </div>
        )}
      </div>
    </div>
  )
}