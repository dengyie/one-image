export type BackdropPresetId =
  | 'ripples'
  | 'aurora-silk'
  | 'liquid-prism'
  | 'nebula-flow'
  | 'obsidian-mesh'
  | 'contour'
  | 'minimal'

export const DEFAULT_BACKDROP: BackdropPresetId = 'ripples'
export const BACKDROP_STORAGE_KEY = 'oneimage-backdrop'

export interface BackdropPresetMeta {
  id: BackdropPresetId
  label: string
  tag: string
  moodLabel: string
  description: string
  daySwatch: string
  nightSwatch: string
}

export const BACKDROP_PRESETS: readonly BackdropPresetMeta[] = [
  {
    id: 'ripples',
    label: '霓虹炫彩流体',
    tag: '默认 · WebGL',
    moodLabel: '现代无衬线 · 翡翠',
    description: '鼠标划过泛起彩虹流体水波与涡旋光影',
    daySwatch: 'linear-gradient(135deg, #f6f4ef 0%, #c7f9e5 35%, #fbcfe8 68%, #bae6fd 100%)',
    nightSwatch: 'linear-gradient(135deg, #0a0c10 0%, #059669 36%, #0284c7 70%, #9333ea 100%)',
  },
  {
    id: 'aurora-silk',
    label: '极光丝绸',
    tag: 'WebGL',
    moodLabel: '通透无衬线 · 极光青',
    description: '流动极光与珠光丝绸幕帘，随指针风场轻柔偏折',
    daySwatch: 'linear-gradient(135deg, #f6f4ef 0%, #a7f3d0 34%, #bfdbfe 68%, #f5d0fe 100%)',
    nightSwatch: 'linear-gradient(135deg, #040812 0%, #10b981 36%, #06b6d4 66%, #8b5cf6 100%)',
  },
  {
    id: 'liquid-prism',
    label: '液态棱镜',
    tag: 'WebGL',
    moodLabel: '晶透无衬线 · 棱镜靛',
    description: '液态玻璃折射波纹与色散虹彩高光',
    daySwatch: 'linear-gradient(135deg, #f5f3ee 0%, #bae6fd 35%, #fbcfe8 66%, #bbf7d0 100%)',
    nightSwatch: 'linear-gradient(135deg, #06080f 0%, #0284c7 34%, #7c3aed 68%, #10b981 100%)',
  },
  {
    id: 'nebula-flow',
    label: '星云流场',
    tag: 'WebGL',
    moodLabel: '宽距科技体 · 星云紫',
    description: '深空星云细丝与闪烁星尘，环绕指针引力涡旋',
    daySwatch: 'linear-gradient(135deg, #f6f4ef 0%, #bae6fd 38%, #ddd6fe 72%, #99f6e4 100%)',
    nightSwatch: 'linear-gradient(135deg, #04060d 0%, #1e3a8a 38%, #22d3ee 68%, #a855f7 100%)',
  },
  {
    id: 'obsidian-mesh',
    label: '黑曜流金',
    tag: 'WebGL',
    moodLabel: '典雅衬线体 · 流金',
    description: '丝滑 3D 液态渐变网格，暗夜流金与日光香槟',
    daySwatch: 'linear-gradient(135deg, #f7f4ee 0%, #fde68a 36%, #a7f3d0 70%, #fecdd3 100%)',
    nightSwatch: 'linear-gradient(135deg, #07070a 0%, #d97706 38%, #059669 72%, #be185d 100%)',
  },
  {
    id: 'contour',
    label: '流体等高线',
    tag: 'WebGL',
    moodLabel: '建筑衬线体 · 墨青',
    description: '柔墨地形等高线随指针引力轻盈起伏',
    daySwatch: 'linear-gradient(135deg, #f6f4ef 0%, #e7e5dc 52%, #d1fae5 100%)',
    nightSwatch: 'linear-gradient(135deg, #0a0c10 0%, #0f1f1c 55%, #064e3b 100%)',
  },
  {
    id: 'minimal',
    label: '极简纯光',
    tag: '零 GPU',
    moodLabel: '瑞士无衬线 · 纯净',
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
