// ============================================================================
// smsotpsService.js — verified against https://smsotps.com/apidocs
// ============================================================================

import { supabase } from '../lib/supabaseClient'
import { logInfo, logWarn, logError } from './apiLogger'

async function invokeProxy(action, params = {}) {
  const source = `smsotps:${action}`
  logInfo(source, `Requesting action: ${action}`, { params })

  let result
  try {
    result = await supabase.functions.invoke('smsotps-proxy', {
      body: { action, params },
    })
  } catch (networkErr) {
    logError(source, 'Edge Function network failure', networkErr)
    throw new Error('Cannot reach the server. Please check your internet connection.')
  }

  const { data, error } = result

  if (error) {
    logError(source, `Edge Function error: ${error.message}`, error)
    throw new Error(error.message || 'Server error — please try again.')
  }

  if (data && data.ok === false) {
    const msg = data.error || 'SMSOTPS API returned an error'
    logWarn(source, `SMSOTPS error: ${msg}`)
    throw new Error(msg)
  }

  logInfo(source, `Action "${action}" completed`, { ts: data?.ts })
  return data
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Test connectivity via the official GET /api/balance endpoint.
 * This is the correct health-check per the official docs.
 */
export async function checkConnection() {
  const start = Date.now()
  try {
    await invokeProxy('check')
    const latencyMs = Date.now() - start
    logInfo('smsotps:check', `Connection OK — ${latencyMs}ms`)
    return { ok: true, message: 'Connected', latencyMs }
  } catch (err) {
    logError('smsotps:check', 'Connection failed', err)
    return { ok: false, message: err.message, latencyMs: Date.now() - start }
  }
}

/**
 * Fetch account balance.
 * Official endpoint: GET https://api.smsotps.com/api/balance
 * Official response: { "balance": "15.42", "currency": "USD" }
 */
export async function getBalance() {
  try {
    const result = await invokeProxy('balance')
    const raw    = result.data   // { balance: "15.42", currency: "USD" }

    // Official response fields from docs
    const balance  = raw?.balance  ?? null
    const currency = raw?.currency ?? 'USD'

    return { ok: true, balance: balance !== null ? String(balance) : 'N/A', currency, raw, error: null }
  } catch (err) {
    logError('smsotps:balance', 'Failed to fetch balance', err)
    return { ok: false, balance: null, currency: null, raw: null, error: err.message }
  }
}

/**
 * Fetch countries for a given provider.
 * Official source: Static JSON files (provider_a_countries.json, etc.)
 * Official response: { "187": { "name": "USA", "operators": [...] }, ... }
 *
 * @param {'a'|'b'|'d'} provider  Defaults to 'a'
 */
export async function getCountries(provider = 'a') {
  try {
    const result    = await invokeProxy('countries', { provider })
    const countries = result.data ?? {}
    return { ok: true, countries, error: null }
  } catch (err) {
    logError('smsotps:countries', 'Failed to fetch countries', err)
    return { ok: false, countries: {}, error: err.message }
  }
}

/**
 * Fetch services for a given provider.
 * Official source: Static JSON files (provider_a_services.json, etc.)
 * Official response: { "fb": "facebook", "wa": "Whatsapp", "tg": "Telegram", ... }
 *
 * @param {'a'|'b'|'d'} provider  Defaults to 'a'
 */
export async function getServices(provider = 'a') {
  try {
    const result   = await invokeProxy('services', { provider })
    const services = result.data ?? {}
    return { ok: true, services, error: null }
  } catch (err) {
    logError('smsotps:services', 'Failed to fetch services', err)
    return { ok: false, services: {}, error: err.message }
  }
}

/**
 * Fetch live offers/prices.
 * Official endpoint: GET https://api.smsotps.com/api/p_{provider}/offers/{service}/{country}
 * Official response (A/B/C): { "status": "success", "offers": [{ "operator": "any", "price": 0.08, "available": 3540 }] }
 * Official response (D):     [{ "name": "any", "offers": [{ "price": "0.15", "count": 125 }] }]
 *
 * @param {string} service   Service code e.g. 'fb'
 * @param {string} country   Country ID (integer as string) e.g. '187' for USA
 * @param {'a'|'b'|'c'|'d'} provider  Defaults to 'a'
 */
export async function getOffers(service, country, provider = 'a') {
  try {
    const result = await invokeProxy('offers', { service, country, provider })
    // Normalise both response shapes (A/B/C vs D) into a flat array
    const raw  = result.data
    let offers = []

    if (Array.isArray(raw)) {
      // Provider D returns a top-level array
      offers = raw
    } else if (raw?.offers) {
      // Provider A/B/C return { status, offers: [...] }
      offers = raw.offers
    }

    return { ok: true, offers, raw, error: null }
  } catch (err) {
    logError('smsotps:offers', 'Failed to fetch offers', err)
    return { ok: false, offers: [], raw: null, error: err.message }
  }
}

/**
 * Fetch Provider C (link-type) options.
 * Official endpoint: GET https://api.smsotps.com/api/p_c/options
 * This is the provider that returns numbers in "number|url" format.
 */
export async function getProviderCOptions() {
  try {
    const result = await invokeProxy('provider_c_options')
    return { ok: true, options: result.data, error: null }
  } catch (err) {
    logError('smsotps:provider_c_options', 'Failed to fetch Provider C options', err)
    return { ok: false, options: null, error: err.message }
  }
}