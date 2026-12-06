import { useEffect, useRef } from 'react'

interface EscapeEntry {
  id: symbol
  getHandler: () => () => void
}

const escapeStack: EscapeEntry[] = []
let listening = false

function handleWindowKeyDown(event: KeyboardEvent) {
  if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return
  const top = escapeStack[escapeStack.length - 1]
  if (!top) return
  event.preventDefault()
  event.stopPropagation()
  top.getHandler()()
}

function syncListener() {
  if (typeof window === 'undefined') return
  if (escapeStack.length > 0 && !listening) {
    window.addEventListener('keydown', handleWindowKeyDown)
    listening = true
  } else if (escapeStack.length === 0 && listening) {
    window.removeEventListener('keydown', handleWindowKeyDown)
    listening = false
  }
}

/**
 * Registers a LIFO Escape-key callback so nested overlays/popovers dismiss
 * one layer per keystroke (topmost first) instead of tearing down everything.
 */
export function registerEscapeHandler(getHandler: () => () => void): () => void {
  const id = Symbol('escape')
  escapeStack.push({ id, getHandler })
  syncListener()
  return () => {
    const idx = escapeStack.findIndex((entry) => entry.id === id)
    if (idx !== -1) escapeStack.splice(idx, 1)
    syncListener()
  }
}

/** React hook binding an active layer to the global LIFO Escape stack. */
export function useEscapeHandler(active: boolean, onEscape: () => void): void {
  const handlerRef = useRef(onEscape)
  handlerRef.current = onEscape

  useEffect(() => {
    if (!active) return
    return registerEscapeHandler(() => handlerRef.current)
  }, [active])
}

/** Exposed for unit tests to assert stack push/pop hygiene. */
export function getEscapeStackDepth(): number {
  return escapeStack.length
}
