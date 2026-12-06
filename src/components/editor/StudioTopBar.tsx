import React, { useEffect, useRef, useState } from 'react'
import { formatBytes } from '../../domain/format'
import type { SafeUser } from '../../infrastructure/auth-client'
import { formatModKey, isMacPlatform } from '../../application/studio-shortcuts'
import type { ResolvedTheme, ThemePreference } from '../../application/theme'
import { UiIcon } from '../ui/UiIcon'
import { AccountSwitcher, type AccountSwitcherMenuItem } from '../kit/AccountSwitcher'
import { LiquidGlass } from '../kit/LiquidGlass'
import { StatusIndicator } from '../kit/StatusIndicator'
import { Tag } from '../kit/Tag'
import { ThemeToggle } from '../kit/ThemeToggle'
import { Tooltip } from '../kit/Tooltip'
import { ZoomControlBar } from '../kit/ZoomControlBar'
import { useEscapeHandler } from '../../application/escape-stack'

export interface StudioTopBarProps {
  hasImage: boolean
  fileName?: string
  fileSize?: number
  dimensions?: { width: number; height: number }
  zoomPercent?: number
  canUndo?: boolean
  canRedo?: boolean
  canReset?: boolean
  isComparingOriginal?: boolean
  isProcessing?: boolean
  isOneClickCleaning?: boolean
  serverMiganWarm?: boolean
  user: SafeUser | null
  historyCount: number
  themeMode?: ThemePreference
  resolvedTheme?: ResolvedTheme
  onThemeChange: (mode: ThemePreference, resolved: ResolvedTheme) => void
  onOpenCommandPalette: () => void
  onOpenShortcuts: () => void
  onOpenSettings?: () => void
  onOpenHistory: () => void
  onOpenAuth: () => void
  onOpenProfile: () => void
  onLogout: () => void
  onOpenMobileSheet?: () => void
  onOpenImageGen?: () => void
  onOpenVideoGen?: () => void
  onOneClickCleanWatermark?: () => void
  onUndo?: () => void
  onRedo?: () => void
  onRevert?: () => void
  onZoomIn?: () => void
  onZoomOut?: () => void
  onZoomTo?: (percent: number) => void
  onZoomReset?: () => void
  onCompareStart?: () => void
  onCompareEnd?: () => void
  onReplaceImage?: () => void
  onQuickExport?: () => void
  onExportFormat?: (mime: string) => void
  onCopyToClipboard?: () => void
}

