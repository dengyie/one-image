import React, { useEffect, useState } from 'react'
import { AlertBanner, FormField, Modal, UsageMeter } from '../kit'
import { updateUserProfile, type SafeUser } from '../../infrastructure/auth-client'
import { AVATAR_COLORS, DEFAULT_AVATAR_COLOR } from '../../domain/avatar'

interface ProfileModalProps {
  isOpen: boolean
  user: SafeUser | null
  localHistoryCount: number
  cloudProjectsCount: number
  onClose: () => void
  onUserUpdated: (user: SafeUser) => void
  onLogout: () => void
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  isOpen,
  user,
  localHistoryCount,
  cloudProjectsCount,
  onClose,
  onUserUpdated,
  onLogout,
}) => {
  const [nickname, setNickname] = useState('')
  const [avatarColor, setAvatarColor] = useState<string>(DEFAULT_AVATAR_COLOR)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null)

  // Re-sync form fields when modal opens or user updates; do NOT clear save notice here.
  useEffect(() => {
    if (isOpen && user) {
      setNickname(user.nickname || '')
      setAvatarColor(user.avatar_color || DEFAULT_AVATAR_COLOR)
    }
  }, [isOpen, user])

  if (!user) return null

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setNotice(null)
    const updated = await updateUserProfile({
      nickname: nickname.trim() || undefined,
      avatar_color: avatarColor,
    })
    setSaving(false)
    if (updated) {
      onUserUpdated(updated)
      setNotice({ tone: 'success', text: '个人资料已保存' })
      window.setTimeout(() => setNotice(null), 2200)
    } else {
      setNotice({ tone: 'danger', text: '保存失败，请稍后重试' })
    }
  }

  const joinDate = new Date(user.created_at).toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })

  return (
    <Modal open={isOpen} onClose={onClose} size="sm" title="个人中心" description={`注册于 ${joinDate}`}>
      <div className="space-y-4">
        {/* Profile Header */}
        <div className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200/80 dark:border-zinc-700/60">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center text-lg font-bold text-white shadow-sm shrink-0 transition-colors"
            style={{ backgroundColor: avatarColor }}
          >
            {(nickname || user.username).slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
              {user.nickname || user.username}
            </div>
            <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate">@{user.username}</div>
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">{user.email}</div>
          </div>
        </div>

        {/* Storage & Draft Meters (#66) */}
        <div className="grid grid-cols-2 gap-2.5">
          <UsageMeter label="云端项目草稿" used={cloudProjectsCount} limit={50} unit="个" showLegend={false} className="!p-3" />
          <UsageMeter label="本地历史草稿" used={localHistoryCount} limit={30} unit="个" showLegend={false} className="!p-3" />
        </div>

        {/* Edit Form */}
        <form onSubmit={handleSave} className="space-y-4">
          <FormField label="修改展示昵称" htmlFor="profile-nickname" optional>
            <input
              id="profile-nickname"
              type="text"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="请输入新的展示昵称"
              className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition-colors"
            />
          </FormField>

          <div>
            <span className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-2">个性头像色彩</span>
            <div className="flex items-center gap-2 flex-wrap">
              {AVATAR_COLORS.map((color) => (
                <button
                  type="button"
                  key={color}
                  aria-label={`选择头像颜色 ${color}`}
                  onClick={() => setAvatarColor(color)}
                  className={`w-6 h-6 rounded-full transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                    avatarColor === color
                      ? 'scale-125 ring-2 ring-emerald-500 ring-offset-2 ring-offset-white dark:ring-offset-zinc-900'
                      : 'hover:scale-110'
                  }`}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
          </div>

          {notice && <AlertBanner tone={notice.tone} title={notice.text} />}

          <div className="pt-1 flex items-center gap-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 font-semibold text-xs transition-all disabled:opacity-50"
            >
              {saving ? '保存中...' : '保存更改'}
            </button>
            <button
              type="button"
              onClick={() => {
                onLogout()
                onClose()
              }}
              className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 dark:hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 font-medium text-xs transition-colors"
            >
              退出登录
            </button>
          </div>
        </form>
      </div>
    </Modal>
  )
}
