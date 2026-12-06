import React from 'react'
import { BACKDROP_PRESETS, type BackdropPresetId } from '../../application/backdrop'
import type { ResolvedTheme, ThemePreference } from '../../application/theme'
import { SegmentedControl, SideDrawer, Tag, ThemeToggle, ToggleSwitch } from '../kit'
import { UiIcon } from '../ui/UiIcon'

export interface StudioSettingsDrawerProps {
  isOpen: boolean
  onClose: () => void
  themePreference: ThemePreference
  resolvedTheme: ResolvedTheme
  onThemeChange: (mode: ThemePreference, resolved: ResolvedTheme) => void
  backdrop: BackdropPresetId
  onBackdropChange: (next: BackdropPresetId) => void
  hasImage: boolean
  outputMime: string
  onOutputMimeChange: (mime: string) => void
  stripMetadata: boolean
  onToggleStripMetadata: (checked: boolean) => void
}

const EXPORT_FORMAT_OPTIONS = [
  { value: 'image/webp', label: 'WebP' },
  { value: 'image/png', label: 'PNG' },
  { value: 'image/jpeg', label: 'JPEG' },
  { value: 'image/avif', label: 'AVIF' },
]

export const StudioSettingsDrawer: React.FC<StudioSettingsDrawerProps> = ({
  isOpen,
  onClose,
  themePreference,
  resolvedTheme,
  onThemeChange,
  backdrop,
  onBackdropChange,
  hasImage,
  outputMime,
  onOutputMimeChange,
  stripMetadata,
  onToggleStripMetadata,
}) => {
  return (
    <SideDrawer
      isOpen={isOpen}
      onClose={onClose}
      title="外观与工作台设置"
      description="主题模式、启动页动态背景与默认导出偏好保存在当前浏览器"
      size="md"
    >
      <div className="space-y-6 select-none">
        {/* 1. Theme Appearance */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">外观主题</h3>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                {themePreference === 'auto'
                  ? '已启用自动切换：07:00–19:00 白天画室，其余时间深空暗房'
                  : resolvedTheme === 'dark'
                    ? '当前锁定为深空暗房（低眩光暗色）'
                    : '当前锁定为日光画室（暖石明亮浅色）'}
              </p>
            </div>
            <Tag
              label={resolvedTheme === 'dark' ? '夜晚暗房' : '白天画室'}
              tone={resolvedTheme === 'dark' ? 'sky' : 'emerald'}
              size="sm"
            />
          </div>
          <div className="pt-0.5">
            <ThemeToggle value={themePreference} onChange={onThemeChange} />
          </div>
        </section>

        {/* 2. Configurable Landing Backdrop */}
        <section className="space-y-2.5 border-t border-zinc-100 dark:border-zinc-800 pt-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">启动页动态背景</h3>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                {hasImage
                  ? '动态背景仅在未载入图片时渲染，编辑画布期间自动休眠节省 GPU'
                  : '支持实时切换并即时预览效果，默认采用霓虹炫彩流体'}
              </p>
            </div>
          </div>

          <div role="radiogroup" aria-label="选择启动页动态背景" className="grid grid-cols-1 gap-2">
            {BACKDROP_PRESETS.map((preset) => {
              const active = backdrop === preset.id
              const swatch = resolvedTheme === 'dark' ? preset.nightSwatch : preset.daySwatch
              return (
                <button
                  key={preset.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  data-backdrop-option={preset.id}
                  onClick={() => onBackdropChange(preset.id)}
                  className={`flex items-center gap-3 w-full text-left p-2.5 rounded-xl border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--oi-accent,#10b981)] cursor-pointer ${
                    active
                      ? 'border-[var(--oi-accent,#10b981)] bg-[var(--oi-accent-soft,rgba(16,185,129,0.12))] shadow-xs'
                      : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/60 hover:border-zinc-300 dark:hover:border-zinc-700'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="w-11 h-9 rounded-lg shrink-0 border border-black/10 dark:border-white/10 shadow-inner"
                    style={{ background: swatch }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className="oi-display-heading text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        {preset.label}
                      </span>
                      <Tag
                        label={preset.tag}
                        tone={preset.id === 'ripples' ? 'emerald' : 'neutral'}
                        size="sm"
                      />
                      <span className="text-[10px] font-medium text-[var(--oi-accent-text,#047857)] opacity-85">
                        {preset.moodLabel}
                      </span>
                    </span>
                    <span className="block text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                      {preset.description}
                    </span>
                  </span>
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      active
                        ? 'bg-[var(--oi-accent,#059669)] text-[var(--oi-accent-solid-fg,#ffffff)]'
                        : 'border border-zinc-300 dark:border-zinc-700 text-transparent'
                    }`}
                  >
                    <UiIcon name="check" size={12} strokeWidth={2.5} />
                  </span>
                </button>
              )
            })}
          </div>
        </section>

        {/* 3. Default Export Preferences */}
        <section className="space-y-3 border-t border-zinc-100 dark:border-zinc-800 pt-5">
          <div>
            <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">默认导出偏好</h3>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
              用于顶栏快捷「保存」与压缩转换面板默认值
            </p>
          </div>

          <div className="space-y-1.5">
            <span className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-300">默认输出格式</span>
            <SegmentedControl
              size="sm"
              fullWidth
              ariaLabel="默认输出格式"
              value={outputMime}
              onChange={onOutputMimeChange}
              options={EXPORT_FORMAT_OPTIONS}
            />
          </div>

          <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/40 p-3">
            <ToggleSwitch
              size="sm"
              checked={stripMetadata}
              onChange={(checked) => onToggleStripMetadata(checked)}
              label="导出时自动抹除 EXIF / GPS 隐私元数据"
              description="无损剥离相机型号、拍摄位置、XMP 与 C2PA 容器标注"
            />
          </div>
        </section>
      </div>
    </SideDrawer>
  )
}

export default StudioSettingsDrawer
