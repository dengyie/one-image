import React, { useMemo, useState } from 'react'
import { UiIcon } from '../../ui/UiIcon'
import {
  AlertBanner,
  SegmentedControl,
  StreamingProgressBar,
  Tabs,
  Tag,
  VisionAnalysisCard,
  type VisionAnalysisSection,
} from '../../kit'
import type { ProvenanceRouteResponse } from '../../../infrastructure/provenance-client'
import type { SmartEraseStage } from '../../../infrastructure/inpaint/smart-erase'
import type { SmartEraseMode, EraseKind } from '../../../infrastructure/inpaint/auto-route'
import type { MosaicShape } from './MosaicSubToolbar'
import { SUBTOOLBAR_PANEL_CLASS } from './shared'

export type WatermarkTab = 'add' | 'erase' | 'test'
export type WatermarkLayout = 'tile' | 'corner'
export type WatermarkEraseType = EraseKind

export interface WatermarkSubToolbarProps {
  onAddWatermark: (options: { text: string; layout: WatermarkLayout; opacity: number; color: string }) => void
  onAddEraseRegion: () => void
  onCheckProvenance: (target: 'current' | 'original') => void
  onStripMetadata?: () => void
  isStrippingMetadata?: boolean
  isCheckingProvenance: boolean
  onOpenRegenerate?: () => void
  isPreparingRegen?: boolean
  provenanceResult: ProvenanceRouteResponse | null
  provenanceError?: string | null
  hasEraseAiRegions?: boolean
  onRunErase?: (eraseType: WatermarkEraseType) => void
  isSmartErasing?: boolean
  smartEraseStage?: SmartEraseStage | null
  smartEraseError?: string | null
  eraseMaskShape: MosaicShape
  eraseBrushSize: number
  eraseMode: SmartEraseMode
  serverLamaAvailable?: boolean
  onEraseMaskShapeSelect: (shape: MosaicShape) => void
  onEraseBrushSizeSelect: (size: number) => void
  onEraseModeSelect: (mode: SmartEraseMode) => void
  onClearEraseRegions?: () => void
  activeTab?: WatermarkTab
  onTabChange?: (tab: WatermarkTab) => void
}

const ERASE_BRUSH_SIZES = [
  { label: '细', value: '16' },
  { label: '中', value: '32' },
  { label: '粗', value: '64' },
]

const ERASE_MODES: Array<{ value: SmartEraseMode; label: string; hint: string }> = [
  { value: 'auto', label: '自动', hint: '按选区大小自动选择：小选区本地扩散，大选区高斯磨砂——均为纯本地算法，不下载模型、不重采样、不生成' },
  { value: 'classical', label: '快速', hint: '纯本地扩散填充：不下载模型、不重采样，掩膜外逐位不变' },
  { value: 'migan', label: '标准', hint: 'MI-GAN 合成填充（实验性）：仅建议平坦背景使用，纹理背景下可能出现明显色块；服务端可用时选区会上传到服务器推理（免 27MB 模型下载），否则回退浏览器本地运行' },
  { value: 'lama', label: '高质量', hint: '服务端 LaMa 合成填充：模型常驻服务器、浏览器零下载，大区域修复质量上限更高；仅选区区域会上传到服务器处理，掩膜外像素逐位不变' },
]

const ERASE_TYPE_LABELS: Record<WatermarkEraseType, string> = {
  blur: '磨砂模糊',
  pixel: '像素打码',
  blackout: '实心遮蔽',
  ai: '智能修复',
}

const ERASE_TYPE_HINTS: Record<Exclude<WatermarkEraseType, 'ai'>, string> = {
  blur: '运行后对掩膜内的像素做高斯模糊（强度随选区自适应），掩膜先收紧到检测到的水印笔画；掩膜外像素逐位不变，原图不上传。',
  pixel: '运行后对掩膜内的像素做马赛克（块对齐全局网格），掩膜先收紧到检测到的水印笔画；掩膜外像素逐位不变。',
  blackout: '用纯色完整覆盖选区（不收紧到笔画，保证盖住一切残留）；掩膜外像素逐位不变。',
}

