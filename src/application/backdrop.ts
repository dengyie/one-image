export type BackdropPresetId = 'ripples' | 'contour' | 'amber-embers' | 'drift-embers' | 'minimal'

export const DEFAULT_BACKDROP: BackdropPresetId = 'ripples'
export const BACKDROP_STORAGE_KEY = 'oneimage-backdrop'

export interface BackdropPresetMeta {
  id: BackdropPresetId
  label: string
  tag: string
  description: string
  daySwatch: string
  nightSwatch: string
}

export const BACKDROP_PRESETS: readonly BackdropPresetMeta[] = [
  {
    id: 'ripples',
    label: '霓虹炫彩流体',
    tag: '默认 · WebGL',
    description: '鼠标划过泛起彩虹流体水波与涡旋光影',
    daySwatch: 'linear-gradient(135deg, #f6f4ef 0%, #c7f9e5 35%, #fbcfe8 68%, #bae6fd 100%)',
    nightSwatch: 'linear-gradient(135deg, #0a0c10 0%, #059669 36%, #0284c7 70%, #9333ea 100%)',
  },
  {
    id: 'contour',
    label: '流体等高线',
    tag: 'WebGL',
    description: '柔墨地形等高线随指针引力轻盈起伏',
    daySwatch: 'linear-gradient(135deg, #f6f4ef 0%, #e7e5dc 52%, #d1fae5 100%)',
    nightSwatch: 'linear-gradient(135deg, #0a0c10 0%, #0f1f1c 55%, #064e3b 100%)',
  },
  {
    id: 'amber-embers',
    label: '琥珀浮烬',
    tag: 'Canvas',
    description: '暖金微粒缓缓升腾，呈现柔和暖光与暗房氛围',
    daySwatch: 'linear-gradient(135deg, #f6f4ef 0%, #fef3c7 52%, #f59e0b 100%)',
    nightSwatch: 'linear-gradient(135deg, #0d0d0d 0%, #452e17 58%, #e6b745 100%)',
  },
  {
    id: 'drift-embers',
    label: '星尘微光',
    tag: 'Canvas',
    description: '青银微尘与细腻颗粒随视线轻盈漂移',
    daySwatch: 'linear-gradient(135deg, #f6f4ef 0%, #e0f2fe 50%, #99f6e4 100%)',
    nightSwatch: 'linear-gradient(135deg, #0a0d12 0%, #162a33 58%, #38bdf8 100%)',
  },
  {
    id: 'minimal',
    label: '极简纯光',
    tag: '零 GPU',
    description: '仅保留静态环境光晕，极致省电与低占用',
    daySwatch: 'radial-gradient(circle at 25% 25%, #fef3c7 0%, #f6f4ef 58%, #e7e5e0 100%)',
    nightSwatch: 'radial-gradient(circle at 25% 25%, #112224 0%, #0a0c10 62%, #050608 100%)',
  },
] as const

const VALID_IDS = new Set<string>(BACKDROP_PRESETS.map((preset) => preset.id))

export function normalizeBackdropPreset(value: string | null | undefined): BackdropPresetId {
  if (value && VALID_IDS.has(value)) return value as BackdropPresetId
  return DEFAULT_BACKDROP
}

export function getBackdropPresetMeta(id: BackdropPresetId): BackdropPresetMeta {
  return BACKDROP_PRESETS.find((preset) => preset.id === id) ?? BACKDROP_PRESETS[0]
}
