import { useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { getService, getCountry } from '../lib/constants'

// ─────────────────────────────────────────────────────────────────────────────
// parseNumberData
//
// Extracts phoneNumber and apiUrl from whatever format is stored in the DB.
// The raw value may look like any of these:
//
//   "14304552995|https://usapi.online/api/record?token=abc"   ← pipe
//   "14304552995 https://usapi.online/api/record?token=abc"   ← space
//   "14304552995\nhttps://usapi.online/api/record?token=abc"  ← newline
//   "14304552995https://usapi.online/api/record?token=abc"    ← no separator
//   "14304552995"                                             ← number only
//
// Strategy:
//   1. If a URL (http/https) exists anywhere in the string, locate it,
//      treat everything before it as the phone number.
//   2. Otherwise treat the whole string as the phone number.
//
// This means we never need to know the exact separator character.
// ─────────────────────────────────────────────────────────────────────────────
function parseNumberData(raw) {
  if (!raw) return { phoneNumber: '', apiUrl: null }

  const str = String(raw)

  // Find the first occurrence of an http(s) URL in the string.
  const urlMatch = str.match(/(https?:\/\/\S+)/)

  if (urlMatch) {
    const urlStart   = str.indexOf(urlMatch[1])
    // Everything before the URL, stripped of any separator characters
    // (pipe, dash, space, newline, etc.)
    const rawBefore  = str.slice(0, urlStart).replace(/[\s|_\-]+$/, '').trim()
    const phoneNumber = rawBefore || str.trim()   // fallback: whole string
    const apiUrl      = urlMatch[1].trim()

    return { phoneNumber, apiUrl }
  }

  // No URL found — the entire value is just a phone number.
  return { phoneNumber: str.trim(), apiUrl: null }
}

export default function ClaimedNumberCard({ claimedNumber, onDeleted }) {
  const { id, number, cost_paid, claimed_at, phone_numbers } = claimedNumber
  const service = getService(phone_numbers?.service)
  const country = getCountry(phone_numbers?.country)

  // ── Parse the raw DB value into its two parts ─────────────────────────────
  // phoneNumber → displayed on card, used by Copy Number
  // apiUrl      → used ONLY by Open Link and Copy Both, NEVER displayed
  const { phoneNumber, apiUrl } = parseNumberData(number)

  const [toast,    setToast]    = useState(null)
  const [deleting, setDeleting] = useState(false)

  const showToast = (message, type = 'success') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 2500)
  }

  // ── Copy Number ───────────────────────────────────────────────────────────
  // Copies ONLY the phone number — apiUrl is intentionally excluded.
  const copyNumber = async () => {
    try {
      await navigator.clipboard.writeText(phoneNumber)
      showToast('Phone number copied!')
    } catch {
      showToast('Failed to copy.', 'error')
    }
  }

  // ── Open Link ─────────────────────────────────────────────────────────────
  // Opens the API URL in a new browser tab.
  // Button is disabled (not hidden) when no URL was found in the DB value.
  const openLink = () => {
    if (apiUrl) {
      window.open(apiUrl, '_blank', 'noopener,noreferrer')
    }
  }

  // ── Copy Both ─────────────────────────────────────────────────────────────
  // Copies phone number and API URL together on separate lines.
  // If no URL exists, copies only the phone number.
  const copyBoth = async () => {
    const text = apiUrl
      ? `${phoneNumber}\n${apiUrl}`
      : phoneNumber
    try {
      await navigator.clipboard.writeText(text)
      showToast('Copied!')
    } catch {
      showToast('Failed to copy.', 'error')
    }
  }

  // ── Delete ────────────────────────────────────────────────────────────────
  // Calls user_delete_claimed_number RPC:
  //   • Sets phone_numbers.status = 'deleted_by_user'
  //   • Removes the claimed_numbers row
  //   • No credit refund
  //   • Number permanently retired from circulation
  //   • Admin can still see it in Manage Numbers
  const handleDelete = async () => {
    if (!window.confirm('Are you sure you want to delete this claimed number?')) return
    setDeleting(true)
    try {
      const { error } = await supabase.rpc('user_delete_claimed_number', {
        p_claimed_number_id: id,
      })
      if (error) throw error
      showToast('Number deleted successfully.')
      setTimeout(() => onDeleted?.(id), 900)
    } catch (err) {
      showToast(err.message || 'Failed to delete.', 'error')
    } finally {
      setDeleting(false)
    }
  }

  const formattedDate = new Date(claimed_at).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })

  // Shared base classes for all four grid buttons
  const btnBase = `
    inline-flex items-center justify-center gap-1.5 w-full
    rounded-lg px-2 py-2 text-xs font-semibold
    transition-colors duration-150
    focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-offset-surface
    disabled:opacity-50 disabled:cursor-not-allowed
  `

  return (
    <div className="
      bg-surface border border-border rounded-xl
      shadow-card hover:border-primary/30 hover:shadow-glow
      transition-all duration-200 overflow-hidden
    ">
      {/* Thin top accent */}
      <div className="h-0.5 bg-gradient-to-r from-primary/40 via-primary to-primary/40" />

      <div className="p-4 flex flex-col gap-3">

        {/* ── Header: icon + phone number only + badge ──────────────────────── */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <div className="h-8 w-8 flex-shrink-0 rounded-lg bg-primary/10 flex items-center justify-center">
              <svg
                className="w-4 h-4 text-primary-light"
                fill="none" viewBox="0 0 24 24"
                stroke="currentColor" strokeWidth={2}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
              </svg>
            </div>
            {/*
              Display ONLY phoneNumber — apiUrl is never rendered anywhere.
              text-sm fits long numbers; break-all is a last-resort fallback.
            */}
            <p className="text-sm font-semibold text-white leading-snug break-all">
              {phoneNumber}
            </p>
          </div>
          <span className="badge-success flex-shrink-0 text-xs">Claimed</span>
        </div>

        {/* ── Details ───────────────────────────────────────────────────────── */}
        <div className="space-y-1 text-xs border-t border-border pt-2.5">
          <div className="flex items-center justify-between">
            <span className="text-muted">Service</span>
            <span className="text-white font-medium">{service.label}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted">Country</span>
            <span className="text-white font-medium">{country.flag} {country.label}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted">Status</span>
            <span className="badge-success text-xs">Claimed</span>
          </div>
        </div>

        {/* ── Footer: date + cost ───────────────────────────────────────────── */}
        <div className="flex items-center justify-between text-xs text-muted border-t border-border pt-2">
          <span>Claimed {formattedDate}</span>
          <span className="text-warning font-medium">
            −{cost_paid} credit{cost_paid !== 1 ? 's' : ''}
          </span>
        </div>

        {/* ── 2×2 button grid ───────────────────────────────────────────────── */}
        {/*
            [ Copy Number ] [ Open Link ]
            [ Copy Both   ] [ Delete    ]
        */}
        <div className="grid grid-cols-2 gap-1.5">

          {/* Copy Number — phone number only */}
          <button
            onClick={copyNumber}
            className={`${btnBase} bg-surface-light border border-border text-white hover:bg-border hover:border-primary/40 focus:ring-primary/40`}
          >
            <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
            Copy Number
          </button>

          {/* Open Link — opens apiUrl in new tab; disabled when no URL */}
          <button
            onClick={openLink}
            disabled={!apiUrl}
            title={apiUrl ? 'Open API link in new tab' : 'No link stored for this number'}
            className={`${btnBase} bg-primary/10 border border-primary/30 text-primary-light hover:bg-primary/20 hover:border-primary/50 focus:ring-primary/40`}
          >
            <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
            </svg>
            Open Link
          </button>

          {/* Copy Both — phone number + apiUrl on separate lines */}
          <button
            onClick={copyBoth}
            className={`${btnBase} bg-surface-light border border-border text-white hover:bg-border hover:border-primary/40 focus:ring-primary/40`}
          >
            <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
            Copy Both
          </button>

          {/* Delete — existing RPC, no credit refund, admin still sees it */}
          <button
            onClick={handleDelete}
            disabled={deleting}
            className={`${btnBase} bg-danger/10 border border-danger/30 text-danger hover:bg-danger/20 hover:border-danger/50 focus:ring-danger/40`}
          >
            <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
            {deleting ? 'Deleting…' : 'Delete'}
          </button>
        </div>

        {/* ── Toast ──────────────────────────────────────────────────────────── */}
        {toast && (
          <div className={`
            text-xs rounded-lg px-3 py-2 text-center animate-fade-in border
            ${toast.type === 'error'
              ? 'bg-danger/10 border-danger/30 text-danger'
              : 'bg-success/10 border-success/30 text-success'}
          `}>
            {toast.message}
          </div>
        )}
      </div>
    </div>
  )
}