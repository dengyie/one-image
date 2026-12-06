import React, { Suspense, lazy } from 'react'
import { UiIcon } from '../ui/UiIcon'
import { EmptyStateStarter, FileDropzone, LiquidGlass, SpotlightGlareCard, Tag } from '../kit'
import type { ResolvedTheme } from '../../application/theme'
import { formatRelativeTime } from '../../application/format-time'
import { formatModKey, isMacPlatform } from '../../application/studio-shortcuts'

const FluidContourBackdrop = lazy(() =>
  import('../kit/FluidContourBackdrop').then((m) => ({ default: m.FluidContourBackdrop })),
)

export interface RecentItemPreview {
  id: string
  title: string
  thumbnail: string
  dimensions?: { width: number; height: number }
  updatedAt: number
}

interface EmptyDropzoneProps {
  theme: ResolvedTheme
  onFileSelect: (file: File) => void
  error?: string | null
  recentItems?: RecentItemPreview[]
  onSelectRecent?: (id: string) => void
  onViewAllHistory?: () => void
  /** Present only when the server exposes imagegen providers. */
  onOpenImageGen?: () => void
  /** Present only when the server exposes video models. */
  onOpenVideoGen?: () => void
}

const ACCEPTED_MIME_TYPES = 'image/jpeg,image/png,image/webp,image/avif'
const FORMAT_LABELS = ['JPEG', 'PNG', 'WebP', 'AVIF']
const DARK_CONTOUR_INK: [number, number, number] = [0.24, 0.76, 0.58]
const LIGHT_CONTOUR_INK: [number, number, number] = [0.14, 0.44, 0.34]

