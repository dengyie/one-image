import { useEffect, useRef, type RefObject } from 'react'
import { shouldHandleCanvasShortcut, isEditableTarget } from './studio-shortcuts'
import { getEscapeStackDepth } from './escape-stack'

export interface UseStudioShortcutsOptions {
  hasFile: boolean
  isOverlayOpen: boolean
  gestureActiveRef: RefObject<boolean>
  onOpenCommandPalette: () => void
  onOpenShortcuts: () => void
  onCloseTopOverlay: () => boolean
  onClearTool: () => void
  onSelectTool: (tool: 'crop' | 'markup' | 'mosaic' | 'text' | 'adjust' | 'watermark' | 'compress') => void
  onUndo: () => void
  onRedo: () => void
  onCopy: () => void
  onExport: () => void
  onToggleHistory: () => void
  onCompareStart: () => void
  onCompareEnd: () => void
}

export function useStudioShortcuts(options: UseStudioShortcutsOptions): void {
  const optionsRef = useRef(options)
  optionsRef.current = options

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const {
        hasFile,
        isOverlayOpen,
        gestureActiveRef,
        onOpenCommandPalette,
        onOpenShortcuts,
        onCloseTopOverlay,
        onClearTool,
        onSelectTool,
        onUndo,
        onRedo,
        onCopy,
        onExport,
        onToggleHistory,
        onCompareStart,
      } = optionsRef.current

      const mod = e.metaKey || e.ctrlKey
      const key = e.key.toLowerCase()

      if (mod && key === 'k') {
        if (typeof document !== 'undefined' && document.querySelector('[data-confirm-dialog="true"]')) {
          return
        }
        e.preventDefault()
        onOpenCommandPalette()
        return
      }

      if (e.key === 'Escape') {
        if (getEscapeStackDepth() > 0 || e.defaultPrevented) {
          return
        }
        if (onCloseTopOverlay()) {
          e.preventDefault()
          return
        }
        if (!isEditableTarget(e.target as HTMLElement | null)) {
          onClearTool()
        }
        return
      }

      if (!shouldHandleCanvasShortcut(e as unknown as Parameters<typeof shouldHandleCanvasShortcut>[0], {
        isOverlayOpen,
        isGestureActive: Boolean(gestureActiveRef.current),
      })) {
        return
      }

      if ((e.key === '?' || (e.shiftKey && e.key === '/')) && !mod && !e.altKey) {
        e.preventDefault()
        onOpenShortcuts()
        return
      }

      if (mod && key === 'z' && !e.shiftKey) {
        e.preventDefault()
        onUndo()
        return
      }
      if ((mod && key === 'z' && e.shiftKey) || (mod && key === 'y')) {
        e.preventDefault()
        onRedo()
        return
      }
      if (mod && key === 'c' && hasFile) {
        if (typeof window !== 'undefined' && window.getSelection()?.toString()) {
          return
        }
        e.preventDefault()
        onCopy()
        return
      }
      if (mod && key === 's' && hasFile) {
        e.preventDefault()
        onExport()
        return
      }

      if (mod || e.altKey) return

      if (key === 'h') {
        onToggleHistory()
        return
      }
      if (!hasFile) return

      if (key === 'c') onSelectTool('crop')
      else if (key === 'b') onSelectTool('markup')
      else if (key === 'm') onSelectTool('mosaic')
      else if (key === 't') onSelectTool('text')
      else if (key === 'f') onSelectTool('adjust')
      else if (key === 'w') onSelectTool('watermark')
      else if (key === 'o') onSelectTool('compress')
      else if (e.key === '\\') onCompareStart()
    }

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === '\\') optionsRef.current.onCompareEnd()
    }
    const onBlur = () => optionsRef.current.onCompareEnd()

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [])
}
