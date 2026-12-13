// ============================================================================
// apiLogger.js — Frontend request/error logger
//
// Logs every API call and failure to the browser console in development
// and to Supabase (optional) in production.
// Keeps entries in module-level memory so SmsotpsApiCard can display them.
// ============================================================================

const MAX_LOG_ENTRIES = 50

// In-memory log ring-buffer — survives page navigations within the SPA
// but clears on a hard refresh.
let logEntries = []

// ── Log levels ────────────────────────────────────────────────────────────────
export const LOG_LEVEL = {
  INFO:  'info',
  WARN:  'warn',
  ERROR: 'error',
}

// ── Core logger ───────────────────────────────────────────────────────────────
function addEntry(level, source, message, meta = {}) {
  const entry = {
    id:        crypto.randomUUID(),
    level,
    source,    // e.g. 'smsotps:balance'
    message,
    meta,      // any extra structured data (never put API keys here)
    ts:        new Date().toISOString(),
  }

  // Ring buffer — keep only the last MAX_LOG_ENTRIES
  logEntries = [entry, ...logEntries].slice(0, MAX_LOG_ENTRIES)

  // Browser console output
  const prefix = `[${entry.source}]`
  if (level === LOG_LEVEL.ERROR) {
    console.error(prefix, message, meta)
  } else if (level === LOG_LEVEL.WARN) {
    console.warn(prefix, message, meta)
  } else {
    console.info(prefix, message, meta)
  }

  return entry
}

// ── Public helpers ────────────────────────────────────────────────────────────

/**
 * Log a successful or informational API event.
 * @param {string} source   Identifier like 'smsotps:balance'
 * @param {string} message  Human-readable message
 * @param {object} meta     Optional extra data (no secrets)
 */
export function logInfo(source, message, meta = {}) {
  return addEntry(LOG_LEVEL.INFO, source, message, meta)
}

/**
 * Log a warning (e.g. rate limit, retrying).
 */
export function logWarn(source, message, meta = {}) {
  return addEntry(LOG_LEVEL.WARN, source, message, meta)
}

/**
 * Log an API failure.
 * @param {string} source
 * @param {string} message
 * @param {Error|unknown} err   The caught error object
 */
export function logError(source, message, err = null) {
  return addEntry(LOG_LEVEL.ERROR, source, message, {
    errorMessage: err instanceof Error ? err.message : String(err ?? ''),
  })
}

/**
 * Return a snapshot of recent log entries (newest first).
 * Safe to pass to UI components.
 */
export function getRecentLogs() {
  return [...logEntries]
}

/**
 * Clear all in-memory logs (e.g. for testing).
 */
export function clearLogs() {
  logEntries = []
}