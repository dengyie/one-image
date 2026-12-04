import React from 'react'
import { SegmentedControl, StepSlider } from '../../kit'
import { SUBTOOLBAR_PANEL_CLASS } from './shared'

export type MosaicType = 'pixel' | 'blur'
export type MosaicShape = 'brush' | 'rect'

interface MosaicSubToolbarProps {
  currentType: MosaicType
  currentBlockSize: number
  currentShape: MosaicShape
  currentBrushSize: number
  onTypeSelect: (type: MosaicType) => void
  onBlockSizeSelect: (size: number) => void
  onShapeSelect: (shape: MosaicShape) => void
  onBrushSizeSelect: (size: number) => void
}

const BLOCK_STEPS = [
  { label: '细密', value: 8 },
  { label: '标准', value: 16 },
  { label: '强力', value: 28 },
]

// Diameters in source-image pixels so the brush covers the same physical area
const BRUSH_STEPS = [
  { label: '细', value: 24 },
  { label: '中', value: 48 },
  { label: '粗', value: 96 },
]

export const MosaicSubToolbar: React.FC<MosaicSubToolbarProps> = ({
  currentType,
  currentBlockSize,
  currentShape,
  currentBrushSize,
  onTypeSelect,
  onBlockSizeSelect,
  onShapeSelect,
  onBrushSizeSelect,
}) => {
  const brushIdx = Math.max(0, BRUSH_STEPS.findIndex((s) => s.value === currentBrushSize))
  const blockIdx = Math.max(0, BLOCK_STEPS.findIndex((s) => s.value === currentBlockSize))

  return (
    <div className={`oi-slide-up flex max-w-full items-center overflow-x-auto whitespace-nowrap [&>*]:shrink-0 gap-2.5 px-3 py-1.5 rounded-2xl ${SUBTOOLBAR_PANEL_CLASS}`}>
      {/* Shape (#265) */}
      <SegmentedControl
        size="sm"
        ariaLabel="遮挡绘制方式"
        value={currentShape}
        onChange={(v) => onShapeSelect(v as MosaicShape)}
        options={[
          { value: 'brush', label: '涂抹', icon: 'brush' },
          { value: 'rect', label: '框选', icon: 'square' },
        ]}
      />

      <div className="w-px h-4 bg-zinc-200 dark:bg-zinc-700/80" />

      {/* Type (#265) */}
      <SegmentedControl
        size="sm"
        ariaLabel="遮挡效果类型"
        value={currentType}
        onChange={(v) => onTypeSelect(v as MosaicType)}
        options={[
          { value: 'pixel', label: '像素马赛克', icon: 'mosaic' },
          { value: 'blur', label: '毛玻璃模糊', icon: 'eye' },
        ]}
      />

      <div className="w-px h-4 bg-zinc-200 dark:bg-zinc-700/80" />

      {/* Brush diameter or Mosaic granularity (#74 StepSlider) */}
      <div className="w-32 px-1">
        {currentShape === 'brush' ? (
          <StepSlider
            steps={BRUSH_STEPS.map((s) => s.label)}
            value={brushIdx}
            onChange={(idx) => {
              const target = BRUSH_STEPS[idx]
              if (target) onBrushSizeSelect(target.value)
            }}
          />
        ) : (
          <StepSlider
            steps={BLOCK_STEPS.map((s) => s.label)}
            value={blockIdx}
            onChange={(idx) => {
              const target = BLOCK_STEPS[idx]
              if (target) onBlockSizeSelect(target.value)
            }}
          />
        )}
      </div>

      <span className="text-[11px] text-zinc-500 dark:text-zinc-400 hidden md:inline pl-0.5">
        {currentShape === 'brush' ? '在画面上涂抹需要遮挡的区域' : '在画面上拖拽生成遮挡框'}
      </span>
    </div>
  )
}
