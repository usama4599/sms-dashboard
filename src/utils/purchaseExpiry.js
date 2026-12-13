// ============================================================================
// purchaseExpiry.js
//
// Phase 3A: fixed 20-minute purchase lifetime.
// This is our own business rule, independent of whatever expires_at (if any)
// the provider happens to return — used consistently by Dashboard.jsx (to
// stop OTP polling) and PurchasedNumberCard.jsx (to show the countdown,
// the Expired badge, and to disable Refresh/Cancel), so both always agree
// on exactly the same cutoff.
// ============================================================================

export const PURCHASE_TTL_MS = 20 * 60 * 1000

/** Returns the expiry timestamp (ms since epoch) for a purchase, or null if unknown. */
export function getPurchaseExpiryTime(purchase) {
  const created = purchase?.created_at ?? purchase?.claimed_at
  if (!created) return null
  return new Date(created).getTime() + PURCHASE_TTL_MS
}

/** Whether a purchase's 20-minute window has elapsed. */
export function isPurchaseExpired(purchase) {
  const expiryTime = getPurchaseExpiryTime(purchase)
  if (expiryTime == null) return false
  return Date.now() >= expiryTime
}
