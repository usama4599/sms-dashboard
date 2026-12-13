// Standard safe-interval hook (Dan Abramov pattern).
// The interval always calls the LATEST version of callback via a ref,
// so stale closures are never an issue.
// Pass delay=null to pause the interval without unmounting the component.

import { useEffect, useRef } from 'react'

export function useInterval(callback, delay) {
  const savedCallback = useRef(callback)

  // Keep ref in sync with latest callback without restarting the interval
  useEffect(() => {
    savedCallback.current = callback
  }, [callback])

  useEffect(() => {
    if (delay == null) return
    const id = setInterval(() => savedCallback.current(), delay)
    return () => clearInterval(id)
  }, [delay])
}