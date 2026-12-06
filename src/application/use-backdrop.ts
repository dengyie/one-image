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

export function useBackdrop() {
  const [backdrop, setBackdropState] = useState<BackdropPresetId>(() => readSavedBackdrop())

  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    const onStorage = (e: StorageEvent) => {
      if (e.key === BACKDROP_STORAGE_KEY || e.key === null) {
        setBackdropState(readSavedBackdrop())
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const setBackdrop = useCallback((next: BackdropPresetId) => {
    const normalized = normalizeBackdropPreset(next)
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
