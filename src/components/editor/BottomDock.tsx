import React, { useMemo } from 'react'
import { UiIcon } from '../ui/UiIcon'
import { EditorToolPalette, LiquidGlass, type PaletteTool } from '../kit'
import { CropSubToolbar } from './SubToolbars/CropSubToolbar'
import { MarkupSubToolbar, type MarkupMode } from './SubToolbars/MarkupSubToolbar'
import { MosaicSubToolbar, type MosaicType, type MosaicShape } from './SubToolbars/MosaicSubToolbar'
import { TextSubToolbar } from './SubToolbars/TextSubToolbar'
import { AdjustSubToolbar } from './SubToolbars/AdjustSubToolbar'
import { CompressSubToolbar } from './SubToolbars/CompressSubToolbar'
import { WatermarkSubToolbar, type WatermarkLayout, type WatermarkEraseType, type WatermarkTab } from './SubToolbars/WatermarkSubToolbar'
import type { SmartEraseStage } from '../../infrastructure/inpaint/smart-erase'
import type { SmartEraseMode } from '../../infrastructure/inpaint/auto-route'
import type { Adjustments, AnnotationLayer, TextBgStyle } from '../../domain/editor-state'
import type { ProvenanceRouteResponse } from '../../infrastructure/provenance-client'

export type ActiveTool = 'none' | 'crop' | 'markup' | 'mosaic' | 'text' | 'adjust' | 'watermark' | 'compress'

export interface CropToolContext {
  ratio: string
  onRatioSelect: (ratio: string) => void
  onRotate90: () => void
  onFlipH: () => void
  onFlipV: () => void
  onResetCrop: () => void
}

export interface MarkupToolContext {
  mode: MarkupMode
  color: string
  width: number
  onModeSelect: (mode: MarkupMode) => void
  onColorSelect: (color: string) => void
  onWidthSelect: (width: number) => void
}

export interface MosaicToolContext {
  type: MosaicType
  blockSize: number
  shape: MosaicShape
  brushSize: number
  onTypeSelect: (type: MosaicType) => void
  onBlockSizeSelect: (size: number) => void
  onShapeSelect: (shape: MosaicShape) => void
  onBrushSizeSelect: (size: number) => void
}

export interface TextToolContext {
  style: TextBgStyle
  color: string
  size: number
  onStyleSelect: (style: TextBgStyle) => void
  onColorSelect: (color: string) => void
  onSizeSelect: (size: number) => void
}

export interface AdjustToolContext {
  adjustments: Adjustments
  onChange: (adjustments: Adjustments) => void
  onCommit: () => void
  onReset: () => void
}

export interface WatermarkToolContext {
  onAddWatermark: (options: {
    text: string
    layout: WatermarkLayout
    opacity: number
    color: string
    fontSize?: number
    angle?: number
  }) => void
  watermarks?: AnnotationLayer[]
  selectedWatermarkId?: string | null
  onSelectWatermark?: (id: string) => void
  onUpdateWatermark?: (
    id: string,
    patch: Partial<AnnotationLayer>,
    options?: { live?: boolean }
  ) => void
  onCommitWatermark?: () => void
  onDeleteWatermark?: (id: string) => void
  onAddEraseRegion: () => void
  onCheckProvenance: (target: 'current' | 'original') => void
  onStripMetadata?: () => void
  isStrippingMetadata?: boolean
  isCheckingProvenance: boolean
  onOpenRegenerate?: () => void
  isPreparingRegen?: boolean
  provenanceResultDetail: ProvenanceRouteResponse | null
  provenanceError?: string | null
  hasEraseAiRegions?: boolean
  onRunErase?: (eraseType: WatermarkEraseType) => void
  isSmartErasing?: boolean
  smartEraseStage?: SmartEraseStage | null
  smartEraseError?: string | null
  eraseMaskShape: MosaicShape
  eraseBrushSize: number
  eraseMode: SmartEraseMode
  serverLamaAvailable?: boolean
  onEraseMaskShapeSelect: (shape: MosaicShape) => void
  onEraseBrushSizeSelect: (size: number) => void
  onEraseModeSelect: (mode: SmartEraseMode) => void
  onClearEraseRegions: () => void
  activeTab?: WatermarkTab
  onTabChange?: (tab: WatermarkTab) => void
}

export interface CompressToolContext {
  outputMime: string
  quality: number
  estimatedBytes: number | null
  originalBytes: number
  stripMetadata: boolean
  isCheckingProvenance?: boolean
  provenanceResult?: { detected: boolean; note?: string } | null
  onMimeSelect: (mime: string) => void
  onQualityChange: (quality: number) => void
  onToggleStripMetadata: () => void
  onCheckProvenance: () => void
}

interface BottomDockProps {
  activeTool: ActiveTool
  onToolSelect: (tool: ActiveTool) => void
  crop: CropToolContext
  markup: MarkupToolContext
  mosaic: MosaicToolContext
  text: TextToolContext
  adjust: AdjustToolContext
  watermark: WatermarkToolContext
  compress: CompressToolContext
}

