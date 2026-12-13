// ============================================================================
// smsotpsPhase2Service.js
// User-facing operations: buy, poll status, cancel, finish.
// All SMSOTPS API calls go through the Edge Function proxy.
// Supabase is the persistent store — the source of truth for the UI.
// ============================================================================

import { supabase } from '../lib/supabaseClient'
import { logInfo, logError } from './apiLogger'

// ── Internal proxy caller (mirrors Phase 1 pattern) ──────────────────────────
async function invokeProxy(action, params = {}) {
  const { data, error } = await supabase.functions.invoke('smsotps-proxy', {
    body: { action, params },
  })
  if (error) {
    logError(`smsotps:${action}`, `Edge Function error: ${error.message}`, error)
    throw new Error(error.message || 'Server error — please try again.')
  }
  if (data?.ok === false) {
    const msg = data.error || 'SMSOTPS API returned an error'
    logError(`smsotps:${action}`, msg)
    throw new Error(msg)
  }
  return data
}

// ── Normalize buy response across providers ───────────────────────────────────
// Different providers return slightly different field names.
function parseBuyResponse(raw) {
  return {
    activation_id: raw?.activation_id ?? raw?.id         ?? raw?.activationId ?? null,
    phone_number:  raw?.phone_number  ?? raw?.phone       ?? raw?.number       ?? null,
    price:         parseFloat(raw?.price ?? raw?.cost ?? 0),
    currency:      raw?.currency ?? 'USD',
    status:        raw?.status   ?? 'waiting',
    expires_at:    raw?.expires_at ?? raw?.expiry ?? raw?.expire_at ?? null,
  }
}

// ── Normalize status response across providers ────────────────────────────────
// Maps SMSOTPS status strings to our internal status values.
const STATUS_MAP = {
  // Standard
  waiting:              'waiting',
  received:             'received',
  cancelled:            'cancelled',
  expired:              'expired',
  finished:             'finished',
  // sms-activate style
  STATUS_WAIT_CODE:     'waiting',
  STATUS_WAIT_RESEND:   'waiting',
  STATUS_OK:            'received',
  STATUS_CANCEL:        'cancelled',
  STATUS_TIMEOUT:       'expired',
  STATUS_DONE:          'finished',
  // Numeric codes (some providers)
  '1': 'waiting',
  '6': 'received',
  '8': 'cancelled',
}

function parseStatusResponse(raw) {
  const rawStatus = raw?.status
  let otp = raw?.otp ?? raw?.code ?? raw?.sms_code ?? null
  let mappedStatus = 'waiting'

  if (typeof rawStatus === 'string' && rawStatus.includes(':')) {
    // Provider D format: "STATUS_OK:675124" — status and code combined into
    // one string, rather than separate fields like Providers A/B use.
    const [statusPart, codePart] = rawStatus.split(':')
    mappedStatus = STATUS_MAP[statusPart] ?? statusPart ?? 'waiting'
    if (!otp && codePart) otp = codePart
  } else {
    mappedStatus = STATUS_MAP[rawStatus] ?? rawStatus ?? 'waiting'
  }

  return { status: mappedStatus, otp }
}

// ── Public functions ──────────────────────────────────────────────────────────

/**
 * Purchase a phone number from SMSOTPS.
 * Saves the result to smsotps_purchases in Supabase.
 */
