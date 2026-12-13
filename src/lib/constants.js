// Single source of truth for the products sold on the dashboard.
// Used by both the User Dashboard and the Admin Dashboard so the
// service list can never drift out of sync. There is no country
// dimension anymore — one service = one product.

export const SERVICES = [
  { code: 'facebook_simple_ids',       label: 'Facebook Simple IDs' },
  { code: 'fb_verified_ids',           label: 'FB Verified IDs' },
  { code: 'fb_confirm_location_ids',   label: 'FB Confirm Location IDs' },
  { code: 'usa_virtual',               label: 'USA Virtual Numbers' },
  { code: 'usa_physical_numbers',      label: 'USA Physical Numbers' },
  { code: 'whatsapp_numbers',          label: 'WhatsApp Numbers' },
  { code: 'tiktok_numbers',            label: 'TikTok Numbers' },
  { code: 'gmail_ids',                 label: 'Gmail IDs' },
]

export function getService(code) {
  return SERVICES.find((s) => s.code === code) || { code, label: code }
}

export const STORE_NAME = 'Big Admin Laiba Store'
export const WHATSAPP_DISPLAY = '0332-8910333'
export const WHATSAPP_LINK = 'https://wa.me/923328910333'
export const PAYMENT = {
  methods: 'JazzCash / Easypaisa',
  number: '0332-8910333',
  accountName: 'Rimsha Fareed',
}
