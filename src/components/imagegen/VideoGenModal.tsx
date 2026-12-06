import React, { useEffect, useMemo, useRef, useState } from 'react'
import { UiIcon } from '../ui/UiIcon'
import {
  AlertBanner,
  ChatPromptInput,
  Modal,
  ModelSelector,
  PromptChips,
  SegmentedControl,
  UsageMeter,
  type ModelOption,
} from '../kit'
import {
  fetchImagegenCapabilities,
  fetchVideogenQuota,
  generateVideo,
  type VideoResult,
  type VideogenProviderInfo,
} from '../../infrastructure/imagegen-client'
import { GenerationPreview, GenerationStages, VIDEO_STAGES } from './GenerationStages'

interface VideoGenModalProps {
  isOpen: boolean
  onClose: () => void
  onNeedAuth?: () => void
}

const VIDEO_PROMPT_SUGGESTIONS = [
  '航拍云海日出延时摄影，金色阳光穿过云层，电影质感',
  '手冲咖啡拉花慢动作特写，暖色室内灯光，浅景深',
  '赛博朋克雨夜航行镜头，霓虹车流倒映湿润路面',
]

export const VideoGenModal: React.FC<VideoGenModalProps> = ({ isOpen, onClose, onNeedAuth }) => {
  const [providers, setProviders] = useState<VideogenProviderInfo[]>([])
  const [loaded, setLoaded] = useState(false)
  const [providerId, setProviderId] = useState('')
  const [model, setModel] = useState('')
  const [prompt, setPrompt] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastTimedOut, setLastTimedOut] = useState(false)
  const [result, setResult] = useState<VideoResult | null>(null)
  const [quota, setQuota] = useState<{ used: number; cap: number; remaining: number } | null>(null)
  const resultUrlRef = useRef<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const isOpenRef = useRef(isOpen)
  isOpenRef.current = isOpen

  const refreshQuota = () => {
    void fetchVideogenQuota().then((next) => {
      if (next) setQuota(next)
    })
  }

  useEffect(() => {
    if (!isOpen) return
    setError(null)
    let cancelled = false
    void fetchImagegenCapabilities().then((caps) => {
      if (cancelled) return
      const videoProviders = caps?.video?.providers ?? []
      setProviders(videoProviders)
      setLoaded(true)
      if (videoProviders.length > 0) {
        const prevProvider = videoProviders.find((p) => p.id === providerId) ?? videoProviders[0]
        setProviderId(prevProvider.id)
        setModel(prevProvider.models.some((m) => m.id === model) ? model : prevProvider.defaultModel)
      }
    })
    refreshQuota()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) {
      abortRef.current?.abort()
      abortRef.current = null
      setLoading(false)
      if (resultUrlRef.current) {
        URL.revokeObjectURL(resultUrlRef.current)
        resultUrlRef.current = null
      }
      setResult(null)
    }
  }, [isOpen])

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
      abortRef.current = null
      if (resultUrlRef.current) {
        URL.revokeObjectURL(resultUrlRef.current)
        resultUrlRef.current = null
      }
    }
  }, [])

  const provider = providers.find((p) => p.id === providerId)
  const modelInfo = provider?.models.find((m) => m.id === model)

  const selectorModels = useMemo<ModelOption[]>(() => {
    if (!provider) return []
    return provider.models.map((m) => ({
      id: m.id,
      name: m.id,
      provider: provider.name,
      description: m.note ?? undefined,
      isDefault: m.id === provider.defaultModel,
    }))
  }, [provider])

  const handleGenerate = async () => {
    if (loading || !provider) return
    const cleanPrompt = prompt.trim()
    if (!cleanPrompt) {
      setError('请先输入提示词')
      return
    }
    setLoading(true)
    setError(null)
    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current)
      resultUrlRef.current = null
    }
    setResult(null)
    const controller = new AbortController()
    abortRef.current = controller
    const res = await generateVideo(
      {
        provider: provider.id,
        model,
        prompt: cleanPrompt,
        timeoutMs: (modelInfo?.timeoutMs ?? provider.models[0]?.timeoutMs ?? 90_000) + 5_000,
      },
      { signal: controller.signal },
    )
    if (abortRef.current !== controller) return
    abortRef.current = null
    setLoading(false)
    if (controller.signal.aborted || !isOpenRef.current) return
    refreshQuota()
    if (!res.ok || !res.data) {
      if (res.needsAuth) {
        onClose()
        onNeedAuth?.()
        return
      }
      setError(res.message ?? '视频生成失败，请稍后重试')
      setLastTimedOut(res.timedOut === true)
      return
    }
    setLastTimedOut(false)
    resultUrlRef.current = URL.createObjectURL(res.data.blob)
    setResult(res.data)
  }

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      size="lg"
      title="AI 视频生成"
      description="文生视频片段可直接在弹窗中播放与下载，API 密钥仅保存在服务端"
    >
      <div className="space-y-4">
        {loaded && providers.length === 0 && (
          <AlertBanner
            tone="info"
            title="视频生成服务尚未配置"
            description="站点管理员需要在服务端配置视频生成模型后才能使用此功能。"
          />
        )}

        {provider && (
          <>
            <div className="space-y-2.5">
              {providers.length > 1 && (
                <div>
                  <span className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                    生成服务
                  </span>
                  <SegmentedControl
                    size="sm"
                    ariaLabel="视频生成服务"
                    value={providerId}
                    onChange={(id) => {
                      const next = providers.find((p) => p.id === id)
                      setProviderId(id)
                      if (next) setModel(next.defaultModel)
                    }}
                    options={providers.map((p) => ({ value: p.id, label: p.name }))}
                  />
                </div>
              )}

              <div>
                <span className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                  视频模型
                </span>
                <ModelSelector
                  models={selectorModels}
                  selectedId={model}
                  onSelect={(opt) => setModel(opt.id)}
                  showSearch={selectorModels.length > 4}
                  className="!w-full"
                />
              </div>

              {modelInfo?.note && (
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">{modelInfo.note}</p>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">视频镜头描述</span>
                <span className="text-[11px] text-zinc-400">点击示例快速填入</span>
              </div>

              <PromptChips
                suggestions={VIDEO_PROMPT_SUGGESTIONS}
                onSelect={(s) => setPrompt(s)}
                className="!my-0"
              />

              <ChatPromptInput
                value={prompt}
                onChange={setPrompt}
                onSubmit={() => void handleGenerate()}
                onStop={() => abortRef.current?.abort()}
                isGenerating={loading}
                allowAttachments={false}
                placeholder="描述你想要的视频运镜与画面（Enter 生成，Shift+Enter 换行）"
              />
            </div>

            {error && (
              <AlertBanner
                tone="danger"
                title={lastTimedOut ? '视频生成超时' : '视频生成失败'}
                description={
                  lastTimedOut
                    ? `${error} — 上游可能仍在出片，渠道拥堵时换更快的模型更容易成功。`
                    : error
                }
                actionText={lastTimedOut && prompt.trim() ? '重试一次' : undefined}
                onAction={lastTimedOut ? () => void handleGenerate() : undefined}
              />
            )}

            {loading && (
              <GenerationPreview video>
                <GenerationStages
                  timeoutMs={modelInfo?.timeoutMs ?? provider.models[0]?.timeoutMs ?? 90_000}
                  count={1}
                  stages={VIDEO_STAGES}
                />
              </GenerationPreview>
            )}

            {result && resultUrlRef.current && (
              <div className="oi-media-reveal space-y-2">
                <video
                  src={resultUrlRef.current}
                  controls
                  autoPlay
                  loop
                  className="w-full rounded-xl bg-black border border-zinc-200 dark:border-zinc-800 shadow-sm"
                />
                <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
                  <span className="font-mono">
                    {result.model} · {(result.bytes / 1024 / 1024).toFixed(1)} MB · {result.mimeType}
                  </span>
                  <a
                    href={resultUrlRef.current}
                    download={`ai-video-${Date.now()}.${result.mimeType.split('/')[1] ?? 'mp4'}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-100 font-medium transition-colors"
                  >
                    <UiIcon name="download" size={12} />
                    <span>下载视频</span>
                  </a>
                </div>
              </div>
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
                  <span>正在生成视频…</span>
                </>
              ) : (
                <>
                  <UiIcon name="film" className="w-4 h-4" />
                  <span>生成视频</span>
                </>
              )}
            </button>

            {quota && (
              <UsageMeter
                label="今日 AI 视频已用额度"
                used={quota.used}
                limit={quota.cap}
                unit="段"
                className="!p-3"
              />
            )}
          </>
        )}
      </div>
    </Modal>
  )
}
