import React, { useEffect, useMemo, useRef, useState } from 'react'
import { UiIcon } from '../ui/UiIcon'
import {
  AlertBanner,
  ChatPromptInput,
  FileAttachmentList,
  Modal,
  ModelSelector,
  PromptChips,
  SegmentedControl,
  Tag,
  UsageMeter,
  type ModelOption,
} from '../kit'
import {
  fetchImagegenCapabilities,
  fetchImagegenQuota,
  generateImage,
  base64ToFile,
  formatAspectOption,
  imagegenFailedCount,
  groupImagegenModels,
  resolveImagegenSelection,
  steerSelectionAwayFromGoogleDialect,
  type ImagegenCapabilities,
  type ImagegenModelInfo,
  type ImagegenResponse,
} from '../../infrastructure/imagegen-client'
import {
  prepareReferenceImage,
  REFERENCE_MAX_BYTES,
  REFERENCE_MAX_EDGE,
  type ReferenceImage,
  type ReferenceSource,
} from '../../application/imagegen-input'
import { GenerationStages, GenerationPreview } from './GenerationStages'

export interface ImageGenOutcome {
  model: string
  images: ImagegenResponse['images']
  failed: number
  requestedSize?: string
  elapsedMs?: number
}

interface ImageGenModalProps {
  isOpen: boolean
  onClose: () => void
  onGenerated: (files: File[], outcome: ImageGenOutcome) => void
  currentImage?: File | null
  getCurrentReference?: () => Promise<ReferenceSource | null>
  initialPrompt?: { prompt: string; nonce: number } | null
  onNeedAuth?: () => void
}

const referenceLimitMb = Math.round(REFERENCE_MAX_BYTES / 1024 / 1024)
const RECENT_PROMPTS_KEY = 'oneimage-recent-prompts'

const GENERAL_PROMPT_SUGGESTIONS = [
  '极简产品摄影，金属与磨砂玻璃质感，柔和棚拍光影',
  '电影感雨夜东京街头，霓虹水面倒影，高对比暗调',
  '清新日系胶片人像，窗边自然散射光，浅景深',
]

const ANIME_PROMPT_SUGGESTIONS = [
  '1girl, silver hair, blue eyes, sunlit cherry blossom garden, anime masterpiece, best quality',
  '1boy, rooftop sunset, wind blowing school uniform, warm golden clouds, detailed anime illustration',
  'cozy fantasy alchemy workshop interior, glowing potion bottles, warm lantern light, painterly anime background',
]

const EDIT_PROMPT_SUGGESTIONS = [
  '保持主体与构图不变，整体转为赛博朋克雨夜霓虹光影风格',
  '保持人物特征与姿态，改为吉卜力手绘水彩插画质感',
  '保留前景主体，将背景替换为柔和纯白摄影棚商业背景',
]

const STYLE_MODIFIERS: Array<{ id: string; label: string; token: string }> = [
  { id: 'photo', label: '写实摄影', token: '写实摄影，自然光线，真实景深与细腻质感' },
  { id: 'cinema', label: '电影光影', token: '电影感构图，戏剧化明暗光影，丰富色调层次' },
  { id: 'anime', label: '二次元', token: '精致二次元动漫插画，通透光影，细腻线条' },
  { id: 'product', label: '商业产品', token: '商业静物棚拍，柔光箱轮廓高光，干净背景' },
  { id: 'watercolor', label: '水彩手绘', token: '水彩手绘质感，柔和笔触晕染，纸张肌理' },
  { id: 'cyber', label: '赛博霓虹', token: '赛博朋克霓虹反光，暗调质感，未来都市氛围' },
]

function readRecentPrompts(): string[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.sessionStorage.getItem(RECENT_PROMPTS_KEY)
    const parsed = raw ? (JSON.parse(raw) as unknown) : []
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 4) : []
  } catch {
    return []
  }
}

function saveRecentPrompt(nextPrompt: string): string[] {
  const clean = nextPrompt.trim()
  if (!clean || typeof window === 'undefined') return []
  const merged = [clean, ...readRecentPrompts().filter((p) => p !== clean)].slice(0, 4)
  try {
    window.sessionStorage.setItem(RECENT_PROMPTS_KEY, JSON.stringify(merged))
  } catch {
    // Ignore restricted sessionStorage
  }
  return merged
}

