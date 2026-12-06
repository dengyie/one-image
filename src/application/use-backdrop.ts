import { useCallback, useEffect, useState } from 'react'
import {
  BACKDROP_STORAGE_KEY,
  DEFAULT_BACKDROP,
  normalizeBackdropPreset,
  type BackdropPresetId,
} from './backdrop'

function readSavedBackdrop(): BackdropPresetId {
  if (typeof window === 'undefined') return DEFAULT_BACKDROP
  try {
    return normalizeBackdropPreset(localStorage.getItem(BACKDROP_STORAGE_KEY))
  } catch {
    return DEFAULT_BACKDROP
  }
}

let backdropTransitionTimer: number | undefined

export function applyBackdropToDocument(id: BackdropPresetId, animate = false): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  const prev = root.dataset.backdrop
  const reducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches

  if (animate && !reducedMotion && prev !== id) {
    root.classList.add('oi-theme-transition')
    if (backdropTransitionTimer !== undefined && typeof window !== 'undefined') {
      window.clearTimeout(backdropTransitionTimer)
    }
    if (typeof window !== 'undefined') {
      backdropTransitionTimer = window.setTimeout(() => {
        root.classList.remove('oi-theme-transition')
        backdropTransitionTimer = undefined
      }, 240)
    }
  }

  root.dataset.backdrop = id
}

export function useBackdrop() {
  const [backdrop, setBackdropState] = useState<BackdropPresetId>(() => readSavedBackdrop())

  useEffect(() => {
    applyBackdropToDocument(backdrop, false)
  }, [backdrop])

  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    const onStorage = (e: StorageEvent) => {
      if (e.key === BACKDROP_STORAGE_KEY || e.key === null) {
        const synced = readSavedBackdrop()
        applyBackdropToDocument(synced, false)
        setBackdropState(synced)
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const setBackdrop = useCallback((next: BackdropPresetId) => {
    const normalized = normalizeBackdropPreset(next)
    applyBackdropToDocument(normalized, true)
    setBackdropState(normalized)
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(BACKDROP_STORAGE_KEY, normalized)
      } catch {
        // Ignore storage quota / privacy restrictions
      }
    }
  }, [])

  return { backdrop, setBackdrop }
}
