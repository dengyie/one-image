export type ThemePreference = 'auto' | 'light' | 'dark'
export type ResolvedTheme = 'light' | 'dark'

export const THEME_STORAGE_KEY = 'oneimage-theme'

export function resolveThemeMode(mode: string | null | undefined, prefersDark: boolean): ResolvedTheme {
  if (mode === 'light' || mode === 'dark') return mode
  if (mode === 'auto') return prefersDark ? 'dark' : 'light'
  return 'dark'
}

export function normalizeThemePreference(mode: string | null | undefined): ThemePreference {
  if (mode === 'auto' || mode === 'light' || mode === 'dark') return mode
  return 'dark'
}
