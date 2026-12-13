import { Link } from 'react-router-dom'

export default function TopUp() {
  const openWhatsApp = () => {
    window.open('https://wa.me/923328910333', '_blank', 'noopener,noreferrer')
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">

        {/* Back link */}
        <div className="mb-6">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-white transition-colors duration-150"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
            Back to Dashboard
          </Link>
        </div>

        {/* Main card */}
        <div className="card animate-fade-in">

          {/* Header */}
          <div className="flex items-center gap-3 mb-6 pb-5 border-b border-border">
            <div className="h-11 w-11 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
              <svg className="w-6 h-6 text-primary-light" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
              </svg>
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">Top Up Credits</h1>
              <p className="text-muted text-sm mt-0.5">Need more credits?</p>
            </div>
          </div>

          {/* Info rows */}
          <div className="space-y-3 mb-6">

            <div className="flex items-center justify-between rounded-lg bg-surface-light border border-border px-4 py-3">
              <span className="text-sm text-muted">Minimum Top Up</span>
              <span className="text-sm font-semibold text-white">500 Credits</span>
            </div>

            <div className="flex items-center justify-between rounded-lg bg-surface-light border border-border px-4 py-3">
              <span className="text-sm text-muted">Exchange Rate</span>
              <span className="text-sm font-semibold text-white">1 Credit = 1 PKR</span>
            </div>

          </div>

          {/* Divider + Contact heading */}
          <div className="mb-4">
            <p className="text-xs font-semibold text-muted uppercase tracking-wider mb-3">
              Payment Details
            </p>

            <div className="flex items-center justify-between rounded-lg bg-surface-light border border-border px-4 py-3">
              <span className="text-sm text-muted">JazzCash / Easypaisa</span>
              <span className="text-sm font-semibold text-white tracking-wide">0332-8910333</span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-surface-light border border-border px-4 py-3 mt-3">
              <span className="text-sm text-muted">Account Name</span>
              <span className="text-sm font-semibold text-white">Rimsha Fareed</span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-surface-light border border-border px-4 py-3 mt-3">
              <span className="text-sm text-muted">WhatsApp (send screenshot)</span>
              <span className="text-sm font-semibold text-white tracking-wide">+92 332 8910333</span>
            </div>
          </div>

          {/* WhatsApp button */}
          <button
            onClick={openWhatsApp}
            className="
              w-full flex items-center justify-center gap-2.5
              rounded-lg px-4 py-3.5
              bg-success text-white font-semibold text-base
              hover:bg-green-600 active:bg-green-700
              transition-colors duration-150
              focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-surface focus:ring-success
              mt-2
            "
          >
            {/* WhatsApp icon */}
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
            </svg>
            Contact on WhatsApp
          </button>

          {/* Info box */}
          <div className="mt-4 flex items-start gap-2.5 rounded-lg bg-primary/10 border border-primary/25 px-4 py-3">
            <svg className="w-4 h-4 text-primary-light flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <p className="text-xs text-primary-light leading-relaxed">
              Send payment to JazzCash / Easypaisa 0332-8910333 (Rimsha Fareed), then share the screenshot on WhatsApp +92 332 8910333. Credits are added shortly after confirmation.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}