export const StudioTopBar: React.FC<StudioTopBarProps> = ({
  hasImage,
  fileName = '',
  fileSize = 0,
  dimensions = { width: 0, height: 0 },
  zoomPercent = 100,
  canUndo = false,
  canRedo = false,
  canReset = false,
  isComparingOriginal = false,
  isProcessing = false,
  isOneClickCleaning = false,
  serverMiganWarm = false,
  user,
  historyCount,
  themeMode,
  resolvedTheme = 'dark',
  onThemeChange,
  onOpenCommandPalette,
  onOpenShortcuts,
  onOpenSettings,
  onOpenHistory,
  onOpenAuth,
  onOpenProfile,
  onLogout,
  onOpenMobileSheet,
  onOpenImageGen,
  onOpenVideoGen,
  onOneClickCleanWatermark,
  onUndo,
  onRedo,
  onRevert,
  onZoomIn,
  onZoomOut,
  onZoomTo,
  onZoomReset,
  onCompareStart,
  onCompareEnd,
  onReplaceImage,
  onQuickExport,
  onExportFormat,
  onCopyToClipboard,
}) => {
  const [showExportMenu, setShowExportMenu] = useState(false)
  const exportMenuRef = useRef<HTMLDivElement>(null)
  const isMac = isMacPlatform()

  useEscapeHandler(showExportMenu, () => setShowExportMenu(false))

  useEffect(() => {
    if (!showExportMenu) return undefined
    const handleOutside = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setShowExportMenu(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
    }
  }, [showExportMenu])

  const accountMenuItems: AccountSwitcherMenuItem[] = user
    ? [
        { id: 'profile', label: '个人中心', icon: 'user', onClick: onOpenProfile },
        { id: 'history', label: '云端草稿与历史', icon: 'cloud', onClick: onOpenHistory },
        ...(onOpenSettings ? [{ id: 'settings', label: '外观与背景设置', icon: 'settings' as const, onClick: onOpenSettings }] : []),
      ]
    : []

  return (
    <header className="fixed top-3 inset-x-3 sm:inset-x-4 z-[45] pointer-events-none flex justify-center select-none">
      <LiquidGlass
        variant="capsule"
        intensity="regular"
        padding="none"
        interactive={false}
        overflowVisible
        className={`pointer-events-auto px-2 sm:px-3.5 py-1.5 text-xs ${
          hasImage ? 'w-full max-w-[1440px]' : 'w-full max-w-5xl'
        }`}
      >
        <div className="flex items-center justify-between gap-1 sm:gap-2 w-full">
          {/* Left: Brand & Active Image Metadata */}
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <img src="/logo.png" alt="OneImage" className="w-6 h-6 rounded-lg shadow-xs" />
              <span
                className={`font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 text-xs sm:text-sm ${
                  hasImage ? 'hidden sm:inline' : ''
                }`}
              >
                OneImage
              </span>
            </div>

            {serverMiganWarm && (
              <div className="hidden lg:block shrink-0">
                <StatusIndicator status="online" label="AI 修复就绪" />
              </div>
            )}

            {hasImage && (
              <div className="hidden xl:flex min-w-0 items-center gap-1.5 px-2.5 py-1 rounded-full bg-zinc-100/80 dark:bg-zinc-800/70 border border-zinc-200/70 dark:border-zinc-700/60 text-[11px] text-zinc-600 dark:text-zinc-300 font-mono">
                <span className="max-w-[150px] truncate font-sans font-medium text-zinc-800 dark:text-zinc-100" title={fileName}>
                  {fileName}
                </span>
                <span className="text-zinc-400">·</span>
                <span className="shrink-0">
                  {dimensions.width}×{dimensions.height}
                </span>
                <span className="text-zinc-400">·</span>
                <span className="shrink-0">{formatBytes(fileSize)}</span>
              </div>
            )}
          </div>

          {/* Center: Editor Action Cluster (only when image loaded) */}
          {hasImage && (
            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              {/* Quick AI & Watermark Cleanup (desktop/tablet) */}
              <div className="hidden md:flex items-center gap-0.5">
                {onOneClickCleanWatermark && (
                  <Tooltip content="智能一键清除隐形元数据并检测水印" side="bottom">
                    <button
                      type="button"
                      onClick={onOneClickCleanWatermark}
                      disabled={isOneClickCleaning}
                      aria-label="一键清隐形水印"
                      className="p-1.5 rounded-full hover:bg-zinc-200/70 dark:hover:bg-zinc-800 text-sky-600 dark:text-sky-400 disabled:opacity-40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                    >
                      <span className={isOneClickCleaning ? 'animate-spin inline-flex' : 'inline-flex'}>
                        <UiIcon name={isOneClickCleaning ? 'loader' : 'shield-check'} size={15} />
                      </span>
                    </button>
                  </Tooltip>
                )}
                {onOpenImageGen && (
                  <Tooltip content="AI 文生图 / 图生图" side="bottom">
                    <button
                      type="button"
                      onClick={onOpenImageGen}
                      aria-label="AI 生图"
                      className="p-1.5 rounded-full hover:bg-zinc-200/70 dark:hover:bg-zinc-800 text-emerald-600 dark:text-emerald-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                    >
                      <UiIcon name="sparkles" size={15} />
                    </button>
                  </Tooltip>
                )}
                {onOpenVideoGen && (
                  <Tooltip content="AI 视频生成" side="bottom">
                    <button
                      type="button"
                      onClick={onOpenVideoGen}
                      aria-label="AI 视频"
                      className="p-1.5 rounded-full hover:bg-zinc-200/70 dark:hover:bg-zinc-800 text-emerald-600 dark:text-emerald-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                    >
                      <UiIcon name="film" size={15} />
                    </button>
                  </Tooltip>
                )}
              </div>

              {(onOneClickCleanWatermark || onOpenImageGen || onOpenVideoGen) && (
                <div className="hidden md:block w-px h-4 bg-zinc-300/80 dark:bg-zinc-700/80 mx-0.5" />
              )}

              {/* History Step Controls */}
              <div className="flex items-center gap-0.5">
                <Tooltip content={`撤销 (${formatModKey('Z', isMac)})`} side="bottom">
                  <button
                    type="button"
                    onClick={onUndo}
                    disabled={!canUndo}
                    aria-label="撤销"
                    className="min-w-8 min-h-8 sm:min-w-0 sm:min-h-0 flex items-center justify-center p-1.5 rounded-full hover:bg-zinc-200/70 dark:hover:bg-zinc-800 disabled:opacity-30 text-zinc-700 dark:text-zinc-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                  >
                    <UiIcon name="undo" size={15} />
                  </button>
                </Tooltip>
                <Tooltip content={`重做 (${isMac ? '⌘⇧Z' : 'Ctrl+Shift+Z'})`} side="bottom">
                  <button
                    type="button"
                    onClick={onRedo}
                    disabled={!canRedo}
                    aria-label="重做"
                    className="min-w-8 min-h-8 sm:min-w-0 sm:min-h-0 flex items-center justify-center p-1.5 rounded-full hover:bg-zinc-200/70 dark:hover:bg-zinc-800 disabled:opacity-30 text-zinc-700 dark:text-zinc-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                  >
                    <UiIcon name="redo" size={15} />
                  </button>
                </Tooltip>
                <Tooltip content="还原全部更改与视口" side="bottom">
                  <button
                    type="button"
                    onClick={onRevert}
                    disabled={!canReset}
                    aria-label="重置全部"
                    className="hidden sm:inline-flex p-1.5 rounded-full hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-30 text-zinc-500 dark:text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                  >
                    <UiIcon name="refresh" size={15} />
                  </button>
                </Tooltip>
              </div>

              <div className="w-px h-4 bg-zinc-300/80 dark:bg-zinc-700/80 mx-0.5" />

              {/* Press & Hold Compare Original */}
              <Tooltip content="按住查看原图 (\ 键)" side="bottom">
                <button
                  type="button"
                  onMouseDown={onCompareStart}
                  onMouseUp={onCompareEnd}
                  onMouseLeave={onCompareEnd}
                  onTouchStart={onCompareStart}
                  onTouchEnd={onCompareEnd}
                  onTouchCancel={onCompareEnd}
                  onKeyDown={(e) => {
                    if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
                      e.preventDefault()
                      onCompareStart?.()
                    }
                  }}
                  onKeyUp={(e) => {
                    if (e.key === ' ' || e.key === 'Enter') {
                      e.preventDefault()
                      onCompareEnd?.()
                    }
                  }}
                  onBlur={onCompareEnd}
                  aria-label="按住对比原图"
                  aria-pressed={isComparingOriginal}
                  className={`flex items-center gap-1 px-2 sm:px-2.5 py-1.5 sm:py-1 rounded-full text-[11px] font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                    isComparingOriginal
                      ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40 shadow-inner'
                      : 'bg-zinc-200/60 dark:bg-zinc-800/70 hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-transparent'
                  }`}
                >
                  <UiIcon name="eye" size={13} />
                  <span className="hidden lg:inline">原图</span>
                </button>
              </Tooltip>

              {/* Zoom Control Bar (#125) */}
              <div className="hidden sm:flex items-center pl-0.5">
                <ZoomControlBar
                  variant="dropdown"
                  menuPlacement="bottom"
                  value={zoomPercent}
                  min={10}
                  max={400}
                  step={15}
                  presets={[25, 50, 100, 150, 200]}
                  showFit
                  fitLabel="适应 / 100%"
                  onZoomChange={(next) => {
                    if (onZoomTo) onZoomTo(next)
                    else if (next > zoomPercent) onZoomIn?.()
                    else if (next < zoomPercent) onZoomOut?.()
                  }}
                  onFit={onZoomReset}
                  className="!bg-zinc-100/80 dark:!bg-zinc-800/70 !border-zinc-200/70 dark:!border-zinc-700/70 !shadow-none"
                />
              </div>

              {onReplaceImage && (
                <button
                  type="button"
                  onClick={onReplaceImage}
                  title="更换或打开新图片"
                  className="hidden lg:inline-flex items-center gap-1 px-2.5 py-1 rounded-full hover:bg-zinc-200/70 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  <UiIcon name="image" size={13} />
                  <span>换图</span>
                </button>
              )}
            </div>
          )}

          {/* Right: Command Palette, ThemeToggle, History, Account & Export */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <Tooltip content={`命令面板 (${formatModKey('K', isMac)})`} side="bottom">
              <button
                type="button"
                onClick={onOpenCommandPalette}
                aria-label="打开命令面板"
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-zinc-200/70 dark:bg-zinc-800/80 hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300 text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              >
                <UiIcon name="search" size={13} />
                <kbd className="hidden md:inline font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                  {formatModKey('K', isMac)}
                </kbd>
              </button>
            </Tooltip>

            <Tooltip content="快捷键速查 (?)" side="bottom">
              <button
                type="button"
                onClick={onOpenShortcuts}
                aria-label="快捷键速查"
                className="hidden md:inline-flex p-1.5 rounded-full hover:bg-zinc-200/70 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              >
                <UiIcon name="keyboard" size={15} />
              </button>
            </Tooltip>

            {onOpenSettings && (
              <Tooltip content="外观与背景设置" side="bottom">
                <button
                  type="button"
                  onClick={onOpenSettings}
                  aria-label="外观与背景设置"
                  className="hidden sm:inline-flex p-1.5 rounded-full hover:bg-zinc-200/70 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 cursor-pointer"
                >
                  <UiIcon name="settings" size={15} />
                </button>
              </Tooltip>
            )}

            <div className="hidden sm:flex items-center">
              <ThemeToggle compact={hasImage} value={themeMode} onChange={onThemeChange} />
            </div>

            <button
              type="button"
              onClick={() => {
                const next = resolvedTheme === 'dark' ? 'light' : 'dark'
                onThemeChange(next, next)
              }}
              aria-label={resolvedTheme === 'dark' ? '切换到白天主题' : '切换到夜晚主题'}
              title={resolvedTheme === 'dark' ? '切换到白天主题' : '切换到夜晚主题'}
              className="sm:hidden min-w-8 min-h-8 inline-flex items-center justify-center p-1.5 rounded-full hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <UiIcon
                name={resolvedTheme === 'dark' ? 'sun' : 'moon'}
                size={15}
                className={resolvedTheme === 'dark' ? 'text-amber-400' : 'text-sky-600'}
              />
            </button>

            <button
              type="button"
              onClick={onOpenHistory}
              aria-label="查看历史编辑记录"
              title="历史草稿 (H)"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full hover:bg-zinc-200/70 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <UiIcon name="clock" size={14} className="text-zinc-500 dark:text-zinc-400" />
              <span className="hidden md:inline">历史</span>
              {historyCount > 0 && <Tag label={String(historyCount)} tone="emerald" size="sm" />}
            </button>

            <div className="hidden sm:block">
              {user ? (
                <AccountSwitcher
                  accounts={[
                    {
                      id: String(user.id),
                      name: user.nickname || user.username,
                      email: user.email,
                    },
                  ]}
                  currentId={String(user.id)}
                  align="right"
                  menuItems={accountMenuItems}
                  onSignOut={onLogout}
                />
              ) : (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-zinc-200/80 dark:border-zinc-700 bg-white/80 dark:bg-zinc-800/80 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  <UiIcon name="user" size={13} />
                  <span>登录</span>
                </button>
              )}
            </div>

            {onOpenMobileSheet && (
              <button
                type="button"
                onClick={onOpenMobileSheet}
                aria-label="更多功能"
                className="sm:hidden min-w-8 min-h-8 inline-flex items-center justify-center p-1.5 rounded-full hover:bg-zinc-200/70 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 transition-colors"
              >
                <UiIcon name="more-horizontal" size={16} />
              </button>
            )}

            {hasImage && (
              <div className="relative flex items-center shrink-0" ref={exportMenuRef}>
                <button
                  type="button"
                  onClick={onQuickExport}
                  disabled={isProcessing}
                  className="flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-l-full bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 font-semibold text-xs shadow-sm shadow-emerald-500/20 transition-all disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  {isProcessing ? (
                    <span className="animate-spin inline-flex">
                      <UiIcon name="loader" size={13} />
                    </span>
                  ) : (
                    <UiIcon name="download" size={13} strokeWidth={2.2} />
                  )}
                  <span>保存</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowExportMenu((v) => !v)}
                  aria-label="更多导出格式"
                  aria-expanded={showExportMenu}
                  className="px-1.5 py-1.5 rounded-r-full bg-emerald-700 hover:bg-emerald-600 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white dark:text-zinc-950 border-l border-emerald-500/40 dark:border-emerald-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  <UiIcon name="chevron-down" size={12} strokeWidth={2.2} />
                </button>

                {showExportMenu && (
                  <div className="oi-scale-pop absolute right-0 top-full mt-2 w-48 py-1.5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 shadow-2xl z-50 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setShowExportMenu(false)
                        onCopyToClipboard?.()
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-left text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
                    >
                      <UiIcon name="clipboard" size={14} />
                      <span>复制到剪贴板</span>
                      <kbd className="ml-auto text-[10px] text-zinc-400 font-mono">
                        {formatModKey('C', isMac)}
                      </kbd>
                    </button>
                    <div className="my-1 border-t border-zinc-100 dark:border-zinc-800" />
                    <div className="px-3 py-1 text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                      导出格式
                    </div>
                    {[
                      { label: 'WebP（推荐 · 最小）', mime: 'image/webp' },
                      { label: 'PNG（无损透底）', mime: 'image/png' },
                      { label: 'JPEG（通用兼容）', mime: 'image/jpeg' },
                      { label: 'AVIF（高压缩率）', mime: 'image/avif' },
                    ].map((fmt) => (
                      <button
                        key={fmt.mime}
                        type="button"
                        onClick={() => {
                          setShowExportMenu(false)
                          onExportFormat?.(fmt.mime)
                        }}
                        className="w-full flex items-center justify-between px-3 py-1.5 text-left text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors text-[11px]"
                      >
                        <span>{fmt.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </LiquidGlass>
    </header>
  )
}
