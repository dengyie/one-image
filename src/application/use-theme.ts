import { useCallback, useEffect, useRef, useState } from 'react'
import {
  DAY_THEME_COLOR,
  NIGHT_THEME_COLOR,
  normalizeThemePreference,
  resolveThemeMode,
  THEME_STORAGE_KEY,
  type ResolvedTheme,
  type ThemePreference,
} from './theme'

function readSavedPreference(): ThemePreference {
  if (typeof window === 'undefined') return 'auto'
  try {
    return normalizeThemePreference(localStorage.getItem(THEME_STORAGE_KEY))
  } catch {
    return 'auto'
  }
}

function readPrefersDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

function currentHour(): number {
  return new Date().getHours()
}

export function useTheme() {
  const [preference, setPreference] = useState<ThemePreference>(() => readSavedPreference())
  const [resolved, setResolved] = useState<ResolvedTheme>(() =>
    resolveThemeMode(readSavedPreference(), readPrefersDark(), currentHour()),
  )
  const preferenceRef = useRef<ThemePreference>(preference)
  const resolvedRef = useRef<ResolvedTheme>(resolved)
  const transitionTimerRef = useRef<number | null>(null)
  preferenceRef.current = preference
  resolvedRef.current = resolved

  const syncDom = useCallback((mode: ThemePreference, nextResolved: ResolvedTheme, animate: boolean) => {
    if (typeof document === 'undefined') return
    const root = document.documentElement
    const wasDark = root.classList.contains('dark')
    const changed = (nextResolved === 'dark') !== wasDark
    if (animate && changed && !prefersReducedMotion()) {
      if (transitionTimerRef.current !== null) window.clearTimeout(transitionTimerRef.current)
      root.classList.add('oi-theme-transition')
      transitionTimerRef.current = window.setTimeout(() => {
        root.classList.remove('oi-theme-transition')
        transitionTimerRef.current = null
      }, 260)
    }
    root.classList.toggle('dark', nextResolved === 'dark')
    root.dataset.theme = mode
    root.dataset.resolvedTheme = nextResolved
    root.style.colorScheme = nextResolved
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) {
      meta.setAttribute('content', nextResolved === 'dark' ? NIGHT_THEME_COLOR : DAY_THEME_COLOR)
    }
  }, [])

  useEffect(() => {
    const mq =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null

    const syncFromPreference = (nextPref: ThemePreference, animate: boolean) => {
      const nextResolved = resolveThemeMode(nextPref, mq ? mq.matches : false, currentHour())
      preferenceRef.current = nextPref
      resolvedRef.current = nextResolved
      setPreference(nextPref)
      setResolved(nextResolved)
      syncDom(nextPref, nextResolved, animate)
    }

    syncFromPreference(readSavedPreference(), false)

    const onMediaChange = () => syncFromPreference(preferenceRef.current, true)
    const onVisibility = () => {
      if (typeof document !== 'undefined' && !document.hidden) syncFromPreference(preferenceRef.current, true)
    }
    const onStorage = (e: StorageEvent) => {
      if (e.key === THEME_STORAGE_KEY || e.key === null) {
        syncFromPreference(readSavedPreference(), true)
      }
    }
    mq?.addEventListener('change', onMediaChange)
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility)
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', onStorage)
    }
    const clockTimer = window.setInterval(() => syncFromPreference(preferenceRef.current, true), 5 * 60 * 1000)

    return () => {
      mq?.removeEventListener('change', onMediaChange)
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility)
        document.documentElement.classList.remove('oi-theme-transition')
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('storage', onStorage)
      }
      window.clearInterval(clockTimer)
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current)
        transitionTimerRef.current = null
      }
    }
  }, [syncDom])

  const applyPreference = useCallback(
    (mode: ThemePreference) => {
      const nextResolved = resolveThemeMode(mode, readPrefersDark(), currentHour())
      preferenceRef.current = mode
      resolvedRef.current = nextResolved
      syncDom(mode, nextResolved, true)
      try {
        localStorage.setItem(THEME_STORAGE_KEY, mode)
      } catch {
        // Ignore storage quota restrictions
      }
      setPreference(mode)
      setResolved(nextResolved)
    },
    [syncDom],
  )

  const toggleDayNight = useCallback(() => {
    applyPreference(resolvedRef.current === 'dark' ? 'light' : 'dark')
  }, [applyPreference])

  const handleThemeChange = useCallback(
    (mode: ThemePreference, _nextResolved: ResolvedTheme) => {
      applyPreference(mode)
    },
    [applyPreference],
  )

  return {
    themePreference: preference,
    resolvedTheme: resolved,
    onThemeChange: handleThemeChange,
    setThemePreference: applyPreference,
    toggleDayNight,
  }
}
