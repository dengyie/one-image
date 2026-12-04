import { describe, expect, it } from 'vitest'
import { normalizeThemePreference, resolveThemeMode } from '../src/application/theme'

describe('theme preference & resolution', () => {
  it('normalizes valid preferences and falls back to darkroom default for invalid values', () => {
    expect(normalizeThemePreference('light')).toBe('light')
    expect(normalizeThemePreference('dark')).toBe('dark')
    expect(normalizeThemePreference('auto')).toBe('auto')
    expect(normalizeThemePreference(null)).toBe('dark')
    expect(normalizeThemePreference(undefined)).toBe('dark')
    expect(normalizeThemePreference('sepia')).toBe('dark')
  })

  it('resolves explicit dark/light regardless of OS prefers-color-scheme', () => {
    expect(resolveThemeMode('dark', false)).toBe('dark')
    expect(resolveThemeMode('dark', true)).toBe('dark')
    expect(resolveThemeMode('light', true)).toBe('light')
    expect(resolveThemeMode('light', false)).toBe('light')
  })

  it('follows system color scheme when preference is auto', () => {
    expect(resolveThemeMode('auto', true)).toBe('dark')
    expect(resolveThemeMode('auto', false)).toBe('light')
  })

  it('defaults unknown/unset modes to darkroom default', () => {
    expect(resolveThemeMode(null, false)).toBe('dark')
    expect(resolveThemeMode('unknown', false)).toBe('dark')
  })
})