export const BottomDock: React.FC<BottomDockProps> = ({
  activeTool,
  onToolSelect,
  crop,
  markup,
  mosaic,
  text,
  adjust,
  watermark,
  compress,
}) => {
  const paletteTools = useMemo<PaletteTool[]>(
    () => [
      { id: 'crop', label: '裁剪', kbd: 'C', icon: <UiIcon name="crop" size={16} /> },
      { id: 'markup', label: '标注', kbd: 'B', icon: <UiIcon name="brush" size={16} /> },
      { id: 'mosaic', label: '马赛克', kbd: 'M', icon: <UiIcon name="mosaic" size={16} /> },
      { id: 'text', label: '文字', kbd: 'T', icon: <UiIcon name="type" size={16} /> },
      { id: 'adjust', label: '滤镜调色', kbd: 'F', icon: <UiIcon name="sliders" size={16} /> },
      { id: 'watermark', label: '水印', kbd: 'W', icon: <UiIcon name="shield-check" size={16} /> },
      { id: 'compress', label: '压缩格式', kbd: 'O', icon: <UiIcon name="compress" size={16} /> },
    ],
    [],
  )

  return (
    <div className="fixed inset-x-0 bottom-5 z-40 flex flex-col items-center gap-2.5 px-2 select-none pointer-events-none">
      {/* Contextual Sub-Toolbar (Floating directly above the dock) */}
      <div className="pointer-events-auto max-w-full max-h-[55vh] overflow-visible">
        {activeTool === 'crop' && (
          <CropSubToolbar
            currentRatio={crop.ratio}
            onRatioSelect={crop.onRatioSelect}
            onRotate90={crop.onRotate90}
            onFlipH={crop.onFlipH}
            onFlipV={crop.onFlipV}
            onResetCrop={crop.onResetCrop}
          />
        )}
        {activeTool === 'markup' && (
          <MarkupSubToolbar
            currentMode={markup.mode}
            currentColor={markup.color}
            currentWidth={markup.width}
            onModeSelect={markup.onModeSelect}
            onColorSelect={markup.onColorSelect}
            onWidthSelect={markup.onWidthSelect}
          />
        )}
        {activeTool === 'mosaic' && (
          <MosaicSubToolbar
            currentType={mosaic.type}
            currentBlockSize={mosaic.blockSize}
            currentShape={mosaic.shape}
            currentBrushSize={mosaic.brushSize}
            onTypeSelect={mosaic.onTypeSelect}
            onBlockSizeSelect={mosaic.onBlockSizeSelect}
            onShapeSelect={mosaic.onShapeSelect}
            onBrushSizeSelect={mosaic.onBrushSizeSelect}
          />
        )}
        {activeTool === 'text' && (
          <TextSubToolbar
            currentStyle={text.style}
            currentColor={text.color}
            currentSize={text.size}
            onStyleSelect={text.onStyleSelect}
            onColorSelect={text.onColorSelect}
            onSizeSelect={text.onSizeSelect}
          />
        )}
        {activeTool === 'adjust' && (
          <AdjustSubToolbar
            adjustments={adjust.adjustments}
            onChange={adjust.onChange}
            onCommit={adjust.onCommit}
            onReset={adjust.onReset}
          />
        )}
        {activeTool === 'watermark' && (
          <WatermarkSubToolbar
            onAddWatermark={watermark.onAddWatermark}
            watermarks={watermark.watermarks}
            selectedWatermarkId={watermark.selectedWatermarkId}
            onSelectWatermark={watermark.onSelectWatermark}
            onUpdateWatermark={watermark.onUpdateWatermark}
            onCommitWatermark={watermark.onCommitWatermark}
            onDeleteWatermark={watermark.onDeleteWatermark}
            onAddEraseRegion={watermark.onAddEraseRegion}
            onCheckProvenance={watermark.onCheckProvenance}
            onStripMetadata={watermark.onStripMetadata}
            isStrippingMetadata={watermark.isStrippingMetadata}
            isCheckingProvenance={watermark.isCheckingProvenance}
            onOpenRegenerate={watermark.onOpenRegenerate}
            isPreparingRegen={watermark.isPreparingRegen}
            provenanceResult={watermark.provenanceResultDetail}
            provenanceError={watermark.provenanceError}
            hasEraseAiRegions={watermark.hasEraseAiRegions}
            onRunErase={watermark.onRunErase}
            isSmartErasing={watermark.isSmartErasing}
            smartEraseStage={watermark.smartEraseStage}
            smartEraseError={watermark.smartEraseError}
            eraseMaskShape={watermark.eraseMaskShape}
            eraseBrushSize={watermark.eraseBrushSize}
            eraseMode={watermark.eraseMode}
            serverLamaAvailable={watermark.serverLamaAvailable}
            onEraseMaskShapeSelect={watermark.onEraseMaskShapeSelect}
            onEraseBrushSizeSelect={watermark.onEraseBrushSizeSelect}
            onEraseModeSelect={watermark.onEraseModeSelect}
            onClearEraseRegions={watermark.onClearEraseRegions}
            activeTab={watermark.activeTab}
            onTabChange={watermark.onTabChange}
          />
        )}
        {activeTool === 'compress' && (
          <CompressSubToolbar
            currentMime={compress.outputMime}
            quality={compress.quality}
            estimatedBytes={compress.estimatedBytes}
            originalBytes={compress.originalBytes}
            stripMetadata={compress.stripMetadata}
            isCheckingProvenance={compress.isCheckingProvenance}
            provenanceResult={compress.provenanceResult}
            onMimeSelect={compress.onMimeSelect}
            onQualityChange={compress.onQualityChange}
            onToggleStripMetadata={compress.onToggleStripMetadata}
            onCheckProvenance={compress.onCheckProvenance}
          />
        )}
      </div>

      {/* Main Liquid Glass Capsule Dock wrapping awesome-ui #123 EditorToolPalette */}
      <LiquidGlass
        variant="capsule"
        intensity="regular"
        padding="none"
        interactive
        glareOpacity={0.16}
        overflowVisible
        className="pointer-events-auto max-w-full px-1.5 py-1.5"
      >
        <EditorToolPalette
          bare
          tools={paletteTools}
          activeId={activeTool === 'none' ? null : activeTool}
          onSelect={(id) => {
            const next = id as ActiveTool
            onToolSelect(activeTool === next ? 'none' : next)
          }}
          className="overflow-x-auto max-w-full"
        />
      </LiquidGlass>
    </div>
  )
}
