import React, { useEffect, useRef, useState } from 'react'
import { useEscapeHandler } from '../../../application/escape-stack'
import { UiIcon, type UiIconName } from '../../ui/UiIcon'
import { ColorPickerPopover, SegmentedControl, StepSlider } from '../../kit'
import { ANNOTATION_COLORS, SUBTOOLBAR_PANEL_CLASS } from './shared'

export type MarkupMode = 'brush' | 'highlighter' | 'arrow' | 'rect' | 'ellipse'

interface MarkupSubToolbarProps {
  currentMode: MarkupMode
  currentColor: string
  currentWidth: number
  onModeSelect: (mode: MarkupMode) => void
  onColorSelect: (color: string) => void
  onWidthSelect: (width: number) => void
}

const WIDTH_STEPS = [
  { label: '细', value: 3 },
  { label: '中', value: 6 },
  { label: '粗', value: 12 },
]

const MODES: Array<{ value: MarkupMode; label: string; icon: UiIconName }> = [
  { value: 'brush', label: '画笔', icon: 'brush' },
  { value: 'highlighter', label: '荧光', icon: 'highlighter' },
  { value: 'arrow', label: '箭头', icon: 'arrow' },
  { value: 'rect', label: '矩形', icon: 'square' },
  { value: 'ellipse', label: '圆形', icon: 'circle' },
]

export const MarkupSubToolbar: React.FC<MarkupSubToolbarProps> = ({
  currentMode,
  currentColor,
  currentWidth,
  onModeSelect,
  onColorSelect,
  onWidthSelect,
}) => {
  const [showPicker, setShowPicker] = useState(false)
  const popoverRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  useEscapeHandler(showPicker, () => setShowPicker(false))

  useEffect(() => {
    if (!showPicker) return undefined
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (
        popoverRef.current &&
        !popoverRef.current.contains(target) &&
        !(triggerRef.current && triggerRef.current.contains(target))
      ) {
        setShowPicker(false)
      }
    }
    document.addEventListener('mousedown', onDown)
    return () => {
      document.removeEventListener('mousedown', onDown)
    }
  }, [showPicker])

  const widthIndex = Math.max(
    0,
    WIDTH_STEPS.findIndex((s) => s.value === currentWidth),
  )

  return (
    <div className="relative flex flex-col items-center">
      {showPicker && (
        <div ref={popoverRef} className="oi-zoom-in mb-2 z-50">
          <ColorPickerPopover
            value={currentColor}
            documentColors={ANNOTATION_COLORS}
            showHexInput
            showRgbInputs={false}
            onChange={(hex) => onColorSelect(hex)}
          />
        </div>
      )}

      <div className={`oi-slide-up flex max-w-full items-center overflow-x-auto whitespace-nowrap [&>*]:shrink-0 gap-2.5 px-3 py-1.5 rounded-2xl ${SUBTOOLBAR_PANEL_CLASS}`}>
        <SegmentedControl
          size="sm"
          ariaLabel="标注形状"
          value={currentMode}
          onChange={(v) => onModeSelect(v as MarkupMode)}
          options={MODES}
        />

        <div className="w-px h-4 bg-zinc-200 dark:bg-zinc-700/80" />

        {/* Quick swatches + ColorPickerPopover trigger (#122) */}
        <div className="flex items-center gap-1.5 px-0.5">
          {ANNOTATION_COLORS.map((c) => {
            const isSelected = currentColor.toLowerCase() === c.toLowerCase()
            return (
              <button
                key={c}
                type="button"
                aria-label={`选择颜色 ${c}`}
                onClick={() => onColorSelect(c)}
                className={`w-5 h-5 sm:w-4 sm:h-4 rounded-full border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                  isSelected
                    ? 'scale-125 ring-2 ring-emerald-500 ring-offset-1 ring-offset-white dark:ring-offset-zinc-900 border-emerald-400'
                    : 'border-zinc-300 dark:border-zinc-700 hover:scale-110'
                }`}
                style={{ backgroundColor: c }}
              />
            )
          })}
          <button
            ref={triggerRef}
            type="button"
            aria-expanded={showPicker}
            onClick={() => setShowPicker((v) => !v)}
            title="更多自定义颜色"
            aria-label="打开取色面板"
            className={`ml-0.5 inline-flex items-center justify-center w-6 h-6 rounded-lg border transition-colors ${
              showPicker
                ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400'
                : 'border-zinc-200 dark:border-zinc-700 bg-zinc-100/80 dark:bg-zinc-800/70 text-zinc-600 dark:text-zinc-300 hover:border-emerald-500/60'
            }`}
          >
            <UiIcon name="sliders" size={12} />
          </button>
        </div>

        <div className="w-px h-4 bg-zinc-200 dark:bg-zinc-700/80" />

        {/* Stroke thickness via #74 StepSlider */}
        <div className="w-28 px-1">
          <StepSlider
            steps={WIDTH_STEPS.map((w) => w.label)}
            value={widthIndex}
            onChange={(idx) => {
              const chosen = WIDTH_STEPS[idx]
              if (chosen) onWidthSelect(chosen.value)
            }}
          />
        </div>
      </div>
    </div>
  )
}
