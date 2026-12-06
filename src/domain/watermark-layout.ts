import type { AnnotationLayer, Point } from './editor-state'

export const WATERMARK_FONT_FAMILY =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
export const WATERMARK_FONT_SIZE_MIN = 14
export const WATERMARK_FONT_SIZE_MAX = 72
export const WATERMARK_ANGLE_MIN = -60
export const WATERMARK_ANGLE_MAX = 60
export const WATERMARK_TILE_DEFAULT_ANGLE = -30
export const WATERMARK_CENTER_SNAP_THRESHOLD = 0.018

export const WATERMARK_QUICK_ANCHORS: ReadonlyArray<{
  id: 'top-left' | 'center' | 'bottom-right'
  label: string
  position: Point
}> = [
  { id: 'top-left', label: '左上', position: { x: 0.14, y: 0.1 } },
  { id: 'center', label: '居中', position: { x: 0.5, y: 0.5 } },
  { id: 'bottom-right', label: '右下', position: { x: 0.86, y: 0.9 } },
]

export interface SingleWatermarkPlacement {
  text: string
  fontSize: number
  textWidth: number
  textHeight: number
  centerX: number
  centerY: number
  left: number
  baselineY: number
  angleDeg: number
  normalizedCenter: Point
}

export interface TileWatermarkPlacement {
  text: string
  fontSize: number
  stepX: number
  stepY: number
  angleDeg: number
  diag: number
  phaseX: number
  phaseY: number
  gripCenter: Point
  normalizedGrip: Point
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function positiveMod(value: number, period: number): number {
  if (period <= 0) return 0
  return ((value % period) + period) % period
}

export function resolveWatermarkFontSize(fontSize?: number, isTile = false): number {
  const fallback = isTile ? 22 : 16
  const raw = typeof fontSize === 'number' && Number.isFinite(fontSize) ? fontSize : fallback
  return clamp(Math.round(raw), WATERMARK_FONT_SIZE_MIN, WATERMARK_FONT_SIZE_MAX)
}

export function resolveWatermarkAngle(layer: Pick<AnnotationLayer, 'watermarkAngle' | 'watermarkStyle'>): number {
  const isTile = layer.watermarkStyle === 'tile'
  if (typeof layer.watermarkAngle === 'number' && Number.isFinite(layer.watermarkAngle)) {
    return clamp(Math.round(layer.watermarkAngle), WATERMARK_ANGLE_MIN, WATERMARK_ANGLE_MAX)
  }
  return isTile ? WATERMARK_TILE_DEFAULT_ANGLE : 0
}

export function clampWatermarkNormalizedPosition(pos: Point, margin = 0.04): Point {
  const min = clamp(margin, 0, 0.45)
  const max = 1 - min
  return {
    x: clamp(Number.isFinite(pos.x) ? pos.x : 0.5, min, max),
    y: clamp(Number.isFinite(pos.y) ? pos.y : 0.5, min, max),
  }
}

export function snapWatermarkPosition(
  pos: Point,
  threshold = WATERMARK_CENTER_SNAP_THRESHOLD
): { position: Point; snappedX: boolean; snappedY: boolean } {
  const clamped = clampWatermarkNormalizedPosition(pos)
  const snappedX = Math.abs(clamped.x - 0.5) <= threshold
  const snappedY = Math.abs(clamped.y - 0.5) <= threshold
  return {
    position: {
      x: snappedX ? 0.5 : Number(clamped.x.toFixed(4)),
      y: snappedY ? 0.5 : Number(clamped.y.toFixed(4)),
    },
    snappedX,
    snappedY,
  }
}

export function estimateWatermarkTextWidth(
  text: string,
  fontSize: number,
  measureWidth?: (value: string) => number
): number {
  if (measureWidth) {
    const measured = measureWidth(text)
    if (Number.isFinite(measured) && measured > 0) {
      return measured
    }
  }
  let weightedLength = 0
  for (const ch of text) {
    weightedLength += ch.charCodeAt(0) > 127 ? 1.0 : 0.58
  }
  return Math.max(fontSize, fontSize * weightedLength)
}

export function computeSingleWatermarkPlacement(options: {
  layer: AnnotationLayer
  width: number
  height: number
  scale: number
  measureWidth?: (text: string) => number
}): SingleWatermarkPlacement {
  const { layer, width, height, scale, measureWidth } = options
  const text = layer.text || 'OneImage'
  const baseFontSize = resolveWatermarkFontSize(layer.fontSize, false)
  const fontSize = Math.max(12, Math.round(baseFontSize * scale))
  const textWidth = estimateWatermarkTextWidth(text, fontSize, measureWidth)
  const textHeight = Math.max(fontSize, Math.round(fontSize * 1.2))
  const angleDeg = resolveWatermarkAngle(layer)

  if (!layer.watermarkPosition) {
    const pad = Math.max(12, Math.round(16 * scale))
    const left = Math.max(4, width - textWidth - pad)
    const baselineY = Math.max(textHeight + 4, height - pad)
    const centerX = left + textWidth / 2
    const centerY = baselineY - textHeight / 2
    return {
      text,
      fontSize,
      textWidth,
      textHeight,
      centerX,
      centerY,
      left,
      baselineY,
      angleDeg,
      normalizedCenter: {
        x: width > 0 ? clamp(centerX / width, 0.04, 0.96) : 0.86,
        y: height > 0 ? clamp(centerY / height, 0.04, 0.96) : 0.9,
      },
    }
  }

  const normalized = clampWatermarkNormalizedPosition(layer.watermarkPosition)
  const padMin = Math.max(4, Math.round(6 * scale))
  const minCenterX = textWidth / 2 + padMin
  const maxCenterX = width - textWidth / 2 - padMin
  const minCenterY = textHeight / 2 + padMin
  const maxCenterY = height - textHeight / 2 - padMin

  const rawCenterX = normalized.x * width
  const rawCenterY = normalized.y * height
  const centerX = minCenterX <= maxCenterX ? clamp(rawCenterX, minCenterX, maxCenterX) : width / 2
  const centerY = minCenterY <= maxCenterY ? clamp(rawCenterY, minCenterY, maxCenterY) : height / 2

  return {
    text,
    fontSize,
    textWidth,
    textHeight,
    centerX,
    centerY,
    left: centerX - textWidth / 2,
    baselineY: centerY + textHeight / 2,
    angleDeg,
    normalizedCenter: normalized,
  }
}

export function computeTileWatermarkPlacement(options: {
  layer: AnnotationLayer
  width: number
  height: number
  scale: number
  measureWidth?: (text: string) => number
}): TileWatermarkPlacement {
  const { layer, width, height, scale, measureWidth } = options
  const text = layer.text || 'OneImage'
  const baseFontSize = resolveWatermarkFontSize(layer.fontSize, true)
  const fontSize = Math.max(12, Math.round(baseFontSize * scale))
  const textWidth = estimateWatermarkTextWidth(text, fontSize, measureWidth)
  const stepX = Math.max(140, Math.round(textWidth + 80 * scale))
  const stepY = Math.max(90, Math.round(fontSize * 4.5))
  const angleDeg = resolveWatermarkAngle(layer)
  const diag = Math.sqrt(width * width + height * height)

  const normalizedGrip = layer.watermarkPosition
    ? clampWatermarkNormalizedPosition(layer.watermarkPosition, 0.06)
    : { x: 0.5, y: 0.5 }
  const gripCenter = {
    x: normalizedGrip.x * width,
    y: normalizedGrip.y * height,
  }

  const dx = gripCenter.x - width / 2
  const dy = gripCenter.y - height / 2
  const rad = (angleDeg * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const rotatedShiftX = dx * cos + dy * sin
  const rotatedShiftY = -dx * sin + dy * cos

  return {
    text,
    fontSize,
    stepX,
    stepY,
    angleDeg,
    diag,
    phaseX: positiveMod(rotatedShiftX, stepX),
    phaseY: positiveMod(rotatedShiftY, stepY),
    gripCenter,
    normalizedGrip,
  }
}
