/**
 * Reusable Refresh button used by both Admin and User dashboards.
 *
 * Props:
 *   onRefresh  — async function to call on click (must return a Promise)
 *   className  — optional extra classes on the outer button
 */
import { useState } from 'react'

export default function RefreshButton({ onRefresh, className = '' }) {
  const [refreshing, setRefreshing] = useState(false)
  const [toast, setToast] = useState(null) // { message, type: 'success'|'error' }

  const handleRefresh = async () => {
    if (refreshing) return
    setRefreshing(true)
    setToast(null)

    try {
      await onRefresh()
      setToast({ message: 'Dashboard refreshed.', type: 'success' })
    } catch {
      setToast({ message: 'Failed to refresh.', type: 'error' })
    } finally {
      setRefreshing(false)
      setTimeout(() => setToast(null), 3000)
    }
  }

  return (
    <div className="relative inline-flex flex-col items-end gap-1">
      <button
        onClick={handleRefresh}
        disabled={refreshing}
        className={`btn-secondary !px-3 !py-2 gap-1.5 ${className}`}
        title="Refresh dashboard data"
      >
        {/* RefreshCw icon — inline SVG, no extra dependency */}
        <svg
          className={`w-4 h-4 transition-transform duration-700 ${refreshing ? 'animate-spin' : ''}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {/* RefreshCw path — matches Lucide exactly */}
          <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
          <path d="M21 3v5h-5" />
          <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
          <path d="M8 16H3v5" />
        </svg>
        <span className="text-sm hidden sm:inline">
          {refreshing ? 'Refreshing...' : 'Refresh'}
        </span>
      </button>

      {/* Inline toast — floats below the button, right-aligned */}
      {toast && (
        <span
          className={`absolute top-full mt-2 right-0 whitespace-nowrap text-xs rounded-lg px-3 py-1.5 border animate-fade-in z-50 ${
            toast.type === 'error'
              ? 'bg-danger/10 border-danger/30 text-danger'
              : 'bg-success/10 border-success/30 text-success'
          }`}
        >
          {toast.message}
        </span>
      )}
    </div>
  )
}