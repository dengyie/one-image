import { describe, expect, it } from 'vitest'
import {
  DAY_THEME_COLOR,
  NIGHT_THEME_COLOR,
  isNightHour,
  normalizeThemePreference,
  resolveThemeMode,
} from '../src/application/theme'

describe('theme preference & day/night resolution', () => {
  it('normalizes valid preferences and falls back to auto for unset/invalid values', () => {
    expect(normalizeThemePreference('light')).toBe('light')
    expect(normalizeThemePreference('dark')).toBe('dark')
    expect(normalizeThemePreference('auto')).toBe('auto')
    expect(normalizeThemePreference(null)).toBe('auto')
    expect(normalizeThemePreference(undefined)).toBe('auto')
    expect(normalizeThemePreference('sepia')).toBe('auto')
  })

  it('resolves explicit day (light) and night (dark) regardless of OS or clock hour', () => {
    expect(resolveThemeMode('dark', false, 12)).toBe('dark')
    expect(resolveThemeMode('dark', true, 12)).toBe('dark')
    expect(resolveThemeMode('light', true, 23)).toBe('light')
    expect(resolveThemeMode('light', false, 2)).toBe('light')
  })

  it('follows system color scheme and day/night hours (19:00–06:59 night) when preference is auto', () => {
    expect(isNightHour(6)).toBe(true)
    expect(isNightHour(7)).toBe(false)
    expect(isNightHour(18)).toBe(false)
    expect(isNightHour(19)).toBe(true)

    expect(resolveThemeMode('auto', false, 10)).toBe('light')
    expect(resolveThemeMode('auto', false, 21)).toBe('dark')
    expect(resolveThemeMode('auto', true, 10)).toBe('dark')
    expect(resolveThemeMode(null, false, 14)).toBe('light')
    expect(resolveThemeMode(null, false, 2)).toBe('dark')
  })

  it('exports aligned Day/Night meta theme-color constants', () => {
    expect(DAY_THEME_COLOR).toBe('#f6f4ef')
    expect(NIGHT_THEME_COLOR).toBe('#0a0c10')
  })
})
