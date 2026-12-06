export type ThemePreference = 'auto' | 'light' | 'dark'
export type ResolvedTheme = 'light' | 'dark'

export const THEME_STORAGE_KEY = 'oneimage-theme'
export const DAY_THEME_COLOR = '#f6f4ef'
export const NIGHT_THEME_COLOR = '#0a0c10'

/**
 * Day window: 07:00–18:59; Night window: 19:00–06:59.
 * Aligns with awesome-ui #10 ThemeToggle time perception so `'auto'` mode
 * switches deterministically between Daylight Studio (07:00–18:59) and Night
 * Darkroom (19:00–06:59), falling back to OS preference when hour is omitted.
 */
export function isNightHour(hour: number): boolean {
  return hour >= 19 || hour < 7
}

export function resolveThemeMode(
  mode: string | null | undefined,
  prefersDark: boolean,
  hour?: number,
): ResolvedTheme {
  if (mode === 'light' || mode === 'dark') return mode
  if (typeof hour === 'number' && Number.isFinite(hour)) {
    return isNightHour(hour) ? 'dark' : 'light'
  }
  return prefersDark ? 'dark' : 'light'
}

export function normalizeThemePreference(mode: string | null | undefined): ThemePreference {
  if (mode === 'auto' || mode === 'light' || mode === 'dark') return mode
  return 'auto'
}
