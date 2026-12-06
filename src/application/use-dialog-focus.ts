import { useEffect, useRef, type RefObject } from 'react'

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

function visibleFocusables(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true' && (el.offsetParent !== null || el === document.activeElement),
  )
}

/**
 * Accessible dialog focus lifecycle:
 * 1) Moves initial focus into `[autofocus]` / first focusable / container on open
 * 2) Traps `Tab` / `Shift+Tab` inside `containerRef`
 * 3) Restores focus to the triggering element on close
 */
export function useDialogFocus(open: boolean, containerRef: RefObject<HTMLElement | null>): void {
  const previousFocusRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!open || typeof document === 'undefined') return undefined

    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null

    const focusTimer = window.setTimeout(() => {
      const container = containerRef.current
      if (!container) return
      if (container.contains(document.activeElement)) return
      const auto = container.querySelector<HTMLElement>('[autofocus]')
      const target = auto ?? visibleFocusables(container)[0] ?? container
      target.focus?.({ preventScroll: true })
    }, 0)

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return
      const container = containerRef.current
      if (!container) return
      const focusables = visibleFocusables(container)
      if (focusables.length === 0) {
        e.preventDefault()
        container.focus?.()
        return
      }
      const first = focusables[0]!
      const last = focusables[focusables.length - 1]!
      const active = document.activeElement as HTMLElement | null
      if (!active || !container.contains(active)) {
        e.preventDefault()
        ;(e.shiftKey ? last : first).focus()
        return
      }
      if (e.shiftKey && (active === first || active === container)) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && active === last) {
        e.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(focusTimer)
      document.removeEventListener('keydown', onKeyDown)
      const prev = previousFocusRef.current
      previousFocusRef.current = null
      if (prev && prev.isConnected) {
        window.setTimeout(() => {
          prev.focus?.({ preventScroll: true })
        }, 0)
      }
    }
  }, [open, containerRef])
}
