import { describe, expect, it } from 'vitest'
import {
  formatModKey,
  isEditableTarget,
  isMacPlatform,
  modKeyCaps,
  shouldHandleCanvasShortcut,
} from '../src/application/studio-shortcuts'

describe('studio shortcuts & platform key labels', () => {
  it('detects Apple platforms accurately', () => {
    expect(isMacPlatform('MacIntel')).toBe(true)
    expect(isMacPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)')).toBe(true)
    expect(isMacPlatform('Win32 Windows NT')).toBe(false)
    expect(isMacPlatform('Linux x86_64')).toBe(false)
  })

  it('formats modifier labels & keycaps for macOS vs Windows/Linux', () => {
    expect(formatModKey('k', true)).toBe('⌘K')
    expect(formatModKey('v', false)).toBe('Ctrl+V')
    expect(modKeyCaps('z', true)).toEqual(['⌘', 'Z'])
    expect(modKeyCaps('s', false)).toEqual(['Ctrl', 'S'])
  })

  it('identifies editable DOM-like targets', () => {
    expect(isEditableTarget({ tagName: 'INPUT' })).toBe(true)
    expect(isEditableTarget({ tagName: 'textarea' })).toBe(true)
    expect(isEditableTarget({ tagName: 'SELECT' })).toBe(true)
    expect(isEditableTarget({ tagName: 'DIV', isContentEditable: true })).toBe(true)
    expect(isEditableTarget({ tagName: 'CANVAS' })).toBe(false)
    expect(isEditableTarget(null)).toBe(false)
  })

  it('gates canvas shortcuts when an overlay is open, gesture is active, or focus is editable', () => {
    const cleanEvent = { key: 'c', target: { tagName: 'BODY' } }
    expect(shouldHandleCanvasShortcut(cleanEvent, { isOverlayOpen: false, isGestureActive: false })).toBe(true)
    expect(shouldHandleCanvasShortcut(cleanEvent, { isOverlayOpen: true, isGestureActive: false })).toBe(false)
    expect(shouldHandleCanvasShortcut(cleanEvent, { isOverlayOpen: false, isGestureActive: true })).toBe(false)
    expect(
      shouldHandleCanvasShortcut(
        { key: 'c', target: { tagName: 'INPUT' } },
        { isOverlayOpen: false, isGestureActive: false },
      ),
    ).toBe(false)
  })
})
