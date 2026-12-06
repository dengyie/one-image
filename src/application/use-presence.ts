import { useEffect, useState } from 'react'

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

export interface PresenceState {
  /** Whether the element should remain in the DOM (true while entering, open, or exiting). */
  mounted: boolean
  /** True during the exit animation window after `open` flips to false. */
  exiting: boolean
}

/**
 * Coordinates symmetric CSS enter/exit animations before unmounting overlays,
 * drawers, sheets, and floating popovers.
 */
export function usePresence(open: boolean, exitMs = 150): PresenceState {
  const [mounted, setMounted] = useState(open)

  useEffect(() => {
    if (open) {
      setMounted(true)
      return
    }
    if (!mounted) return
    if (exitMs <= 0 || prefersReducedMotion()) {
      setMounted(false)
      return
    }
    const timer = setTimeout(() => setMounted(false), exitMs)
    return () => clearTimeout(timer)
  }, [open, mounted, exitMs])

  return {
    mounted: open || mounted,
    exiting: !open && mounted,
  }
}
