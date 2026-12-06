import { describe, expect, it } from 'vitest'
import {
  BACKDROP_PRESETS,
  BACKDROP_STORAGE_KEY,
  DEFAULT_BACKDROP,
  getBackdropPresetMeta,
  normalizeBackdropPreset,
} from '../src/application/backdrop'

describe('landing backdrop preset config', () => {
  it('defaults to PointerRipples (霓虹炫彩流体) and lists 7 presets', () => {
    expect(DEFAULT_BACKDROP).toBe('ripples')
    expect(BACKDROP_STORAGE_KEY).toBe('oneimage-backdrop')
    expect(BACKDROP_PRESETS.map((p) => p.id)).toEqual([
      'ripples',
      'aurora-silk',
      'liquid-prism',
      'nebula-flow',
      'obsidian-mesh',
      'contour',
      'minimal',
    ])
  })

  it('normalizes valid preset IDs and falls back safely to ripples', () => {
    for (const preset of BACKDROP_PRESETS) {
      expect(normalizeBackdropPreset(preset.id)).toBe(preset.id)
      expect(getBackdropPresetMeta(preset.id).label).toBe(preset.label)
    }
    expect(normalizeBackdropPreset(null)).toBe('ripples')
    expect(normalizeBackdropPreset(undefined)).toBe('ripples')
    expect(normalizeBackdropPreset('amber-embers')).toBe('ripples')
    expect(normalizeBackdropPreset('drift-embers')).toBe('ripples')
    expect(normalizeBackdropPreset('aurora-unknown')).toBe('ripples')
  })
})
