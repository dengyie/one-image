import { useCallback, useEffect, useState } from 'react'
import { normalizeThemePreference, resolveThemeMode, THEME_STORAGE_KEY, type ResolvedTheme, type ThemePreference } from './theme'

function readSavedPreference(): ThemePreference {
  if (typeof window === 'undefined') return 'dark'
  try {
    return normalizeThemePreference(localStorage.getItem(THEME_STORAGE_KEY))
  } catch {
    return 'dark'
  }
}

function readPrefersDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

export function useTheme() {
  const [preference, setPreference] = useState<ThemePreference>(() => readSavedPreference())
  const [resolved, setResolved] = useState<ResolvedTheme>(() =>
    resolveThemeMode(readSavedPreference(), readPrefersDark()),
  )

  useEffect(() => {
    const mq = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)')
      : null

    const syncFromDomOrPref = () => {
      const nextPref = readSavedPreference()
      const nextResolved = resolveThemeMode(nextPref, mq ? mq.matches : true)
      setPreference(nextPref)
      setResolved(nextResolved)
      document.documentElement.classList.toggle('dark', nextResolved === 'dark')
      document.documentElement.dataset.theme = nextPref
      document.documentElement.dataset.resolvedTheme = nextResolved
      document.documentElement.style.colorScheme = nextResolved
      const meta = document.querySelector('meta[name="theme-color"]')
      if (meta) meta.setAttribute('content', nextResolved === 'dark' ? '#0c0e11' : '#f5f6f8')
    }

    syncFromDomOrPref()
    if (!mq) return undefined
    mq.addEventListener('change', syncFromDomOrPref)
    return () => mq.removeEventListener('change', syncFromDomOrPref)
  }, [])

  const applyPreference = useCallback((mode: ThemePreference) => {
    const nextResolved = resolveThemeMode(mode, readPrefersDark())
    document.documentElement.classList.toggle('dark', nextResolved === 'dark')
    document.documentElement.dataset.theme = mode
    document.documentElement.dataset.resolvedTheme = nextResolved
    document.documentElement.style.colorScheme = nextResolved
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', nextResolved === 'dark' ? '#0c0e11' : '#f5f6f8')
    try {
      localStorage.setItem(THEME_STORAGE_KEY, mode)
    } catch {
      // Ignore storage quota restrictions
    }
    setPreference(mode)
    setResolved(nextResolved)
  }, [])

  const handleThemeChange = useCallback((mode: ThemePreference, nextResolved: ResolvedTheme) => {
    setPreference(mode)
    setResolved(nextResolved)
  }, [])

  return {
    themePreference: preference,
    resolvedTheme: resolved,
    onThemeChange: handleThemeChange,
    setThemePreference: applyPreference,
  }
}
