import React, { useMemo, useState } from 'react'
import { formatBytes } from '../../domain/format'
import { formatRelativeTime } from '../../application/format-time'
import type { LocalHistoryItem, LocalHistorySummary } from '../../infrastructure/history-storage'
import type { CloudProject, SafeUser } from '../../infrastructure/auth-client'
import { UiIcon } from '../ui/UiIcon'
import { ConfirmDialog, EmptyStateStarter, SearchInput, SideDrawer, Tabs, Tag } from '../kit'

export type LocalHistoryRecord = LocalHistorySummary & { originalBlob?: Blob }

export interface UnifiedHistoryItem {
  id: string
  source: 'local' | 'cloud'
  title: string
  fileName: string
  fileSize: number
  dimensions: { width: number; height: number }
  thumbnail: string
  updatedAt: number
  originalBlob?: Blob
  localItem?: LocalHistoryRecord
  cloudItem?: CloudProject
}

interface HistoryDrawerProps {
  isOpen: boolean
  user: SafeUser | null
  localItems: LocalHistoryRecord[]
  cloudItems: CloudProject[]
  storageBytes: number
  onClose: () => void
  onRestoreItem: (item: UnifiedHistoryItem) => void
  onExportItem: (item: UnifiedHistoryItem) => void
  onSyncToCloud: (item: LocalHistoryRecord) => void
  onDeleteItem: (item: UnifiedHistoryItem) => void
  onClearAllLocal: () => void
  onOpenAuth: () => void
}

type ConfirmState =
  | { kind: 'single'; item: UnifiedHistoryItem; scope: string }
  | { kind: 'clear-all' }
  | null