export const EmptyDropzone: React.FC<EmptyDropzoneProps> = ({
  theme,
  onFileSelect,
  error,
  recentItems = [],
  onSelectRecent,
  onViewAllHistory,
  onOpenImageGen,
  onOpenVideoGen,
}) => {
  const isMac = isMacPlatform()
  const pasteShortcut = formatModKey('V', isMac)

  return (
    <div className="relative w-full h-full flex flex-col items-center justify-center px-4 pt-20 pb-8 overflow-y-auto bg-[var(--landing-bg)] transition-colors">
      <div
        aria-hidden="true"
        className={`fixed inset-0 pointer-events-none z-0 ${
          theme === 'dark' ? 'oi-landing-night-glow' : 'oi-landing-day-glow'
        }`}
      />
      <Suspense fallback={null}>
        <FluidContourBackdrop
          className="fixed inset-0 pointer-events-none w-full h-full z-0"
          inkColor={theme === 'dark' ? DARK_CONTOUR_INK : LIGHT_CONTOUR_INK}
          speed={0.025}
          interactive
        />
      </Suspense>

      <div className="relative z-10 w-full max-w-xl flex flex-col items-center">
        <LiquidGlass variant="card" intensity="regular" interactive glareOpacity={0.18} className="oi-slide-up w-full max-w-md p-6 sm:p-7">
          <div className="flex flex-col items-center text-center mb-4">
            <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
              浏览器本地图片工作台
            </h1>
            <p className="mt-1.5 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              纯前端像素级处理，原图不离开设备 · 支持 <kbd className="px-1.5 py-0.5 text-[11px] font-mono rounded bg-zinc-200/80 dark:bg-zinc-800 border border-zinc-300/70 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200">{pasteShortcut}</kbd> 直接粘贴
            </p>
          </div>

          <FileDropzone
            accept={ACCEPTED_MIME_TYPES}
            multiple={false}
            maxSizeMb={25}
            hint="支持常见无损与高压缩图像格式 · 单张 ≤ 25 MB"
            onFiles={(accepted) => {
              if (accepted[0]) onFileSelect(accepted[0])
            }}
          />

          <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
            {FORMAT_LABELS.map((fmt) => (
              <Tag key={fmt} label={fmt} tone="neutral" size="sm" />
            ))}
            <Tag label="≤ 25MB" tone="emerald" size="sm" />
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 flex items-center gap-2 rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50/90 dark:bg-rose-950/50 px-3 py-2 text-xs text-rose-700 dark:text-rose-300 select-text"
            >
              <UiIcon name="alert-triangle" size={14} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </LiquidGlass>

        {(onOpenImageGen || onOpenVideoGen) && (
          <div className="oi-slide-up oi-stagger-1 mt-4 flex flex-wrap items-center justify-center gap-2.5">
            {onOpenImageGen && (
              <button
                type="button"
                onClick={onOpenImageGen}
                className="flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50/90 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-500/30 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 active:scale-[0.97] transition-[background-color,transform] shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 cursor-pointer"
              >
                <UiIcon name="sparkles" size={14} />
                <span>没有素材？用 AI 生成一张</span>
              </button>
            )}
            {onOpenVideoGen && (
              <button
                type="button"
                onClick={onOpenVideoGen}
                className="flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50/90 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-500/30 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 active:scale-[0.97] transition-[background-color,transform] shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 cursor-pointer"
              >
                <UiIcon name="film" size={14} />
                <span>用 AI 生成一段视频</span>
              </button>
            )}
          </div>
        )}

        {/* Recent Projects Shelf */}
        {recentItems.length > 0 ? (
          <div className="w-full mt-7 oi-slide-up">
            <div className="flex items-center justify-between mb-3 px-1">
              <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                <UiIcon name="clock" size={14} className="text-emerald-600 dark:text-emerald-400" />
                <span>最近编辑草稿</span>
              </span>
              {onViewAllHistory && (
                <button
                  type="button"
                  onClick={onViewAllHistory}
                  className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-md px-1.5 py-0.5"
                >
                  <span>查看全部 ({recentItems.length})</span>
                  <UiIcon name="arrow-right" size={13} />
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {recentItems.slice(0, 4).map((item) => (
                <SpotlightGlareCard
                  key={item.id}
                  glareOpacity={0.22}
                  enableTilt={false}
                  className="!rounded-2xl !bg-white/85 dark:!bg-zinc-900/75 hover:!border-emerald-400/60 dark:hover:!border-emerald-500/40"
                >
                  <button
                    type="button"
                    onClick={() => onSelectRecent?.(item.id)}
                    className="group/recent relative flex w-full flex-col text-left p-2 cursor-pointer transition-transform active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-2xl"
                  >
                    <div className="w-full aspect-[4/3] rounded-xl overflow-hidden bg-zinc-100 dark:bg-zinc-950 mb-2 relative">
                      {item.thumbnail ? (
                        <img
                          src={item.thumbnail}
                          alt={item.title}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover/recent:scale-[1.03]"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-zinc-400 dark:text-zinc-600">
                          <UiIcon name="image" size={20} />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-zinc-950/45 opacity-0 group-hover/recent:opacity-100 flex items-center justify-center transition-opacity text-white text-[11px] font-medium">
                        继续编辑
                      </div>
                    </div>
                    <div className="text-[11px] font-medium text-zinc-800 dark:text-zinc-100 truncate px-1 w-full">
                      {item.title}
                    </div>
                    <div className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate px-1 mt-0.5 w-full">
                      {formatRelativeTime(item.updatedAt)}
                    </div>
                  </button>
                </SpotlightGlareCard>
              ))}
            </div>
          </div>
        ) : (
          onViewAllHistory && (
            <div className="w-full max-w-md mt-6">
              <EmptyStateStarter
                illustration={<UiIcon name="clock" size={22} className="text-emerald-500" />}
                title="暂无本地编辑历史"
                description="上传或粘贴图片开始创作，所有改动将自动保存为本地草稿"
                variant="plain"
                size="sm"
              />
            </div>
          )
        )}
      </div>
    </div>
  )
}
