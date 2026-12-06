export function resolveRenderDimensions(
  sourceWidth: number,
  sourceHeight: number,
  maxEdge: number,
): { width: number; height: number } {
  if (!Number.isFinite(sourceWidth) || !Number.isFinite(sourceHeight) || sourceWidth <= 0 || sourceHeight <= 0) {
    throw new Error('source dimensions must be positive')
  }
  if (maxEdge <= 0 || Number.isNaN(maxEdge)) throw new Error('max edge must be positive')
  const scale = Math.min(1, maxEdge / Math.max(sourceWidth, sourceHeight))
  return {
    width: Math.max(1, Math.round(sourceWidth * scale)),
    height: Math.max(1, Math.round(sourceHeight * scale)),
  }
}

/** Edge length the on-screen preview is rendered at. */
export const PREVIEW_MAX_EDGE = 2400
