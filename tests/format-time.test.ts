import { describe, expect, it } from 'vitest'
import { formatRelativeTime } from '../src/application/format-time'

describe('formatRelativeTime', () => {
  const now = new Date('2026-12-04T12:00:00Z').getTime()

  it('renders sub-minute and future timestamps as 刚刚', () => {
    expect(formatRelativeTime(now - 20_000, now)).toBe('刚刚')
    expect(formatRelativeTime(now + 10_000, now)).toBe('刚刚')
  })

  it('renders minutes, hours, and days cleanly', () => {
    expect(formatRelativeTime(now - 5 * 60_000, now)).toBe('5 分钟前')
    expect(formatRelativeTime(now - 3 * 3600_000, now)).toBe('3 小时前')
    expect(formatRelativeTime(now - 4 * 86400_000, now)).toBe('4 天前')
  })

  it('falls back to formatted date after 7+ days', () => {
    const tenDaysAgo = now - 10 * 86400_000
    const formatted = formatRelativeTime(tenDaysAgo, now)
    expect(formatted).not.toContain('天前')
    expect(formatted.length).toBeGreaterThan(0)
  })
})