export const HistoryDrawer: React.FC<HistoryDrawerProps> = ({
  isOpen,
  user,
  localItems,
  cloudItems,
  storageBytes,
  onClose,
  onRestoreItem,
  onExportItem,
  onSyncToCloud,
  onDeleteItem,
  onClearAllLocal,
  onOpenAuth,
}) => {
  const [activeTab, setActiveTab] = useState<'all' | 'local' | 'cloud'>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [confirmState, setConfirmState] = useState<ConfirmState>(null)

  const unifiedList = useMemo<UnifiedHistoryItem[]>(() => {
    const list: UnifiedHistoryItem[] = []

    for (const item of localItems) {
      const cloudMatch = cloudItems.find(
        (project) => project.id === item.cloudId || project.id === item.id,
      )
      list.push({
        id: item.id,
        source: 'local',
        title: item.title || item.fileName,
        fileName: item.fileName,
        fileSize: item.fileSize,
        dimensions: { width: item.width, height: item.height },
        thumbnail: item.thumbnail,
        updatedAt: Math.max(item.updatedAt, cloudMatch?.updated_at || 0),
        originalBlob: item.originalBlob,
        localItem: item,
        cloudItem: cloudMatch,
      })
    }

    for (const project of cloudItems) {
      const alreadyMerged = list.some(
        (entry) => entry.cloudItem?.id === project.id || entry.localItem?.id === project.id,
      )
      if (alreadyMerged) continue
      list.push({
        id: project.id,
        source: 'cloud',
        title: project.title,
        fileName: project.original_filename,
        fileSize: 0,
        dimensions: { width: project.dimensions_width, height: project.dimensions_height },
        thumbnail: project.thumbnail_data,
        updatedAt: project.updated_at || Date.now(),
        cloudItem: project,
      })
    }

    list.sort((a, b) => b.updatedAt - a.updatedAt)
    return list
  }, [localItems, cloudItems])

  const filteredList = useMemo(() => {
    return unifiedList.filter((item) => {
      if (activeTab === 'local' && !item.localItem) return false
      if (activeTab === 'cloud' && !item.cloudItem) return false
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        return (
          item.title.toLowerCase().includes(q) ||
          item.fileName.toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [unifiedList, activeTab, searchQuery])

  return (
    <>
      <SideDrawer
        isOpen={isOpen}
        title="历史编辑与草稿"
        description="免登录自动存储于本地 · 支持随时恢复继续编辑"
        side="right"
        size="lg"
        onClose={onClose}
        footer={
          <div className="flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-400">
            <div>
              <span>本地已存 {localItems.length} 项</span>
              {storageBytes > 0 && (
                <span className="text-zinc-400 dark:text-zinc-500 ml-1.5 font-mono">
                  ({formatBytes(storageBytes)})
                </span>
              )}
            </div>
            {localItems.length > 0 && (
              <button
                type="button"
                onClick={() => setConfirmState({ kind: 'clear-all' })}
                className="text-xs font-medium text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
              >
                清空本地记录
              </button>
            )}
          </div>
        }
      >
        {/* Filter Controls */}
        <div className="space-y-3 mb-4">
          <Tabs
            variant="pills"
            ariaLabel="草稿来源过滤"
            activeId={activeTab}
            onChange={(id) => setActiveTab(id as 'all' | 'local' | 'cloud')}
            tabs={[
              { id: 'all', label: '全部', badge: unifiedList.length },
              { id: 'local', label: '本地草稿', badge: localItems.length },
              { id: 'cloud', label: '云端同步', badge: cloudItems.length },
            ]}
          />

          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            onClear={() => setSearchQuery('')}
            placeholder="搜索项目名称或文件名…"
          />
        </div>

        {/* List */}
        {filteredList.length === 0 ? (
          <div className="py-10">
            <EmptyStateStarter
              illustration={<UiIcon name="image" size={24} className="text-emerald-500" />}
              title="暂无相关历史记录"
              description="在画板中编辑、添加水印或导出图片后，将自动在此处生成历史草稿。"
              actionLabel={!user ? '登录开启云端多端同步' : undefined}
              onAction={!user ? onOpenAuth : undefined}
              actionVariant="outline"
              variant="dashed"
              size="sm"
            />
          </div>
        ) : (
          <div className="space-y-3">
            {filteredList.map((item, idx) => (
              <div
                key={`${item.source}_${item.id}`}
                style={idx < 8 ? { animationDelay: `${Math.min(idx, 5) * 35}ms` } : undefined}
                className="oi-slide-up group relative flex gap-3.5 p-3 rounded-2xl bg-zinc-50/90 hover:bg-zinc-100/90 dark:bg-zinc-800/50 dark:hover:bg-zinc-800/80 border border-zinc-200/80 dark:border-zinc-700/60 hover:border-emerald-400/50 dark:hover:border-emerald-500/40 transition-colors shadow-xs"
              >
                {/* Thumbnail */}
                <button
                  type="button"
                  onClick={() => {
                    onRestoreItem(item)
                    onClose()
                  }}
                  aria-label={`恢复编辑 ${item.title}`}
                  className="relative w-20 h-20 rounded-xl overflow-hidden bg-zinc-200/60 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 shrink-0 cursor-pointer transition-transform group-hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  {item.thumbnail ? (
                    <img src={item.thumbnail} alt={item.title} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-zinc-400 dark:text-zinc-600">
                      <UiIcon name="image" size={24} />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white text-xs font-medium">
                    继续编辑
                  </div>
                </button>

                {/* Metadata & Actions */}
                <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-xs text-zinc-900 dark:text-zinc-100 truncate">
                        {item.title}
                      </span>
                      {item.localItem && item.cloudItem ? (
                        <Tag label="已同步" tone="emerald" size="sm" />
                      ) : item.cloudItem ? (
                        <Tag label="云端" tone="sky" size="sm" />
                      ) : (
                        <Tag label="本地" tone="neutral" size="sm" />
                      )}
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                      {item.fileName}
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-zinc-500 dark:text-zinc-400 mt-1 font-mono">
                      {item.dimensions.width > 0 && (
                        <span>
                          {item.dimensions.width}×{item.dimensions.height}
                        </span>
                      )}
                      <span>·</span>
                      <span className="font-sans">{formatRelativeTime(item.updatedAt)}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        onRestoreItem(item)
                        onClose()
                      }}
                      className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-medium transition-colors"
                    >
                      继续编辑
                    </button>
                    {item.localItem && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!item.localItem) return
                          if (!user) {
                            onOpenAuth()
                          } else {
                            onSyncToCloud(item.localItem)
                          }
                        }}
                        className="p-1.5 rounded-lg text-zinc-500 hover:text-sky-600 dark:text-zinc-400 dark:hover:text-sky-400 hover:bg-zinc-200/70 dark:hover:bg-zinc-700/50 transition-colors"
                        title={user ? (item.cloudItem ? '更新云端草稿' : '同步至云端') : '登录后同步至云端'}
                        aria-label="同步至云端"
                      >
                        <UiIcon name="cloud" size={14} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onExportItem(item)}
                      className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-zinc-700/50 transition-colors"
                      title="直接导出原图"
                      aria-label="直接导出原图"
                    >
                      <UiIcon name="download" size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const scope = item.cloudItem
                          ? item.localItem
                            ? '本地与云端副本'
                            : '云端副本（当前浏览器无本地原图，删除后无法恢复）'
                          : '本地草稿（删除后无法恢复）'
                        setConfirmState({ kind: 'single', item, scope })
                      }}
                      className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-600 dark:text-zinc-400 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors ml-auto"
                      title="删除记录"
                      aria-label="删除草稿"
                    >
                      <UiIcon name="trash" size={14} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </SideDrawer>

      {/* Non-blocking ConfirmDialog (#39) */}
      <ConfirmDialog
        isOpen={Boolean(confirmState)}
        tone="danger"
        title={
          confirmState?.kind === 'clear-all'
            ? '确认清空所有本地记录？'
            : confirmState?.kind === 'single'
              ? `删除草稿「${confirmState.item.title}」`
              : ''
        }
        description={
          confirmState?.kind === 'clear-all'
            ? '此操作会清除当前浏览器缓存的全部本地历史草稿，不会影响已导出的图片与云端副本。'
            : confirmState?.kind === 'single'
              ? `将同时移除${confirmState.scope}，此操作不可撤销。`
              : undefined
        }
        confirmText={confirmState?.kind === 'clear-all' ? '全部清空' : '确认删除'}
        cancelText="取消"
        onCancel={() => setConfirmState(null)}
        onConfirm={() => {
          if (confirmState?.kind === 'single') {
            onDeleteItem(confirmState.item)
          } else if (confirmState?.kind === 'clear-all') {
            onClearAllLocal()
          }
          setConfirmState(null)
        }}
      />
    </>
  )
}
