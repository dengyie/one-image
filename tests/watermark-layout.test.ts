import { describe, it, expect } from 'vitest'
import { createEditorState, type AnnotationLayer } from '../src/domain/editor-state'
import {
  WATERMARK_ANGLE_MAX,
  WATERMARK_ANGLE_MIN,
  WATERMARK_FONT_SIZE_MAX,
  WATERMARK_FONT_SIZE_MIN,
  WATERMARK_TILE_DEFAULT_ANGLE,
  clampWatermarkNormalizedPosition,
  computeSingleWatermarkPlacement,
  computeTileWatermarkPlacement,
  resolveWatermarkAngle,
  resolveWatermarkFontSize,
  snapWatermarkPosition,
} from '../src/domain/watermark-layout'

describe('watermark-layout domain helpers', () => {
  it('resolves font size and angle within safe bounds', () => {
    expect(resolveWatermarkFontSize(undefined, false)).toBe(16)
    expect(resolveWatermarkFontSize(undefined, true)).toBe(22)
    expect(resolveWatermarkFontSize(4, false)).toBe(WATERMARK_FONT_SIZE_MIN)
    expect(resolveWatermarkFontSize(200, false)).toBe(WATERMARK_FONT_SIZE_MAX)

    expect(resolveWatermarkAngle({ watermarkStyle: 'corner' })).toBe(0)
    expect(resolveWatermarkAngle({ watermarkStyle: 'tile' })).toBe(WATERMARK_TILE_DEFAULT_ANGLE)
    expect(resolveWatermarkAngle({ watermarkStyle: 'corner', watermarkAngle: -180 })).toBe(WATERMARK_ANGLE_MIN)
    expect(resolveWatermarkAngle({ watermarkStyle: 'corner', watermarkAngle: 180 })).toBe(WATERMARK_ANGLE_MAX)
    expect(resolveWatermarkAngle({ watermarkStyle: 'corner', watermarkAngle: 25 })).toBe(25)
  })

  it('clamps normalized coordinates and magnetically snaps to center axes', () => {
    expect(clampWatermarkNormalizedPosition({ x: -1, y: 2 })).toEqual({ x: 0.04, y: 0.96 })

    const nearCenterX = snapWatermarkPosition({ x: 0.51, y: 0.25 })
    expect(nearCenterX.snappedX).toBe(true)
    expect(nearCenterX.snappedY).toBe(false)
    expect(nearCenterX.position.x).toBe(0.5)
    expect(nearCenterX.position.y).toBe(0.25)

    const deadCenter = snapWatermarkPosition({ x: 0.495, y: 0.505 })
    expect(deadCenter.snappedX).toBe(true)
    expect(deadCenter.snappedY).toBe(true)
    expect(deadCenter.position).toEqual({ x: 0.5, y: 0.5 })
  })

  it('keeps legacy undefined position at bottom-right while honoring explicit watermarkPosition', () => {
    const legacyLayer: AnnotationLayer = {
      id: 'wm_legacy',
      type: 'watermark',
      text: 'OneImage',
      watermarkStyle: 'corner',
      color: '#ffffff',
      strokeWidth: 0,
    }
    const legacy = computeSingleWatermarkPlacement({
      layer: legacyLayer,
      width: 400,
      height: 400,
      scale: 1,
      measureWidth: () => 80,
    })
    expect(legacy.left).toBe(400 - 80 - 16)
    expect(legacy.baselineY).toBe(400 - 16)
    expect(legacy.angleDeg).toBe(0)

    const centered = computeSingleWatermarkPlacement({
      layer: { ...legacyLayer, watermarkPosition: { x: 0.5, y: 0.5 }, watermarkAngle: -20 },
      width: 400,
      height: 400,
      scale: 1,
      measureWidth: () => 80,
    })
    expect(centered.centerX).toBe(200)
    expect(centered.centerY).toBe(200)
    expect(centered.angleDeg).toBe(-20)
  })

  it('computes continuous modulo phase shifts when dragging tile watermarks', () => {
    const baseState = createEditorState(800, 600)
    expect(baseState.crop.width).toBe(800)

    const tileCenter = computeTileWatermarkPlacement({
      layer: {
        id: 'wm_tile',
        type: 'watermark',
        text: 'PRO',
        watermarkStyle: 'tile',
        color: '#ffffff',
        strokeWidth: 0,
      },
      width: 800,
      height: 600,
      scale: 1,
      measureWidth: () => 60,
    })
    expect(tileCenter.normalizedGrip).toEqual({ x: 0.5, y: 0.5 })
    expect(tileCenter.phaseX).toBe(0)
    expect(tileCenter.phaseY).toBe(0)

    const tileShifted = computeTileWatermarkPlacement({
      layer: {
        id: 'wm_tile',
        type: 'watermark',
        text: 'PRO',
        watermarkStyle: 'tile',
        watermarkPosition: { x: 0.72, y: 0.31 },
        color: '#ffffff',
        strokeWidth: 0,
      },
      width: 800,
      height: 600,
      scale: 1,
      measureWidth: () => 60,
    })
    expect(tileShifted.phaseX).toBeGreaterThanOrEqual(0)
    expect(tileShifted.phaseX).toBeLessThan(tileShifted.stepX)
    expect(tileShifted.phaseY).toBeGreaterThanOrEqual(0)
    expect(tileShifted.phaseY).toBeLessThan(tileShifted.stepY)
    expect(tileShifted.phaseX !== 0 || tileShifted.phaseY !== 0).toBe(true)
  })
})
