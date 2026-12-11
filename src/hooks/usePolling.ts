import { useEffect, useRef } from 'react'

/** Calls fn now and then every `ms` while the tab is visible. Never overlaps calls. */
export function usePolling(fn: () => Promise<void>, ms: number, enabled = true) {
  const fnRef = useRef(fn)
  fnRef.current = fn

  useEffect(() => {
    if (!enabled) return
    let stopped = false
    let timer: number | undefined
    const tick = async () => {
      if (stopped) return
      if (document.visibilityState === 'visible') {
        try {
          await fnRef.current()
        } catch {
          /* fn handles its own errors */
        }
      }
      if (!stopped) timer = window.setTimeout(tick, ms)
    }
    void tick()
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        window.clearTimeout(timer)
        void tick()
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      stopped = true
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [ms, enabled])
}
