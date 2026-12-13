// ============================================================================
// pricingService.js
//
// Converts raw provider costs into configured selling prices.
// The user-facing Dashboard imports ONLY applyPricingToOffers().
// Provider costs are NEVER passed to UI — only sellingPrice is rendered.
//
// Matching priority (most → least specific):
//   1. provider + country_id + service_code  (exact match)
//   2. provider + country_id                 (any service wildcard)
//   3. provider + service_code               (any country wildcard)
//   4. provider only                         (full provider default)
//   5. Global markup applied to provider cost (fallback)
// ============================================================================

import { supabase } from '../lib/supabaseClient'

// Module-level cache — persists for the browser session, cleared on admin saves.
let _rulesCache    = null
let _settingsCache = null

// ── Cache management ─────────────────────────────────────────────────────────
export function clearPricingCache() {
  _rulesCache    = null
  _settingsCache = null
}

// ── Global settings ───────────────────────────────────────────────────────────
export async function getGlobalSettings() {
  if (_settingsCache) return _settingsCache

  const { data, error } = await supabase
    .from('pricing_settings')
    .select('key, value')

  if (error || !data) {
    return { markupType: 'fixed', markupValue: 0.10, minPrice: 0.05 }
  }

  const map = Object.fromEntries(data.map(r => [r.key, r.value]))
  _settingsCache = {
    markupType:  map.markup_type  ?? 'fixed',
    markupValue: parseFloat(map.markup_value ?? '0.10'),
    minPrice:    parseFloat(map.min_price    ?? '0.05'),
  }
  return _settingsCache
}

// ── All pricing rules ─────────────────────────────────────────────────────────
export async function getPricingRules() {
  if (_rulesCache) return _rulesCache

  const { data, error } = await supabase
    .from('pricing_rules')
    .select('*')
    .order('created_at', { ascending: false })

  _rulesCache = error ? [] : (data ?? [])
  return _rulesCache
}

// ── Core calculation (pure, synchronous) ─────────────────────────────────────
function computeSellingPrice(rules, settings, providerCost, provider, countryId, serviceCode) {
  const cost = Number(providerCost)

  // Walk specificity levels
  const match =
    rules.find(r => r.provider === provider && r.country_id === countryId  && r.service_code === serviceCode) ||
    rules.find(r => r.provider === provider && r.country_id === countryId  && !r.service_code)                ||
    rules.find(r => r.provider === provider && !r.country_id               && r.service_code === serviceCode) ||
    rules.find(r => r.provider === provider && !r.country_id               && !r.service_code)                ||
    null

  if (match) return Number(match.selling_price)

  // No rule — apply global markup
  let selling
  if (settings.markupType === 'percentage') {
    selling = cost * (1 + settings.markupValue / 100)
  } else {
    selling = cost + settings.markupValue
  }

  return Math.max(selling, settings.minPrice, 0.01)
}

// ── Apply pricing to a list of normalised offers ──────────────────────────────
// Called in Dashboard after offers are fetched.
// Returns the same array with two extra fields per offer:
//   providerCost  — raw API cost (NEVER rendered in user UI)
//   sellingPrice  — the price shown to and charged to the user
export async function applyPricingToOffers(offers, provider, countryId, serviceCode) {
  if (!offers.length) return offers

  const [rules, settings] = await Promise.all([getPricingRules(), getGlobalSettings()])

  return offers.map(offer => {
    const providerCost = Number(offer.price)
    const sellingPrice = computeSellingPrice(rules, settings, providerCost, provider, countryId, serviceCode)
    return { ...offer, providerCost, sellingPrice }
  })
}

// ── Single-value helper (used in AdminPricing profit preview) ─────────────────
export async function calculateSellingPrice(providerCost, provider, countryId, serviceCode) {
  const [rules, settings] = await Promise.all([getPricingRules(), getGlobalSettings()])
  return computeSellingPrice(rules, settings, providerCost, provider, countryId, serviceCode)
}

// ─────────────────────────────────────────────────────────────────────────────
// Admin write operations — each clears the cache so the next read is fresh.
// ─────────────────────────────────────────────────────────────────────────────

export async function saveRule({ id, provider, country_id, country_name, service_code, service_name, selling_price, notes }) {
  const payload = {
    provider,
    country_id:    country_id   || null,
    country_name:  country_name || null,
    service_code:  service_code || null,
    service_name:  service_name || null,
    selling_price: parseFloat(selling_price),
    notes:         notes        || null,
  }

  const result = id
    ? await supabase.from('pricing_rules').update(payload).eq('id', id).select().single()
    : await supabase.from('pricing_rules').insert(payload).select().single()

  if (result.error) throw new Error(result.error.message)
  clearPricingCache()
  return result.data
}

export async function deleteRule(id) {
  const { error } = await supabase.from('pricing_rules').delete().eq('id', id)
  if (error) throw new Error(error.message)
  clearPricingCache()
}

export async function saveGlobalSettings({ markupType, markupValue, minPrice }) {
  const rows = [
    { key: 'markup_type',  value: String(markupType) },
    { key: 'markup_value', value: String(markupValue) },
    { key: 'min_price',    value: String(minPrice) },
  ]
  for (const row of rows) {
    const { error } = await supabase.from('pricing_settings').update({ value: row.value }).eq('key', row.key)
    if (error) throw new Error(error.message)
  }
  clearPricingCache()
}