const WATERMARK_COLORS = [
  { label: '半透白', value: 'rgba(255, 255, 255, 0.85)' },
  { label: '暗夜黑', value: 'rgba(0, 0, 0, 0.75)' },
  { label: '警示红', value: 'rgba(239, 68, 68, 0.85)' },
  { label: '安全黄', value: 'rgba(234, 179, 8, 0.85)' },
]

export const WatermarkSubToolbar: React.FC<WatermarkSubToolbarProps> = ({
  onAddWatermark,
  onAddEraseRegion,
  onCheckProvenance,
  onStripMetadata,
  isStrippingMetadata = false,
  isCheckingProvenance,
  onOpenRegenerate,
  isPreparingRegen = false,
  provenanceResult,
  provenanceError,
  hasEraseAiRegions = false,
  onRunErase,
  isSmartErasing = false,
  smartEraseStage,
  smartEraseError,
  eraseMaskShape,
  eraseBrushSize,
  eraseMode,
  serverLamaAvailable = false,
  onEraseMaskShapeSelect,
  onEraseBrushSizeSelect,
  onEraseModeSelect,
  onClearEraseRegions,
  activeTab,
  onTabChange,
}) => {
  const [innerTab, setInnerTab] = useState<WatermarkTab>('add')
  const tab = activeTab ?? innerTab
  const selectTab = (next: WatermarkTab) => {
    if (activeTab === undefined) setInnerTab(next)
    onTabChange?.(next)
  }

  const [text, setText] = useState('OneImage')
  const [layout, setLayout] = useState<WatermarkLayout>('tile')
  const [opacity, setOpacity] = useState(25)
  const [color, setColor] = useState(WATERMARK_COLORS[0].value)
  const [eraseType, setEraseType] = useState<WatermarkEraseType>('blur')

  const stageLabel = useMemo(() => {
    if (!isSmartErasing) return undefined
    if (eraseType !== 'ai') return '正在处理掩膜区域…'
    if (smartEraseStage?.phase === 'model' && smartEraseStage.totalBytes) {
      return `下载模型 ${Math.round((smartEraseStage.loadedBytes ?? 0) / 1048576)}/${Math.round(smartEraseStage.totalBytes / 1048576)}MB`
    }
    if (smartEraseStage?.phase === 'session') return '初始化推理引擎…'
    if (smartEraseStage?.phase === 'upload') return '上传选区到服务器…'
    if (smartEraseStage?.phase === 'inference') {
      if (smartEraseStage.provider === 'classical') return '正在扩散填充…'
      if (smartEraseStage.provider === 'blur') return '正在磨砂填充…'
      if (smartEraseStage.provider === 'lama') return '服务端 LaMa 合成中…'
      return '正在合成修复…'
    }
    return '准备中…'
  }, [eraseType, isSmartErasing, smartEraseStage])

  const stageProgress = useMemo(() => {
    if (!isSmartErasing) return null
    if (smartEraseStage?.phase === 'model' && smartEraseStage.totalBytes) {
      return Math.round(((smartEraseStage.loadedBytes ?? 0) / smartEraseStage.totalBytes) * 100)
    }
    return null
  }, [isSmartErasing, smartEraseStage])

  const provenanceSections = useMemo<VisionAnalysisSection[]>(() => {
    if (!provenanceResult) return []
    const rows: Array<{ key: string; value: string }> = []
    if (provenanceResult.evidence.length === 0) {
      rows.push({ key: '云端凭据检测', value: '未检出可信的 AI 隐形水印或 C2PA 凭据' })
    } else {
      for (const ev of provenanceResult.evidence) {
        rows.push({
          key: ev.signal === 'c2pa' ? 'C2PA 凭据' : 'SynthID 隐形水印',
          value: ev.outcome === 'detected' ? '已检出信号 (DETECTED)' : '未检出 (NOT DETECTED)',
        })
      }
    }
    for (const sig of provenanceResult.localSignals) {
      rows.push({
        key: sig.kind === 'C2PA' ? '文件内 C2PA 清单' : `${sig.kind} 元数据`,
        value: `存在于 ${sig.location}`,
      })
    }
    for (const selfSig of provenanceResult.selfDeclared ?? []) {
      rows.push({
        key: '制作方声明',
        value: selfSig.statement.length > 48 ? `${selfSig.statement.slice(0, 48)}…` : selfSig.statement,
      })
    }
    if (provenanceResult.actualSize) {
      rows.push({
        key: '核验尺寸',
        value: `${provenanceResult.actualSize.width}×${provenanceResult.actualSize.height}`,
      })
    }
    return [
      {
        heading: `${provenanceResult.source === 'openai' ? 'OPENAI / PROVENANCE' : '本地信号扫描（官方检测不可用）'} · ${new Date(provenanceResult.checkedAt).toLocaleTimeString()}`,
        rows,
      },
    ]
  }, [provenanceResult])

  return (
    <div className={`oi-slide-up flex flex-col gap-2.5 p-3 rounded-2xl max-w-md w-full ${SUBTOOLBAR_PANEL_CLASS}`}>
      {/* Mode Tabs (#55) */}
      <Tabs
        variant="pills"
        ariaLabel="水印功能切换"
        activeId={tab}
        onChange={(id) => selectTab(id as WatermarkTab)}
        tabs={[
          { id: 'add', label: '添加水印', icon: 'type' },
          { id: 'erase', label: '消除水印', icon: 'mosaic' },
          { id: 'test', label: '隐形水印检测', icon: 'shield-check' },
        ]}
      />

      {/* Tab 1: 添加水印 */}
      {tab === 'add' && (
        <div className="flex flex-col gap-2.5 pt-0.5">
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-zinc-600 dark:text-zinc-400 w-14 shrink-0">水印文字</span>
            <input
              type="text"
              value={text}
              maxLength={40}
              placeholder="输入水印文字..."
              onChange={(e) => setText(e.target.value)}
              className="flex-1 px-2.5 py-1 rounded-lg bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700/80 text-zinc-900 dark:text-zinc-100 text-[11px] focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <SegmentedControl
              size="sm"
              ariaLabel="水印排版"
              value={layout}
              onChange={(v) => setLayout(v as WatermarkLayout)}
              options={[
                { value: 'tile', label: '45° 平铺' },
                { value: 'corner', label: '右下角落款' },
              ]}
            />

            <div className="flex items-center gap-1.5">
              {WATERMARK_COLORS.map((c) => (
                <button
                  key={c.label}
                  type="button"
                  onClick={() => setColor(c.value)}
                  aria-label={c.label}
                  title={c.label}
                  className={`w-5 h-5 sm:w-4 sm:h-4 rounded-full border transition-all ${
                    color === c.value
                      ? 'border-emerald-500 scale-115 ring-2 ring-emerald-500/30'
                      : 'border-zinc-300 dark:border-zinc-700 hover:scale-105'
                  }`}
                  style={{ backgroundColor: c.value }}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] text-zinc-600 dark:text-zinc-400 w-14 shrink-0">透明度</span>
            <input
              type="range"
              min={10}
              max={80}
              step={5}
              aria-label="水印透明度"
              value={opacity}
              onChange={(e) => setOpacity(Number(e.target.value))}
              className="flex-1"
            />
            <span className="text-[11px] font-mono tabular-nums text-zinc-600 dark:text-zinc-400 w-8 text-right">{opacity}%</span>
          </div>

          <button
            type="button"
            onClick={() => onAddWatermark({ text: text || 'OneImage', layout, opacity: opacity / 100, color })}
            className="flex items-center justify-center gap-1.5 w-full py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 font-semibold text-[11px] transition-all shadow-sm shadow-emerald-500/20"
          >
            <UiIcon name="check" size={13} strokeWidth={2.5} />
            <span>盖入当前画布（支持撤销/重做）</span>
          </button>
        </div>
      )}

      {/* Tab 2: 消除水印 */}
      {tab === 'erase' && (
        <div className="flex flex-col gap-2.5 pt-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-zinc-600 dark:text-zinc-400 w-14 shrink-0">消除方式</span>
            <div className="max-w-full overflow-x-auto">
              <SegmentedControl
                size="sm"
                ariaLabel="消除方式"
                value={eraseType}
                onChange={(v) => setEraseType(v as WatermarkEraseType)}
                options={(Object.keys(ERASE_TYPE_LABELS) as WatermarkEraseType[]).map((type) => ({
                  value: type,
                  label: ERASE_TYPE_LABELS[type],
                }))}
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-zinc-600 dark:text-zinc-400 w-14 shrink-0">选区方式</span>
            <SegmentedControl
              size="sm"
              ariaLabel="选区方式"
              value={eraseMaskShape}
              onChange={(v) => onEraseMaskShapeSelect(v as MosaicShape)}
              options={[
                { value: 'brush', label: '涂抹水印', icon: 'brush' },
                { value: 'rect', label: '框选水印', icon: 'square' },
              ]}
            />
          </div>

          {eraseMaskShape === 'brush' ? (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-zinc-600 dark:text-zinc-400 w-14 shrink-0">笔刷粗细</span>
              <SegmentedControl
                size="sm"
                ariaLabel="擦除笔刷粗细"
                value={String(eraseBrushSize)}
                onChange={(v) => onEraseBrushSizeSelect(Number(v))}
                options={ERASE_BRUSH_SIZES}
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={onAddEraseRegion}
              className="flex items-center justify-center gap-1.5 w-full py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 font-semibold text-[11px] transition-all shadow-sm"
            >
              <UiIcon name="crop" size={13} strokeWidth={2.2} />
              <span>生成消除选框</span>
            </button>
          )}

          {eraseType === 'ai' && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-zinc-600 dark:text-zinc-400 w-14 shrink-0">填充引擎</span>
              <SegmentedControl
                size="sm"
                ariaLabel="AI 填充引擎"
                value={eraseMode}
                onChange={(v) => onEraseModeSelect(v as SmartEraseMode)}
                options={ERASE_MODES.filter((mode) => mode.value !== 'lama' || serverLamaAvailable).map((m) => ({
                  value: m.value,
                  label: m.label,
                }))}
              />
            </div>
          )}

          <p className="text-[11px] text-zinc-600 dark:text-zinc-400 leading-relaxed bg-zinc-100/80 dark:bg-zinc-800/50 px-2.5 py-2 rounded-xl border border-zinc-200/80 dark:border-zinc-700/60">
            {eraseType === 'ai'
              ? `${ERASE_MODES.find((mode) => mode.value === eraseMode)?.hint}；掩膜外像素逐位保留${
                  eraseMode === 'lama' ? '，选区区域会上传到服务器处理' : '，原图不上传'
                }。`
              : ERASE_TYPE_HINTS[eraseType]}
          </p>

          {isSmartErasing && (
            <StreamingProgressBar value={stageProgress} label={stageLabel} status="streaming" />
          )}

          <button
            type="button"
            disabled={isSmartErasing || !hasEraseAiRegions}
            onClick={() => onRunErase?.(eraseType)}
            className="flex items-center justify-center gap-1.5 w-full py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 dark:disabled:text-zinc-500 text-white dark:text-zinc-950 font-semibold text-[11px] transition-all shadow-sm"
          >
            {isSmartErasing ? (
              <>
                <span className="animate-spin inline-flex"><UiIcon name="loader" size={13} /></span>
                <span>{stageLabel || '正在处理…'}</span>
              </>
            ) : (
              <>
                <UiIcon name="sparkles" size={13} />
                <span>{hasEraseAiRegions ? `运行${ERASE_TYPE_LABELS[eraseType]}（虚线区域）` : '请先在画面上涂抹或框选水印'}</span>
              </>
            )}
          </button>

          {hasEraseAiRegions && onClearEraseRegions && (
            <button
              type="button"
              disabled={isSmartErasing}
              onClick={onClearEraseRegions}
              className="flex items-center justify-center gap-1.5 w-full py-1 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 text-[11px] transition-all border border-zinc-200 dark:border-zinc-700/60 disabled:opacity-50"
            >
              <UiIcon name="trash" size={12} />
              <span>清除全部消除选区</span>
            </button>
          )}

          {smartEraseError && (
            <AlertBanner tone="danger" title="擦除失败" description={smartEraseError} />
          )}
        </div>
      )}

      {/* Tab 3: 测试隐形水印与溯源 */}
      {tab === 'test' && (
        <div className="flex flex-col gap-2 pt-0.5 max-h-[42vh] overflow-y-auto pr-0.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isCheckingProvenance}
              onClick={() => onCheckProvenance('current')}
              className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 font-semibold text-[11px] transition-all shadow-sm disabled:opacity-50"
            >
              {isCheckingProvenance ? (
                <span className="animate-spin inline-flex"><UiIcon name="loader" size={12} /></span>
              ) : (
                <UiIcon name="sparkles" size={12} />
              )}
              <span>检测当前编辑图</span>
            </button>
            <button
              type="button"
              disabled={isCheckingProvenance}
              onClick={() => onCheckProvenance('original')}
              className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 text-[11px] transition-all border border-zinc-200 dark:border-zinc-700/60 disabled:opacity-50"
            >
              <span>检测原图</span>
            </button>
          </div>

          {provenanceError && (
            <AlertBanner tone="danger" title="溯源检测失败" description={provenanceError} />
          )}

          {provenanceResult && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <Tag
                  label={
                    provenanceResult.evidence.some((e) => e.outcome === 'detected') ||
                    provenanceResult.localSignals.length > 0
                      ? '检出 AI / 元数据信号'
                      : '未检出明显 AI 水印'
                  }
                  tone={
                    provenanceResult.evidence.some((e) => e.outcome === 'detected')
                      ? 'rose'
                      : provenanceResult.localSignals.length > 0
                        ? 'amber'
                        : 'emerald'
                  }
                  size="sm"
                />
              </div>
              <VisionAnalysisCard sections={provenanceSections} className="!p-2.5" />
            </div>
          )}

          <button
            type="button"
            disabled={isStrippingMetadata}
            onClick={() => onStripMetadata?.()}
            className="flex items-center justify-center gap-1.5 w-full py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 dark:disabled:text-zinc-500 text-white dark:text-zinc-950 font-semibold text-[11px] transition-all"
          >
            {isStrippingMetadata ? <span className="animate-spin inline-flex"><UiIcon name="loader" size={12} /></span> : <UiIcon name="shield-check" size={12} />}
            <span>{isStrippingMetadata ? '正在清理可移除信息…' : '清除可移除的隐形信息'}</span>
          </button>

          {onOpenRegenerate && (
            <button
              type="button"
              disabled={isPreparingRegen}
              onClick={() => onOpenRegenerate?.()}
              title="AI 依据画面描述重新生成一张不带参考图的新图：能通过官方检测，但画面是重绘、不是原图"
              className="flex items-center justify-center gap-1.5 w-full py-1.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 border border-zinc-200 dark:border-zinc-700/60 text-zinc-700 dark:text-zinc-200 text-[11px] transition-all disabled:opacity-50"
            >
              {isPreparingRegen ? <span className="animate-spin inline-flex"><UiIcon name="loader" size={12} /></span> : <UiIcon name="sparkles" size={12} />}
              <span>{isPreparingRegen ? '正在生成画面描述…' : '换源重绘（新图，可过官方检测）'}</span>
            </button>
          )}

          <p className="text-[10px] text-zinc-500 dark:text-zinc-400 leading-tight">
            注：检测 SynthID 像素频域信号与 C2PA 凭证。清理仅移除 EXIF/GPS/XMP/C2PA 容器信息，不重绘像素；SynthID 无法无损擦除。
          </p>
        </div>
      )}
    </div>
  )
}