export async function buyNumber({ provider, service, country, operator = 'any', countryName, serviceName, sellingPrice }) {
  logInfo('smsotps:buy', `Buying: service=${service} country=${country} operator=${operator} provider=${provider} price=${sellingPrice}`)

  const result  = await invokeProxy('buy_number', { provider, service, country, operator, selling_price: sellingPrice })
  const parsed  = parseBuyResponse(result.data)

  if (!parsed.activation_id || !parsed.phone_number) {
    logError('smsotps:buy', `Unexpected buy response: ${JSON.stringify(result.data)}`)
    throw new Error('Unexpected response from SMSOTPS — could not extract activation details.')
  }

  // ── Phase 3A: atomic credit deduction + purchase save ───────────────────────
  // Runs as a single DB transaction (see SQL migration) so a purchase can
  // never be partially recorded, and credits can never be deducted twice for
  // the same activation_id (idempotent — safe to retry on network errors).
  // Credit sufficiency was already checked BEFORE this function was called
  // (Dashboard.jsx pre-check + Edge Function pre-check), so the purchase
  // above has already happened — this step only records it.
  const { data: rpcData, error: rpcError } = await supabase.rpc('purchase_smsotps_number', {
    p_activation_id: parsed.activation_id,
    p_phone_number:  parsed.phone_number,
    p_country_id:    country,
    p_country_name:  countryName ?? country,
    p_service_code:  service,
    p_service_name:  serviceName ?? service,
    p_operator:      operator,
    p_provider:      provider,
    p_selling_price: Number(sellingPrice),
    p_currency:      parsed.currency,
    p_expires_at:    parsed.expires_at ?? null,
  })

  if (rpcError) {
    logError('smsotps:buy', `Failed to save purchase: ${rpcError.message}`, rpcError)
    throw new Error(`Number purchased (ID: ${parsed.activation_id}) but failed to save locally: ${rpcError.message}`)
  }

  logInfo('smsotps:buy', `Saved: ${parsed.phone_number} activation=${parsed.activation_id}`)

  // ── Phase 3D: record provider cost for admin-only profit reporting ─────────
  // Deliberately separate from the atomic purchase transaction above — this
  // is best-effort analytics bookkeeping, not part of the purchase itself.
  // A failure here must never fail or roll back an already-successful
  // purchase, so it's fire-and-forget with logging only.
  if (Number.isFinite(parsed.price)) {
    supabase
      .from('smsotps_purchase_costs')
      .insert({ purchase_id: rpcData.purchase.id, provider_cost: parsed.price })
      .then(({ error: costError }) => {
        if (costError) logError('smsotps:buy', `Failed to record provider cost: ${costError.message}`, costError)
      })
  }

  return rpcData.purchase
}

/**
 * Check OTP status for an active purchase.
 * Updates the smsotps_purchases record and returns the updated row.
 */
export async function getOtpStatus({ provider, activationId, purchaseId }) {
  const result = await invokeProxy('get_status', { provider, activation_id: activationId })
  const { status, otp } = parseStatusResponse(result.data)

  const updates = { status, updated_at: new Date().toISOString() }
  if (otp) updates.otp = otp

  const { data: updated, error: dbError } = await supabase
    .from('smsotps_purchases')
    .update(updates)
    .eq('id', purchaseId)
    .select()
    .single()

  if (dbError) {
    logError('smsotps:status', `DB update failed: ${dbError.message}`, dbError)
    // Return a partial update so UI still reflects the latest status
    return { id: purchaseId, status, otp }
  }

  return updated
}

/**
 * Cancel an active purchase.
 */
export async function cancelActivation({ provider, activationId, purchaseId }) {
  logInfo('smsotps:cancel', `Cancelling: ${activationId}`)
  await invokeProxy('cancel', { provider, activation_id: activationId })

  // Phase 3C: atomic cancel + conditional refund (never refunds once an OTP
  // has already been received) — replaces the old direct status-only update.
  const { data, error } = await supabase.rpc('cancel_and_refund_smsotps_purchase', {
    p_purchase_id: purchaseId,
  })

  if (error) {
    logError('smsotps:cancel', `Failed to record cancellation: ${error.message}`, error)
    throw new Error(`Number cancelled with provider but failed to update locally: ${error.message}`)
  }

  return data.purchase
}

/**
 * Mark an activation as complete.
 */
export async function finishActivation({ provider, activationId, purchaseId }) {
  logInfo('smsotps:finish', `Finishing: ${activationId}`)
  await invokeProxy('finish', { provider, activation_id: activationId })

  const { data, error } = await supabase
    .from('smsotps_purchases')
    .update({ status: 'finished', updated_at: new Date().toISOString() })
    .eq('id', purchaseId)
    .select()
    .single()

  if (error) throw new Error(error.message)
  return data
}

/**
 * Load all purchases for the logged-in user from Supabase.
 */
export async function loadPurchases() {
  const { data, error } = await supabase
    .from('smsotps_purchases')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) throw new Error(error.message)
  return data ?? []
}

/**
 * Permanently delete a purchase record from Supabase.
 * Only used for final-state records (cancelled/expired/finished).
 */
export async function deletePurchase(purchaseId) {
  const { error } = await supabase
    .from('smsotps_purchases')
    .delete()
    .eq('id', purchaseId)

  if (error) throw new Error(error.message)
}