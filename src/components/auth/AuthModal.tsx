import React, { useEffect, useRef, useState } from 'react'
import { UiIcon } from '../ui/UiIcon'
import { AlertBanner, FormField, Modal, SegmentedControl } from '../kit'
import { loginUser, registerUser, requestEmailCode, type SafeUser } from '../../infrastructure/auth-client'

interface AuthModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: (user: SafeUser) => void
}

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose, onSuccess }) => {
  const [tab, setTab] = useState<'login' | 'register'>('login')
  const [account, setAccount] = useState('')
  const [password, setPassword] = useState('')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [nickname, setNickname] = useState('')
  const [emailCode, setEmailCode] = useState('')
  const [codeCooldown, setCodeCooldown] = useState(0)
  const [codeSending, setCodeSending] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const cooldownTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (cooldownTimerRef.current !== null) window.clearInterval(cooldownTimerRef.current)
    }
  }, [])

  useEffect(() => {
    if (isOpen) {
      setError(null)
      setNotice(null)
    }
  }, [isOpen])

  const startCooldown = (seconds: number) => {
    setCodeCooldown(seconds)
    if (cooldownTimerRef.current !== null) window.clearInterval(cooldownTimerRef.current)
    cooldownTimerRef.current = window.setInterval(() => {
      setCodeCooldown((prev) => {
        if (prev <= 1) {
          if (cooldownTimerRef.current !== null) window.clearInterval(cooldownTimerRef.current)
          cooldownTimerRef.current = null
          return 0
        }
        return prev - 1
      })
    }, 1000)
  }

  const handleSendCode = async () => {
    const cleanEmail = email.trim()
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('请先输入有效的邮箱地址')
      return
    }
    setCodeSending(true)
    setError(null)
    const res = await requestEmailCode(cleanEmail)
    setCodeSending(false)
    if (res.ok) {
      setEmailCode('')
      startCooldown(res.resendAfterSeconds ?? 60)
      setError(null)
      setNotice(`验证码已发送至 ${cleanEmail}，请查收邮件（通常 1 分钟内送达）`)
    } else {
      setError(res.message || '验证码发送失败')
      if (res.message?.includes('秒后重试')) startCooldown(60)
    }
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!account || !password) {
      setError('请输入账号和密码')
      return
    }
    setLoading(true)
    setError(null)
    const res = await loginUser(account, password)
    setLoading(false)
    if (res.ok && res.user) {
      onSuccess(res.user)
      onClose()
    } else {
      setError(res.message || '登录失败，请核对信息')
    }
  }

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!username || !email || !password) {
      setError('请完整填写用户名、邮箱与密码')
      return
    }
    if (!emailCode.trim()) {
      setError('请输入邮箱验证码')
      return
    }
    if (password.length < 8 || password.length > 128) {
      setError('密码长度需在 8-128 位之间')
      return
    }
    setLoading(true)
    setError(null)
    const res = await registerUser(username, email, password, emailCode.trim(), nickname || undefined)
    setLoading(false)
    if (res.ok && res.user) {
      onSuccess(res.user)
      onClose()
    } else {
      setError(res.message || '注册失败，请核对信息')
    }
  }

  const inputClass =
    'w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition-colors'

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      size="sm"
      title="OneImage 个人账号"
      description="未登录也可使用全部本地功能 · 登录后支持多端云同步"
    >
      <div className="space-y-4">
        <SegmentedControl
          fullWidth
          ariaLabel="登录或注册模式"
          value={tab}
          onChange={(v) => {
            setTab(v as 'login' | 'register')
            setError(null)
            setNotice(null)
          }}
          options={[
            { value: 'login', label: '账号登录' },
            { value: 'register', label: '新用户注册' },
          ]}
        />

        {notice && <AlertBanner tone="success" title="验证码已发送" description={notice} />}
        {error && <AlertBanner tone="danger" title="操作提示" description={error} />}

        {tab === 'login' ? (
          <form onSubmit={handleLogin} className="space-y-3.5">
            <FormField label="用户名或邮箱" htmlFor="auth-login-account" required>
              <input
                id="auth-login-account"
                type="text"
                value={account}
                onChange={(e) => setAccount(e.target.value)}
                placeholder="例如 alice 或 alice@example.com"
                className={inputClass}
                autoFocus
              />
            </FormField>

            <FormField label="登录密码" htmlFor="auth-login-password" required>
              <input
                id="auth-login-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="请输入密码"
                className={inputClass}
              />
            </FormField>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 font-semibold text-xs transition-all disabled:opacity-50 flex items-center justify-center gap-1.5 shadow-sm shadow-emerald-500/20"
            >
              {loading && <UiIcon name="loader" size={14} className="animate-spin" />}
              <span>{loading ? '正在登录...' : '立即登录'}</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegister} className="space-y-3">
            <FormField label="用户名" htmlFor="auth-reg-username" required>
              <input
                id="auth-reg-username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="3-24位字母、数字或下划线"
                className={inputClass}
                autoFocus
              />
            </FormField>

            <FormField label="电子邮箱" htmlFor="auth-reg-email" required>
              <input
                id="auth-reg-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="yourname@domain.com"
                className={inputClass}
              />
            </FormField>

            <FormField label="邮箱验证码" htmlFor="auth-reg-code" required>
              <div className="flex gap-2">
                <input
                  id="auth-reg-code"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={emailCode}
                  onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="6 位数字验证码"
                  className={`${inputClass} flex-1 min-w-0 font-mono tracking-widest`}
                />
                <button
                  type="button"
                  onClick={() => void handleSendCode()}
                  disabled={codeSending || codeCooldown > 0 || !email.trim().includes('@')}
                  className="shrink-0 px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-medium transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {codeSending ? '发送中...' : codeCooldown > 0 ? `${codeCooldown}s 后重发` : '发送验证码'}
                </button>
              </div>
            </FormField>

            <FormField label="展示昵称" htmlFor="auth-reg-nickname" optional>
              <input
                id="auth-reg-nickname"
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="如「设计小林」"
                className={inputClass}
              />
            </FormField>

            <FormField label="设置密码" htmlFor="auth-reg-password" required hint="8-128 位安全密码">
              <input
                id="auth-reg-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="至少 8 位"
                className={inputClass}
              />
            </FormField>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 font-semibold text-xs transition-all disabled:opacity-50 flex items-center justify-center gap-1.5 shadow-sm shadow-emerald-500/20"
            >
              {loading && <UiIcon name="loader" size={14} className="animate-spin" />}
              <span>{loading ? '正在注册...' : '完成注册并登录'}</span>
            </button>
          </form>
        )}

        <div className="pt-3 border-t border-zinc-200/80 dark:border-zinc-800 text-center text-[10px] text-zinc-500 dark:text-zinc-400">
          数据安全保护 · 密码经高强度 scrypt 加盐加密存储
        </div>
      </div>
    </Modal>
  )
}