export const ImageGenModal: React.FC<ImageGenModalProps> = ({
  isOpen,
  onClose,
  onGenerated,
  currentImage,
  getCurrentReference,
  initialPrompt,
  onNeedAuth,
}) => {
  const [caps, setCaps] = useState<ImagegenCapabilities | null>(null)
  const [capsLoaded, setCapsLoaded] = useState(false)
  const [providerId, setProviderId] = useState('')
  const [model, setModel] = useState('')
  const [size, setSize] = useState('')
  const [count, setCount] = useState(1)
  const [prompt, setPrompt] = useState('')
  const [recentPrompts, setRecentPrompts] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastTimedOut, setLastTimedOut] = useState(false)
  const [revised, setRevised] = useState<string | null>(null)
  const [quota, setQuota] = useState<{ used: number; cap: number; remaining: number } | null>(null)
  const [reference, setReference] = useState<ReferenceImage | null>(null)
  const [pickingReference, setPickingReference] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const isOpenRef = useRef(isOpen)
  isOpenRef.current = isOpen
  const refSeqRef = useRef(0)
  const selectionRef = useRef({ providerId: '', model: '' })
  selectionRef.current = { providerId, model }

  const refreshQuota = () => {
    void fetchImagegenQuota().then((next) => {
      if (next) setQuota(next)
    })
  }

  useEffect(() => {
    if (!isOpen) return
    setError(null)
    setLastTimedOut(false)
    setRevised(null)
    setRecentPrompts(readRecentPrompts())
    let cancelled = false
    void fetchImagegenCapabilities().then((result) => {
      if (cancelled) return
      setCaps(result && result.enabled ? result : null)
      setCapsLoaded(true)
      if (result && result.enabled && result.providers.length > 0) {
        let resolved = resolveImagegenSelection(
          result.providers,
          selectionRef.current.providerId,
          selectionRef.current.model,
        )
        if (resolved && initialPrompt) {
          resolved = steerSelectionAwayFromGoogleDialect(result.providers, resolved) ?? resolved
        }
        if (resolved) {
          setProviderId(resolved.providerId)
          setModel(resolved.model)
        }
        setSize('')
      }
    })
    refreshQuota()
    return () => {
      cancelled = true
    }
  }, [isOpen, initialPrompt])

  useEffect(() => {
    if (!isOpen) {
      abortRef.current?.abort()
      abortRef.current = null
      refSeqRef.current += 1
      setReference(null)
      setPickingReference(false)
      setLoading(false)
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen || !initialPrompt) return
    setPrompt(initialPrompt.prompt)
    setReference(null)
    setRevised(null)
    setError(null)
    setLastTimedOut(false)
  }, [isOpen, initialPrompt])

  const provider = caps?.providers.find((p) => p.id === providerId)
  const modelInfo: ImagegenModelInfo | undefined = provider?.modelInfos.find((m) => m.id === model)
  const supportsEdit = modelInfo?.edit ?? false
  const referenceReady = capsLoaded && supportsEdit
  const sizes = modelInfo?.sizes ?? provider?.sizes ?? []
  const fixedSizeNote = modelInfo ? modelInfo.fixedSizeNote : (provider?.fixedSizeNote ?? null)
  const modelGroups = useMemo(() => (provider ? groupImagegenModels(provider.modelInfos) : []), [provider])
  const editModels = provider?.modelInfos.filter((m) => m.edit).map((m) => m.label || m.id) ?? []

  const selectorModels = useMemo<ModelOption[]>(() => {
    if (!provider) return []
    const options: ModelOption[] = []
    for (const group of modelGroups) {
      for (const m of group.models) {
        const tags: string[] = []
        if (m.badge) tags.push(m.badge)
        if (m.edit) tags.push('支持参考图')
        if (m.fixedSizeNote) tags.push(m.fixedSizeNote)
        options.push({
          id: m.id,
          name: m.label || m.id,
          provider: m.label && m.label !== m.id ? `${group.family} · ${m.id}` : group.family,
          description: m.note ?? undefined,
          tags,
          isDefault: m.id === provider.defaultModel,
        })
      }
    }
    return options
  }, [modelGroups, provider])

  const switchProvider = (id: string) => {
    const next = caps?.providers.find((p) => p.id === id)
    setProviderId(id)
    if (next && next.modelInfos.length > 0) {
      const nextDefault = next.modelInfos.find((m) => m.id === next.defaultModel) ?? next.modelInfos[0]
      setModel(nextDefault.id)
      setSize('')
      if (!nextDefault.edit) {
        refSeqRef.current += 1
        setPickingReference(false)
        setReference(null)
      }
    }
  }

  const switchModel = (next: string) => {
    setModel(next)
    const nextInfo = provider?.modelInfos.find((m) => m.id === next)
    setSize((prev) => (prev && nextInfo?.sizes.includes(prev) ? prev : ''))
    if (!nextInfo?.edit) {
      refSeqRef.current += 1
      setPickingReference(false)
      setReference(null)
    }
  }

  const acceptReference = async (source: ReferenceSource) => {
    const seq = ++refSeqRef.current
    setPickingReference(true)
    setError(null)
    try {
      const prepared = await prepareReferenceImage(source)
      if (refSeqRef.current !== seq || !isOpenRef.current) return
      setReference(prepared)
    } catch (err: unknown) {
      if (refSeqRef.current !== seq || !isOpenRef.current) return
      setReference(null)
      setError(err instanceof Error ? err.message : '参考图处理失败')
    } finally {
      if (refSeqRef.current === seq) setPickingReference(false)
    }
  }

  const useCurrentImage = async () => {
    const current = await getCurrentReference?.().catch(() => null)
    if (current) {
      await acceptReference(current)
      return
    }
    if (currentImage) {
      await acceptReference({ blob: Promise.resolve(currentImage), mimeType: currentImage.type })
      return
    }
    setError('当前没有可用的图片')
  }

  const useFile = (file: File | null | undefined) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setError('请选择图片文件')
      return
    }
    void acceptReference({ blob: Promise.resolve(file), mimeType: file.type })
  }

  const toggleStyleToken = (token: string) => {
    setPrompt((prev) => {
      const trimmed = prev.trim()
      if (trimmed.includes(token)) {
        return trimmed
          .replace(token, '')
          .replace(/[，,]\s*[，,]/g, '，')
          .replace(/^[，,\s]+|[，,\s]+$/g, '')
      }
      return trimmed ? `${trimmed}，${token}` : token
    })
  }

  const handleGenerate = async (overrideModel?: string) => {
    if (loading) return
    const targetModelId = overrideModel ?? model
    const targetInfo = provider?.modelInfos.find((m) => m.id === targetModelId)
    if (!provider || !targetInfo) return
    const cleanPrompt = prompt.trim()
    if (!cleanPrompt) {
      setError('请先输入提示词')
      return
    }

    const effectiveRef = targetInfo.edit ? reference : null
    const effectiveSize = size && targetInfo.sizes.includes(size) ? size : undefined
    if (overrideModel) {
      setModel(targetModelId)
      if (!targetInfo.edit) setReference(null)
      if (!effectiveSize) setSize('')
    }

    setLoading(true)
    setError(null)
    setLastTimedOut(false)
    setRevised(null)
    const controller = new AbortController()
    abortRef.current = controller
    const result = await generateImage(
      {
        provider: provider.id,
        model: targetModelId,
        prompt: cleanPrompt,
        size: effectiveSize,
        n: count,
        image: effectiveRef ? { mimeType: effectiveRef.mimeType, base64: effectiveRef.base64 } : undefined,
        timeoutMs: (targetInfo.timeoutMs || provider.timeoutMs) + 5_000,
      },
      { signal: controller.signal },
    )
    if (abortRef.current !== controller) return
    abortRef.current = null
    setLoading(false)
    if (controller.signal.aborted || !isOpenRef.current) return
    refreshQuota()
    if (!result.ok || !result.data) {
      if (result.needsAuth) {
        onClose()
        onNeedAuth?.()
        return
      }
      setError(result.message ?? '生成失败，请稍后重试')
      setLastTimedOut(result.timedOut === true)
      return
    }
    setLastTimedOut(false)
    setRecentPrompts(saveRecentPrompt(cleanPrompt))
    if (result.data.revisedPrompt) setRevised(result.data.revisedPrompt)
    let files: File[]
    try {
      files = result.data.images.map((image, index) => base64ToFile(image, index))
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '生成图片解码失败，请重试')
      return
    }
    if (files.length === 0) {
      setError('上游没有返回图片')
      return
    }
    onGenerated(files, {
      model: result.data.model,
      images: result.data.images,
      failed: imagegenFailedCount(result.data),
      requestedSize: result.data.requestedSize,
      elapsedMs: result.data.elapsedMs,
    })
  }

  const promptSuggestions = useMemo(() => {
    if (referenceReady && reference) return EDIT_PROMPT_SUGGESTIONS
    if (model.startsWith('nai-diffusion')) return ANIME_PROMPT_SUGGESTIONS
    return GENERAL_PROMPT_SUGGESTIONS
  }, [model, reference, referenceReady])

  const selectedSizeMeta = size ? formatAspectOption(size) : null
  const canSwitchToDefault = Boolean(provider?.defaultModel && provider.defaultModel !== model)

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      size="xl"
      title="AI 文生图 / 图生图"
      description="云端多模型调度，成图直接进入工作台无损编辑，API 密钥全程留在服务端"
    >
      <div
        className="space-y-4"
        onPaste={(e) => {
          if (!referenceReady) return
          const file = e.clipboardData?.files?.[0]
          if (file && file.type.startsWith('image/')) {
            e.preventDefault()
            useFile(file)
          }
        }}
      >
        {capsLoaded && !caps && (
          <AlertBanner
            tone="info"
            title="生图服务尚未配置"
            description="站点管理员需要在服务端配置 ONEIMAGE_IMAGE_PROVIDERS_FILE 后才能使用 AI 生图。"
          />
        )}

        {caps && provider && modelInfo && (
          <>
            {/* Provider & Model Selectors */}
            <div className="space-y-2.5">
              {caps.providers.length > 1 && (
                <div>
                  <span className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                    生成服务
                  </span>
                  <SegmentedControl
                    size="sm"
                    ariaLabel="选择生成服务"
                    value={providerId}
                    onChange={switchProvider}
                    options={caps.providers.map((p) => ({ value: p.id, label: p.name }))}
                  />
                </div>
              )}

              <div>
                <span className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                  生图模型
                </span>
                <ModelSelector
                  models={selectorModels}
                  selectedId={model}
                  onSelect={(opt) => switchModel(opt.id)}
                  showSearch={selectorModels.length > 4}
                  className="!w-full"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {modelInfo.badge && <Tag label={modelInfo.badge} tone="emerald" size="sm" />}
                <Tag
                  label={supportsEdit ? '支持参考图' : '纯文生图'}
                  tone={supportsEdit ? 'sky' : 'neutral'}
                  size="sm"
                />
                {sizes.length > 0 && <Tag label={`${sizes.length} 档比例可选`} tone="neutral" size="sm" />}
                {fixedSizeNote && <Tag label={fixedSizeNote} tone="neutral" size="sm" />}
                {modelInfo.note && (
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">{modelInfo.note}</span>
                )}
              </div>
            </div>

            {/* Aspect Ratio & Batch Count */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
              <div className="md:col-span-7">
                <span className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                  画面比例与尺寸
                </span>
                {sizes.length > 0 && sizes.length <= 4 ? (
                  <>
                    <SegmentedControl
                      size="sm"
                      fullWidth
                      ariaLabel="画面比例选择"
                      value={size}
                      onChange={setSize}
                      options={[
                        { value: '', label: '默认' },
                        ...sizes.map((s) => ({
                          value: s,
                          label: formatAspectOption(s).label,
                        })),
                      ]}
                    />
                    <p className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                      {selectedSizeMeta
                        ? `请求像素：${selectedSizeMeta.pixels}（成图将自动回读实际宽高）`
                        : '由模型按提示词自动选择最佳构图比例'}
                    </p>
                  </>
                ) : sizes.length > 4 ? (
                  <select
                    aria-label="请求尺寸"
                    value={size}
                    onChange={(e) => setSize(e.target.value)}
                    className="w-full rounded-xl bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700 px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="">模型默认</option>
                    {sizes.map((s) => {
                      const fmt = formatAspectOption(s)
                      return (
                        <option key={s} value={s}>
                          {fmt.label} ({fmt.pixels})
                        </option>
                      )
                    })}
                  </select>
                ) : (
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed pt-1">
                    {fixedSizeNote ? `固定比例：${fixedSizeNote}；` : '尺寸由模型自行决定，'}
                    出图后会在提示中报告实际像素
                  </p>
                )}
              </div>

              <div className="md:col-span-5">
                <span className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                  生成张数（多张并行）
                </span>
                <SegmentedControl
                  size="sm"
                  fullWidth
                  ariaLabel="生成张数"
                  value={String(count)}
                  onChange={(v) => setCount(Number(v))}
                  options={[1, 2, 3, 4].map((n) => ({ value: String(n), label: `${n} 张` }))}
                />
              </div>
            </div>

            {/* Reference Image Section */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  参考图（图生图 / 粘贴或拖入）
                </span>
                {referenceReady && reference && (
                  <button
                    type="button"
                    onClick={() => setReference(null)}
                    className="text-[11px] font-medium text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                  >
                    移除参考图
                  </button>
                )}
              </div>

              <div
                onDragOver={referenceReady ? (e) => e.preventDefault() : undefined}
                onDrop={
                  referenceReady
                    ? (e) => {
                        e.preventDefault()
                        useFile(e.dataTransfer.files?.[0])
                      }
                    : undefined
                }
                className={
                  capsLoaded && !referenceReady
                    ? 'rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-800/30 p-3 opacity-75'
                    : 'rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50/90 dark:bg-zinc-800/40 p-3 space-y-2.5'
                }
              >
                {capsLoaded && !referenceReady ? (
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    当前模型专注纯文生图，不支持参考图（图生图）。
                    {editModels.length > 0
                      ? `切换到 ${editModels.join(' / ')} 后可拖入或粘贴底图。`
                      : '切换到支持参考图的模型后可拖入底图。'}
                  </p>
                ) : (
                  <>
                    {reference ? (
                      <div className="oi-media-reveal flex items-center gap-3">
                        <img
                          src={`data:${reference.mimeType};base64,${reference.base64}`}
                          alt="参考图"
                          className="w-16 h-16 rounded-xl object-cover bg-zinc-200 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 shrink-0"
                        />
                        <div className="flex-1 min-w-0 space-y-1.5">
                          <FileAttachmentList
                            files={[
                              {
                                id: 'ref-image',
                                name: `参考图 (${reference.width}×${reference.height})`,
                                size: reference.bytes,
                                type: reference.mimeType,
                              },
                            ]}
                            onRemove={() => setReference(null)}
                          />
                          <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
                            上传前已压缩到 {REFERENCE_MAX_EDGE}px / {referenceLimitMb}MB 以内
                          </p>
                        </div>
                      </div>
                    ) : (
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                        拖入、粘贴一张底图，或直接使用当前画布；上传前自动压缩到 {REFERENCE_MAX_EDGE}px 以内
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void useCurrentImage()}
                        disabled={pickingReference || loading}
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 border border-zinc-200 dark:border-zinc-700 disabled:opacity-50 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 transition-colors"
                      >
                        使用当前画布
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={pickingReference || loading}
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 border border-zinc-200 dark:border-zinc-700 disabled:opacity-50 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 transition-colors"
                      >
                        选择本地图片
                      </button>
                      {pickingReference && <span className="text-[11px] text-zinc-500">处理中…</span>}
                    </div>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        useFile(e.target.files?.[0])
                        e.target.value = ''
                      }}
                    />
                  </>
                )}
              </div>
            </div>

            {/* Style Chips + Prompt Inspirations (#9) + Recent Prompts + ChatPromptInput (#1) */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400 shrink-0">画面提示词</span>
                <div className="flex flex-wrap items-center gap-1">
                  {STYLE_MODIFIERS.map((mod) => {
                    const active = prompt.includes(mod.token)
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => toggleStyleToken(mod.token)}
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium border transition-colors ${
                          active
                            ? 'bg-emerald-600 border-emerald-600 text-white dark:bg-emerald-500 dark:border-emerald-500 dark:text-zinc-950'
                            : 'bg-zinc-100/80 dark:bg-zinc-800/80 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:border-emerald-500/60'
                        }`}
                      >
                        {active ? `✓ ${mod.label}` : `+ ${mod.label}`}
                      </button>
                    )
                  })}
                </div>
              </div>

              <PromptChips
                suggestions={promptSuggestions}
                onSelect={(s) => setPrompt(s)}
                className="!my-0"
              />

              <ChatPromptInput
                value={prompt}
                onChange={setPrompt}
                onSubmit={() => void handleGenerate()}
                onStop={() => abortRef.current?.abort()}
                isGenerating={loading}
                allowAttachments={referenceReady}
                accept="image/png,image/jpeg,image/webp"
                onAddAttachment={(f) => useFile(f)}
                placeholder={
                  model.startsWith('nai-diffusion')
                    ? '支持 Danbooru 标签或中英文描述（Enter 立即生成，Shift+Enter 换行）'
                    : '描述你想生成的画面或修改指令（Enter 立即生成，Shift+Enter 换行）'
                }
              />

              {recentPrompts.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="text-zinc-400 dark:text-zinc-500 shrink-0">最近使用：</span>
                  {recentPrompts.map((rp) => (
                    <button
                      key={rp}
                      type="button"
                      onClick={() => setPrompt(rp)}
                      title={rp}
                      className="max-w-[190px] truncate px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800/70 text-zinc-600 dark:text-zinc-300 hover:text-emerald-600 dark:hover:text-emerald-400 border border-zinc-200/70 dark:border-zinc-700/70 transition-colors"
                    >
                      {rp}
                    </button>
                  ))}
                </div>
              )}

              {initialPrompt && (
                <AlertBanner
                  tone="info"
                  title="换源重绘预填已就绪"
                  description="已保持无参考图，并自动避开自带 SynthID 频域水印的 Gemini 系模型。"
                />
              )}
            </div>

            {revised && (
              <AlertBanner tone="info" title="模型扩写后的提示词" description={revised} />
            )}

            {error && (
              <AlertBanner
                tone="danger"
                title={lastTimedOut ? '生成超时' : '生成失败'}
                description={
                  lastTimedOut
                    ? `${error} — 上游未出图，本次额度已退还；渠道拥堵时可切换主力模型重试。`
                    : error
                }
                actionText={
                  prompt.trim()
                    ? canSwitchToDefault
                      ? '切换主力模型重试'
                      : lastTimedOut
                        ? '重试一次'
                        : undefined
                    : undefined
                }
                onAction={
                  prompt.trim() && (canSwitchToDefault || lastTimedOut)
                    ? () => void handleGenerate(canSwitchToDefault ? provider.defaultModel : undefined)
                    : undefined
                }
              />
            )}

            {loading && (
              <GenerationPreview size={size || undefined}>
                <GenerationStages timeoutMs={modelInfo.timeoutMs || provider.timeoutMs} count={count} />
              </GenerationPreview>
            )}

            <button
              type="button"
              onClick={() => void handleGenerate()}
              disabled={loading || !prompt.trim()}
              className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 dark:disabled:text-zinc-500 text-white dark:text-zinc-950 rounded-xl py-2.5 text-sm font-semibold transition-colors shadow-sm"
            >
              {loading ? (
                <>
                  <UiIcon name="loader" className="w-4 h-4 animate-spin" />
                  <span>正在生成中…</span>
                </>
              ) : (
                <>
                  <UiIcon name="sparkles" className="w-4 h-4" />
                  <span>{referenceReady && reference ? `使用 ${modelInfo.label || modelInfo.id} 图生图` : '生成图片并进入画板'}</span>
                </>
              )}
            </button>

            {quota && (
              <UsageMeter
                label="今日 AI 生图已用额度"
                used={quota.used}
                limit={quota.cap}
                unit="张"
                className="!p-3"
              />
            )}
          </>
        )}
      </div>
    </Modal>
  )
}
