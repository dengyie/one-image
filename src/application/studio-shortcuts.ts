export interface ShortcutKeyEventLike {
  key: string
  metaKey?: boolean
  ctrlKey?: boolean
  altKey?: boolean
  shiftKey?: boolean
  target?: {
    tagName?: string
    isContentEditable?: boolean
  } | null
}

export interface ShortcutGuardState {
  isOverlayOpen: boolean
  isGestureActive: boolean
}

export function isMacPlatform(platformString?: string): boolean {
  const p = platformString ?? (typeof navigator !== 'undefined' ? `${navigator.platform} ${navigator.userAgent}` : '')
  return /mac|iphone|ipad|ipod/i.test(p)
}

export function formatModKey(key: string, isMac: boolean): string {
  const clean = key.toUpperCase()
  return isMac ? `⌘${clean}` : `Ctrl+${clean}`
}

export function modKeyCaps(key: string, isMac: boolean): string[] {
  return isMac ? ['⌘', key.toUpperCase()] : ['Ctrl', key.toUpperCase()]
}

export function isEditableTarget(target: ShortcutKeyEventLike['target']): boolean {
  if (!target) return false
  if (target.isContentEditable) return true
  const tag = (target.tagName ?? '').toUpperCase()
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
}

/**
 * Returns whether single-key / canvas-editing global shortcuts should execute.
 * CommandPalette (Cmd/Ctrl+K) and Escape are evaluated separately before this gate.
 */
export function shouldHandleCanvasShortcut(
  event: ShortcutKeyEventLike,
  state: ShortcutGuardState,
): boolean {
  if (state.isOverlayOpen) return false
  if (state.isGestureActive) return false
  if (isEditableTarget(event.target)) return false
  return true
}
