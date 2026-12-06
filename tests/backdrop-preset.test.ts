import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  BACKDROP_PRESETS,
  BACKDROP_STORAGE_KEY,
  DEFAULT_BACKDROP,
  getBackdropPresetMeta,
  normalizeBackdropPreset,
} from '../src/application/backdrop'

describe('landing backdrop preset config', () => {
  it('defaults to PointerRipples (霓虹炫彩流体) and lists 7 presets with moodLabels', () => {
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
    for (const preset of BACKDROP_PRESETS) {
      expect(preset.moodLabel.trim().length).toBeGreaterThan(0)
    }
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

  it('pre-hydrates data-backdrop in theme-init.js and defines Day/Night CSS overrides per backdrop', () => {
    const themeInit = readFileSync(resolve('public/theme-init.js'), 'utf8')
    expect(themeInit).toContain('oneimage-backdrop')
    expect(themeInit).toContain('dataset.backdrop')

    const styles = readFileSync(resolve('src/styles.css'), 'utf8')
    for (const id of ['aurora-silk', 'liquid-prism', 'nebula-flow', 'obsidian-mesh', 'contour']) {
      expect(styles).toContain(`:root[data-backdrop="${id}"]`)
      expect(styles).toContain(`:root.dark[data-backdrop="${id}"]`)
    }
  })
})
