import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import {
  AgentStepTimeline,
  AnimatedCounter,
  SpotlightGlareCard,
  StepSlider,
  ThemeToggle,
  UsageMeter,
  ZoomControlBar,
} from '../src/components/kit'
import { WatermarkSubToolbar } from '../src/components/editor/SubToolbars/WatermarkSubToolbar'
import { AuthModal } from '../src/components/auth/AuthModal'

describe('studio UI & awesome-ui-kit contracts (SSR-safe)', () => {
  it('renders AnimatedCounter, SpotlightGlareCard, ZoomControlBar, and AgentStepTimeline without DOM globals', () => {
    const counterHtml = renderToStaticMarkup(
      React.createElement(AnimatedCounter, { target: 42, start: 42, prefix: '+', suffix: '%' }),
    )
    expect(counterHtml).toContain('+42%')

    const glareHtml = renderToStaticMarkup(
      React.createElement(SpotlightGlareCard, { glareOpacity: 0.25 }, React.createElement('span', null, 'Preview')),
    )
    expect(glareHtml).toContain('Preview')
    expect(glareHtml).toContain('group/spotlight')

    const zoomHtml = renderToStaticMarkup(
      React.createElement(ZoomControlBar, {
        value: 125,
        variant: 'dropdown',
        showFit: true,
        showUndoRedo: true,
      }),
    )
    expect(zoomHtml).toContain('125%')
    expect(zoomHtml).not.toContain('▾')

    const timelineHtml = renderToStaticMarkup(
      React.createElement(AgentStepTimeline, {
        compact: true,
        steps: [
          { id: 1, title: '提交请求', status: 'done' },
          { id: 2, title: '生成细节', status: 'running' },
          { id: 3, title: '输出完成', status: 'pending' },
        ],
      }),
    )
    expect(timelineHtml).toContain('提交请求')
    expect(timelineHtml).toContain('生成细节')
  })

  it('guards StepSlider ARIA bounds when steps is empty and renders UsageMeter with AnimatedCounter', () => {
    const emptySlider = renderToStaticMarkup(React.createElement(StepSlider, { steps: [], value: 2 }))
    expect(emptySlider).toContain('aria-valuemax="0"')
    expect(emptySlider).toContain('aria-valuenow="0"')

    const meterHtml = renderToStaticMarkup(
      React.createElement(UsageMeter, { label: '今日额度', used: 12, limit: 50, unit: '张' }),
    )
    expect(meterHtml).toContain('24%')
    expect(meterHtml).toContain('12')
    expect(meterHtml).toContain('50')
  })

  it('renders WatermarkSubToolbar in controlled erase mode when activeTab is pinned', () => {
    const html = renderToStaticMarkup(
      React.createElement(WatermarkSubToolbar, {
        onAddWatermark: vi.fn(),
        onAddEraseRegion: vi.fn(),
        onCheckProvenance: vi.fn(),
        isCheckingProvenance: false,
        provenanceResult: null,
        eraseMaskShape: 'brush',
        eraseBrushSize: 32,
        eraseMode: 'auto',
        onEraseMaskShapeSelect: vi.fn(),
        onEraseBrushSizeSelect: vi.fn(),
        onEraseModeSelect: vi.fn(),
        activeTab: 'erase',
      }),
    )
    expect(html).toContain('涂抹水印')
    expect(html).toContain('磨砂模糊')
  })

  it('keeps AuthModal importable cleanly and aligned on 8-char password contract', async () => {
    expect(typeof AuthModal).toBe('function')
    const { readFileSync } = await import('node:fs')
    const { resolve } = await import('node:path')
    const src = readFileSync(resolve('src/components/auth/AuthModal.tsx'), 'utf8')
    expect(src).toContain('8-128 位')
    expect(src).toContain('password.length < 8')
  })

  it('renders Day/Night/Auto Chinese labels cleanly in ThemeToggle', () => {
    const toggleHtml = renderToStaticMarkup(
      React.createElement(ThemeToggle, { value: 'light', compact: false }),
    )
    expect(toggleHtml).toContain('白天')
    expect(toggleHtml).toContain('夜晚')
    expect(toggleHtml).toContain('自动')
    expect(toggleHtml).toContain('data-theme-option="light"')
    expect(toggleHtml).toContain('data-theme-option="dark"')
  })
})
