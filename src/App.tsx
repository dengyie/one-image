import React, { Suspense, lazy, useEffect, useMemo, useRef, useState, useCallback } from 'react'
import { validateImageFile } from './application/file-policy'
import type { DecodedSource } from './application/editor-renderer'
import { PREVIEW_MAX_EDGE, resolveRenderDimensions } from './application/render-dimensions'
import { createBrowserCanvasFactory, decodeEditorSource } from './infrastructure/editor-canvas'
import type { OpenImageItem } from './components/editor/ImageListPanel'
import { MAX_OPEN_IMAGES, findRootIdForSession } from './domain/working-set'
import {
  type EditorState,
  type Adjustments,
  type AnnotationLayer,
  type Point,
  type Rect,
  type TextBgStyle,
  DEFAULT_ADJUSTMENTS,
  aspectRatioId,
  createEditorState,
  editorStatesEqual,
  normalizeAspectRatio,
  rotateEditorState,
} from './domain/editor-state'
import {
  WATERMARK_TILE_DEFAULT_ANGLE,
  resolveWatermarkFontSize,
} from './domain/watermark-layout'
import {
  EMPTY_SESSION,
  addAnnotationLayer,
  canRedoSession,
  canUndoSession,
  commitDraft,
  commitVisibleState,
  discardDraft,
  liveEdit,
  redoSession,
  sessionState,
  undoSession,
  type EditorSession,
} from './domain/editor-session'
import { createDocumentSwitcher, resolveSwitchDirection, type SwitchDirection } from './application/document-switch'
import type { ProvenanceRouteResponse } from './infrastructure/provenance-client'
import { StudioTopBar } from './components/editor/StudioTopBar'
import type { ActiveTool } from './components/editor/BottomDock'
import { EmptyDropzone } from './components/editor/EmptyDropzone'
import type { ImageGenOutcome } from './components/imagegen/ImageGenModal'
import { useTheme } from './application/use-theme'
import { useBackdrop } from './application/use-backdrop'
import { BACKDROP_PRESETS, getBackdropPresetMeta, normalizeBackdropPreset } from './application/backdrop'
import { useToastQueue } from './application/use-toast'
import { useStudioShortcuts } from './application/use-studio-shortcuts'
import { formatModKey, isEditableTarget, isMacPlatform, modKeyCaps } from './application/studio-shortcuts'
import { ToastStack } from './components/kit/ToastStack'
import type { ActionSheetAction } from './components/kit/ActionSheet'
import type { CommandItem } from './components/kit/CommandPalette'
import type { ShortcutGroup } from './components/kit/ShortcutsOverlay'
import { REFERENCE_MAX_EDGE, prepareReferenceImage, type ReferenceSource } from './application/imagegen-input'
import { captionImage, fetchImagegenCapabilities } from './infrastructure/imagegen-client'
import type { LocalHistoryRecord, UnifiedHistoryItem } from './components/history/HistoryDrawer'
import {
  fetchCurrentUser,
  logoutUser,
  fetchCloudProjects,
  saveCloudProject,
  deleteCloudProject,
  type SafeUser,
  type CloudProject,
} from './infrastructure/auth-client'
import {
  getLocalHistory,
  listLocalHistorySummaries,
  saveLocalHistory,
  deleteLocalHistory,
  clearAllLocalHistory,
  type LocalHistorySummary,
} from './infrastructure/history-storage'
import type { MarkupMode } from './components/editor/SubToolbars/MarkupSubToolbar'
import type { MosaicType, MosaicShape } from './components/editor/SubToolbars/MosaicSubToolbar'
import type { WatermarkLayout, WatermarkEraseType, WatermarkTab } from './components/editor/SubToolbars/WatermarkSubToolbar'
import type { SmartEraseMode, FillProvider } from './infrastructure/inpaint/auto-route'
import { useDraftPersistence } from './application/use-draft-persistence'
import type { SmartEraseStage } from './infrastructure/inpaint/smart-erase'
import { downloadBlob } from './infrastructure/download'
import { computeFitScale, clampZoom, isNearActualSize, isViewportOffFit, resolveCompareSource, MAX_FIT_SCALE } from './components/image-editor-model'
import './styles.css'

/** Stable per-document id; also the IndexedDB draft id for local drafts. */
function createDraftId(): string {
  return `draft_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
}

function extensionForMime(mime: string): string {
  return mime === 'image/jpeg' ? '.jpg' : mime === 'image/png' ? '.png' : mime === 'image/webp' ? '.webp' : ''
}

const viewportSize = () => ({ width: window.innerWidth, height: window.innerHeight })

/**
 * One honest line about a finished batch: the pixels that actually arrived,
 * whether the model honoured the requested size, and any images that failed
 * after the upstream had already billed for them.
 */
// Engine display names for the erase-completion toast and history labels.
const ERASE_ENGINE_LABELS: Record<FillProvider, string> = {
  blur: '高斯磨砂',
  pixel: '像素打码',
  solid: '实心遮蔽',
  classical: '本地扩散',
  migan: 'MI-GAN 合成',
  lama: 'LaMa 服务端合成',
}

function describeImageGenOutcome(outcome: ImageGenOutcome, count: number): string {
  const first = outcome.images[0]
  const pixels = first?.width && first?.height ? `${first.width}×${first.height}` : '尺寸未知'
  const parts = [`AI 生成完成（${outcome.model}）：${pixels}`]
  // The wait ladder shows elapsed time live; echoing it here keeps the
  // "how long did this one take" answer after the image lands.
  if (outcome.elapsedMs && outcome.elapsedMs > 0) {
    const s = outcome.elapsedMs / 1000
    parts.push(`耗时 ${s >= 60 ? `${Math.floor(s / 60)}m${Math.round(s % 60)}s` : `${s.toFixed(1)}s`}`)
  }
  parts.push(count > 1 ? `共 ${count} 张，当前显示最后一张` : '已进入工作台')
  if (outcome.failed > 0) parts.push(`${outcome.failed} 张失败`)
  const requested = /^(\d+)x(\d+)$/i.exec(outcome.requestedSize ?? '')
  if (requested && first?.width && first?.height && (Number(requested[1]) !== first.width || Number(requested[2]) !== first.height)) {
    parts.push(`模型未按 ${outcome.requestedSize} 出图`)
  }
  return parts.join('，')
}

// Workspace & secondary overlays are code-split so first paint on the landing
// page ships only the chrome, theme, and lightweight EmptyDropzone shell.
const CanvasViewport = lazy(() => import('./components/editor/CanvasViewport').then((m) => ({ default: m.CanvasViewport })))
const BottomDock = lazy(() => import('./components/editor/BottomDock').then((m) => ({ default: m.BottomDock })))
const ImageListPanel = lazy(() => import('./components/editor/ImageListPanel').then((m) => ({ default: m.ImageListPanel })))
const CommandPalette = lazy(() => import('./components/kit/CommandPalette').then((m) => ({ default: m.CommandPalette })))
const ShortcutsOverlay = lazy(() => import('./components/kit/ShortcutsOverlay').then((m) => ({ default: m.ShortcutsOverlay })))
const ActionSheet = lazy(() => import('./components/kit/ActionSheet').then((m) => ({ default: m.ActionSheet })))
const ImageGenModal = lazy(() => import('./components/imagegen/ImageGenModal').then((m) => ({ default: m.ImageGenModal })))
const VideoGenModal = lazy(() => import('./components/imagegen/VideoGenModal').then((m) => ({ default: m.VideoGenModal })))
const AuthModal = lazy(() => import('./components/auth/AuthModal').then((m) => ({ default: m.AuthModal })))
const ProfileModal = lazy(() => import('./components/auth/ProfileModal').then((m) => ({ default: m.ProfileModal })))
const HistoryDrawer = lazy(() => import('./components/history/HistoryDrawer').then((m) => ({ default: m.HistoryDrawer })))
const StudioSettingsDrawer = lazy(() =>
  import('./components/settings/StudioSettingsDrawer').then((m) => ({ default: m.StudioSettingsDrawer })),
)

function LazyMount({ open, children }: { open: boolean; children: React.ReactNode }) {
  const [mounted, setMounted] = useState(open)
  useEffect(() => {
    if (open) setMounted(true)
  }, [open])
  return mounted ? <Suspense fallback={null}>{children}</Suspense> : null
}

export function App() {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const factory = useMemo(() => createBrowserCanvasFactory(), [])

  // Loaded File & Source Bitmap
  const [file, setFile] = useState<File | null>(null)
  const [decodedSource, setDecodedSource] = useState<DecodedSource | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  // Editor Domain History
  const [session, setSession] = useState<EditorSession>(EMPTY_SESSION)
  // The ref is the synchronous source of truth: every mutation goes through
  // updateSession, so handlers never read a render snapshot that a queued
  // update has already superseded.
  const sessionRef = useRef(session)
  const currentDraftIdRef = useRef<string | null>(null)

  // Active User & Auth State
  const [currentUser, setCurrentUser] = useState<SafeUser | null>(null)
  const [showAuthModal, setShowAuthModal] = useState(false)
  const [showProfileModal, setShowProfileModal] = useState(false)
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false)
  // Image generation: enabled is driven by the server capabilities endpoint,
  // so the entry buttons stay hidden until the operator configures providers.
  const [showImageGenModal, setShowImageGenModal] = useState(false)
  const [imagegenEnabled, setImagegenEnabled] = useState(false)
  const [imagegenCaptionEnabled, setImagegenCaptionEnabled] = useState(false)
  // Video generation rides the same capabilities payload (a `video` section);
  // it has its own modal and never enters the bitmap workspace.
  const [showVideoGenModal, setShowVideoGenModal] = useState(false)
  const [videogenEnabled, setVideogenEnabled] = useState(false)
  // Server-side smart-erase (LaMa) availability, probed alongside the
  // imagegen surface; the toolbar hides the 高质量 tier when the host lacks
  // the deployed model.
  const [serverLamaAvailable, setServerLamaAvailable] = useState(false)
  // MI-GAN server tier (标准 model executed host-side; live warm gate).
  const [serverMiganAvailable, setServerMiganAvailable] = useState(false)
  // Smart erase (browser-local fillers: diffusion / Gaussian frost / optional MI-GAN)
  const [isSmartErasing, setIsSmartErasing] = useState(false)
  const [smartEraseStage, setSmartEraseStage] = useState<SmartEraseStage | null>(null)
  const [smartEraseError, setSmartEraseError] = useState<string | null>(null)
  // 智能一键去水印: lossless metadata cleanup + honest provenance report. The
  // 换源重绘 prefill seed (server caption) rides along; generation itself
  // stays a manual click inside the modal.
  const [isOneClickCleaning, setIsOneClickCleaning] = useState(false)
  const [isPreparingRegen, setIsPreparingRegen] = useState(false)
  const [regenSeed, setRegenSeed] = useState<{ prompt: string; nonce: number } | null>(null)

  // History & Storage State
  const [localHistoryItems, setLocalHistoryItems] = useState<LocalHistorySummary[]>([])
  const [cloudProjects, setCloudProjects] = useState<CloudProject[]>([])
  const docEpochRef = useRef(0)
  const openImagesRef = useRef<OpenImageItem[]>([])

  // Cleanup decoded bitmap on unmount
  useEffect(() => {
    return () => {
      decodedSource?.close()
    }
  }, [decodedSource])

  // Active Tooling & SubToolbar State
  const [activeTool, setActiveTool] = useState<ActiveTool>('none')

  // Tool settings
  const [markupMode, setMarkupMode] = useState<MarkupMode>('brush')
  const [markupColor, setMarkupColor] = useState('#ef4444')
  const [markupWidth, setMarkupWidth] = useState(6)
  const [mosaicType, setMosaicType] = useState<MosaicType>('pixel')
  const [mosaicBlockSize, setMosaicBlockSize] = useState(16)
  // Brush is the default shape: WeChat/QQ's mosaic is a freehand brush, and a
  // box is still one click away in the sub-toolbar.
  const [mosaicShape, setMosaicShape] = useState<MosaicShape>('brush')
  const [mosaicBrushSize, setMosaicBrushSize] = useState(48)
  // Smart-erase mask: painted strokes by default so only the watermark pixels
  // become the hole; a box is still available. 'auto' routes small holes to the
  // local diffusion filler and larger ones to the Gaussian frost filler; MI-GAN
  // runs only when explicitly picked in the toolbar.
  const [eraseMaskShape, setEraseMaskShape] = useState<MosaicShape>('brush')
  const [eraseBrushSize, setEraseBrushSize] = useState(32)
  const [eraseMode, setEraseMode] = useState<SmartEraseMode>('auto')
  // Which sub-tab the watermark tool shows. Painting a mask is only meaningful
  // on the 'erase' tab; on 'add' the same gesture must not mint erase regions.
  const [watermarkTab, setWatermarkTab] = useState<WatermarkTab>('add')
  const [selectedWatermarkId, setSelectedWatermarkId] = useState<string | null>(null)
  const [textStyle, setTextStyle] = useState<TextBgStyle>('translucent')
  const [textColor, setTextColor] = useState('#ffffff')
  const [textSize, setTextSize] = useState(28)

  // Compress & Export settings
  const [outputMime, setOutputMime] = useState('image/webp')
  const [quality, setQuality] = useState(85)
  const [stripMetadata, setStripMetadata] = useState(true)
  const [isStrippingMetadata, setIsStrippingMetadata] = useState(false)
  const [estimatedBytes, setEstimatedBytes] = useState<number | null>(null)
  const [isProcessing, setIsProcessing] = useState(false)

  // Provenance state
  const [isCheckingProvenance, setIsCheckingProvenance] = useState(false)
  const [provenanceResult, setProvenanceResult] = useState<{ detected: boolean; note?: string } | null>(null)
  const [provenanceResultDetail, setProvenanceResultDetail] = useState<ProvenanceRouteResponse | null>(null)
  const [provenanceError, setProvenanceError] = useState<string | null>(null)

  // Viewport Camera (Pan & Zoom)
  const [zoomScale, setZoomScale] = useState(1.0)
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 })
  const [isComparingOriginal, setIsComparingOriginal] = useState(false)
  // The image the user actually brought in (load/paste/换图 or a history
  // restore). Erase results open as derived documents, so 原图对比 must keep
  // comparing against this root — against the latest derived bitmap the
  // feature would show two identical frames and look broken. Held as a
  // standalone canvas snapshot: the document switcher closes replaced decoded
  // bitmaps, so a raw reference would go dead on the first erase.
  const rootOriginalMap = useRef<Map<string, DecodedSource>>(new Map())

  // Multi-image working set. Every user-loaded image owns a STANDALONE session
  // (fresh history tree), so undo/redo/还原 stay inside the image being edited
  // and never walk into another one; the left list switches between them.
  const imageSessionsRef = useRef<Map<string, EditorSession>>(new Map())
  const activeRootIdRef = useRef<string | null>(null)
  const [activeRootId, setActiveRootId] = useState<string | null>(null)
  const [openImages, setOpenImages] = useState<OpenImageItem[]>([])
  openImagesRef.current = openImages
  useEffect(() => {
    return () => {
      for (const img of openImagesRef.current) {
        URL.revokeObjectURL(img.url)
      }
    }
  }, [])
  const switchActiveRoot = useCallback((id: string | null) => {
    activeRootIdRef.current = id
    setActiveRootId(id)
  }, [])

  // Switch animation hint: captured at gesture time (direction comes from the
  // working-set order), consumed by CanvasViewport when the document flips.
  const [switchHint, setSwitchHint] = useState<{ dir: SwitchDirection | 'open'; token: number } | null>(null)
  const switchHintSeq = useRef(0)
  const beginSwitchHint = useCallback((dir: SwitchDirection | 'open') => {
    switchHintSeq.current += 1
    setSwitchHint({ dir, token: switchHintSeq.current })
  }, [])
  const setRootOriginal = useCallback(
    (rootId: string, decoded: DecodedSource) => {
      // 对比预览的渲染上限就是 PREVIEW_MAX_EDGE，快照存到同一上限即可满足
      // 对比渲染——同时把每张图的常驻内存从最高 ~100MB（25MP×4B）压到 ~23MB。
      // 合成的 DecodedSource 仍报告原始尺寸（planRender 按原图算画布），
      // draw 时再把快照缩放到位。
      const { width, height } = resolveRenderDimensions(decoded.width, decoded.height, PREVIEW_MAX_EDGE)
      const snapshot = factory.create(width, height)
      const ctx = snapshot.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
      decoded.draw(ctx, width, height)
      rootOriginalMap.current.set(rootId, {
        width: decoded.width,
        height: decoded.height,
        draw: (target, drawWidth, drawHeight) => target.drawImage(snapshot as unknown as CanvasImageSource, 0, 0, drawWidth, drawHeight),
        close: () => {},
      })
    },
    [factory]
  )

  const { themePreference, resolvedTheme, onThemeChange, setThemePreference, toggleDayNight } = useTheme()
  const { backdrop, setBackdrop } = useBackdrop()
  const { toasts, pushToast, dismissToast } = useToastQueue(3)
  const [showCommandPalette, setShowCommandPalette] = useState(false)
  const [showShortcuts, setShowShortcuts] = useState(false)
  const [showSettingsDrawer, setShowSettingsDrawer] = useState(false)
  const [showMobileSheet, setShowMobileSheet] = useState(false)
  const [, setViewportTick] = useState(0)
  // Mirror of the editor viewport's live pointer gesture (set by CanvasViewport).
  const editorGestureRef = useRef(false)

  const showToast = useCallback(
    (text: string, type: 'info' | 'success' | 'error' = 'info') => {
      pushToast(text, type)
    },
    [pushToast],
  )

  useEffect(() => {
    let rafId = 0
    const onResize = () => {
      if (rafId !== 0) return
      rafId = window.requestAnimationFrame(() => {
        rafId = 0
        setViewportTick((t) => t + 1)
      })
    }
    window.addEventListener('resize', onResize)
    return () => {
      window.removeEventListener('resize', onResize)
      if (rafId !== 0) window.cancelAnimationFrame(rafId)
    }
  }, [])

  // Check current user session on load
  useEffect(() => {
    let active = true
    void fetchCurrentUser()
      .then((user) => {
        if (active && user) {
          setCurrentUser(user)
        }
      })
      .catch((err: unknown) => {
        console.warn('Session check skipped:', err)
      })
    return () => {
      active = false
    }
  }, [])

  // Refresh local & cloud history
  const refreshHistory = useCallback(async () => {
    try {
      const locals = await listLocalHistorySummaries()
      setLocalHistoryItems(locals)
    } catch (err: unknown) {
      console.warn('Load local history failed:', err)
    }

    if (currentUser) {
      try {
        const projects = await fetchCloudProjects()
        setCloudProjects(projects)
      } catch (err: unknown) {
        console.warn('Load cloud projects failed:', err)
      }
    } else {
      setCloudProjects([])
    }
  }, [currentUser])

  // Trigger refresh when user login state changes
  useEffect(() => {
    void refreshHistory()
  }, [refreshHistory])

  // Imagegen capability probe: on mount and when the window regains focus after
  // a 30s cooldown, avoiding duplicate burst requests when focus flickers.
  useEffect(() => {
    const CAPABILITIES_PROBE_COOLDOWN_MS = 30_000
    let lastProbeAt = 0
    let probing = false
    const probe = (force = false) => {
      const now = Date.now()
      if (!force && (probing || now - lastProbeAt < CAPABILITIES_PROBE_COOLDOWN_MS)) return
      probing = true
      lastProbeAt = now
      Promise.allSettled([
        fetchImagegenCapabilities().then((caps) => {
          // `enabled` is the *image* surface flag (a video-only provider reports
          // enabled:false); the video entry gates on its own section alone.
          setImagegenEnabled(Boolean(caps?.enabled && caps.providers.length > 0))
          setVideogenEnabled(Boolean((caps?.video?.providers.length ?? 0) > 0))
          // 换源重绘 needs a declared captionModel, not merely a live imagegen:
          // clicking the button without one buys a guaranteed error toast.
          setImagegenCaptionEnabled(Boolean(caps?.providers.some((p) => p.captionModel)))
        }),
        fetch('/api/v1/capabilities', { credentials: 'include' })
          .then((res) => (res.ok ? res.json() : null))
          .then((data: { smartErase?: { lamaAvailable?: boolean; miganServerAvailable?: boolean } } | null) => {
            setServerLamaAvailable(data?.smartErase?.lamaAvailable === true)
            setServerMiganAvailable(data?.smartErase?.miganServerAvailable === true)
          })
          .catch(() => undefined),
      ]).finally(() => {
        probing = false
      })
    }
    probe(true)
    const onFocus = () => probe(false)
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [])

  // Visible editor state: live gesture output wins over the committed snapshot.
  const currentState = sessionState(session)
  const hasEraseAiRegions = Boolean(currentState?.annotations?.some((layer) => layer.type === 'erase-ai'))
  const watermarkLayers = useMemo(
    () => currentState?.annotations?.filter((layer) => layer.type === 'watermark') ?? [],
    [currentState?.annotations]
  )
  const effectiveSelectedWatermarkId = useMemo(() => {
    if (watermarkLayers.length === 0) return null
    if (selectedWatermarkId && watermarkLayers.some((w) => w.id === selectedWatermarkId)) {
      return selectedWatermarkId
    }
    return watermarkLayers[watermarkLayers.length - 1].id
  }, [watermarkLayers, selectedWatermarkId])

  // The crop pills derive their selection from the editor state, so undo and
  // history restore move the highlight with the crop instead of leaving a
  // separately tracked label behind.
  const cropRatio = aspectRatioId(currentState?.aspectRatio ?? null)

  // Every session mutation goes through here, writing the ref before React
  // state so a handler that runs between two renders still sees the last edit.
  // Single write path for session changes: the ref, the React state and the
  // working-set entry of the owning image always move together.
  const applySessionChange = useCallback((next: EditorSession) => {
    sessionRef.current = next
    setSession(next)
    if (activeRootIdRef.current) imageSessionsRef.current.set(activeRootIdRef.current, next)
  }, [])

  const updateSession = useCallback((updater: (prev: EditorSession) => EditorSession) => {
    const prev = sessionRef.current
    const next = updater(prev)
    if (next === prev) return
    applySessionChange(next)
  }, [applySessionChange])

  /** Live gesture output (slider sweep); the state comes from the session. */
  const editVisibleState = useCallback(
    (updater: (state: EditorState) => EditorState) => {
      updateSession((prev) => {
        const visible = sessionState(prev)
        return visible ? liveEdit(prev, updater(visible)) : prev
      })
    },
    [updateSession]
  )

  /** Discrete action: one undoable step that also closes an open gesture. */
  const commitEdit = useCallback(
    (updater: (state: EditorState) => EditorState) => {
      updateSession((prev) => {
        const visible = sessionState(prev)
        return visible ? commitVisibleState(prev, updater(visible)) : prev
      })
    },
    [updateSession]
  )

  /** Adds a layer to whatever the user is looking at, as one undoable step. */
  const addAnnotation = useCallback(
    (layer: AnnotationLayer) => {
      updateSession((prev) => addAnnotationLayer(prev, layer))
    },
    [updateSession]
  )

  // Viewport framing that belongs to the document, not to the session. Every
  // "fit" affordance (open, revert, the zoom button, double-click) funnels
  // through frameToFit so none of them can drift to its own definition.
  const frameToFit = useCallback(() => {
    if (!decodedSource) return
    setZoomScale(computeFitScale(decodedSource, viewportSize()))
    setPanOffset({ x: 0, y: 0 })
  }, [decodedSource])

  const resetDocumentUi = useCallback((decoded: DecodedSource) => {
    setActiveTool('none')
    setSelectedWatermarkId(null)
    setProvenanceResult(null)
    setProvenanceResultDetail(null)
    setProvenanceError(null)
    setZoomScale(computeFitScale(decoded, viewportSize()))
    setPanOffset({ x: 0, y: 0 })
  }, [])

  // Draft autosave owns persistence (debounce, flush-on-hide, quota warning)
  // via useDraftPersistence below.
  const { flushPendingPersist } = useDraftPersistence({
    file,
    decodedSource,
    currentState,
    currentDraftIdRef,
    showToast,
    onSaved: useCallback(() => {
      void listLocalHistorySummaries().then(setLocalHistoryItems)
    }, []),
  })


  // One switch choreography for every document change: a new image, a draft
  // restored from history, or undo/redo landing on another document. It decodes
  // before swapping, drops superseded decodes, and never discards edits made
  // while the next bitmap was decoding.
  const documentSwitcher = useMemo(
    () =>
      createDocumentSwitcher({
        decode: decodeEditorSource,
        getSession: () => sessionRef.current,
        install: (snapshot, decoded) => {
          docEpochRef.current += 1
          setFile(snapshot.file)
          setDecodedSource(decoded)
          currentDraftIdRef.current = snapshot.docId
          resetDocumentUi(decoded)
        },
        commit: (next) => applySessionChange(next),
        flushPending: () => flushPendingPersist(),
        setBusy: (busy) => setIsProcessing(busy),
        onError: (error, failure) => {
          console.error(`Document ${failure} failed:`, error)
          if (failure === 'switch') {
            showToast('切换画布失败，请重试', 'error')
            return
          }
          setErrorMessage('图片解析失败，可能格式损坏或不支持')
          showToast(failure === 'restore' ? '恢复草稿失败，原图可能损坏' : '图片解析失败', 'error')
        },
      }),
    [flushPendingPersist, resetDocumentUi, showToast, applySessionChange]
  )

  // Loads the file as a NEW image in the working set: a standalone session
  // (own history tree) plus a list entry. The previous image stays in the left
  // list — switching between images happens there, never through undo.
  const loadFile = useCallback(
    async (nextFile: File) => {
      // Same gate as list switching: a paste mid-erase would become the active
      // session and the running result would chain into the NEW image's tree.
      if (isSmartErasing || isOneClickCleaning) {
        showToast(isOneClickCleaning ? '正在执行一键去水印，请等待完成后再载入新图片' : '正在执行智能清理，请等待完成后再载入新图片', 'info')
        return
      }
      const validation = validateImageFile(nextFile)
      if (!validation.ok) {
        setErrorMessage(validation.message)
        showToast(validation.message, 'error')
        return
      }

      if (openImages.length >= MAX_OPEN_IMAGES) {
        showToast(`工作集最多同时打开 ${MAX_OPEN_IMAGES} 张图片，请先在左侧列表移除部分图片`, 'info')
        return
      }

      setErrorMessage(null)
      const rootId = createDraftId()
      beginSwitchHint('open')
      let dims = { width: 0, height: 0 }
      const opened = await documentSwitcher.openStandaloneDocument(
        nextFile,
        (decoded) => {
          setRootOriginal(rootId, decoded)
          dims = { width: decoded.width, height: decoded.height }
          return {
            docId: rootId,
            file: nextFile,
            state: createEditorState(decoded.width, decoded.height),
          }
        },
        'load',
        () => switchActiveRoot(rootId),
      )
      if (!opened) {
        return
      }
      setOpenImages((prev) => [
        ...prev,
        { rootId, name: nextFile.name, size: nextFile.size, url: URL.createObjectURL(nextFile), ...dims },
      ])
      showToast(`已载入 ${nextFile.name}，完全在本地处理`, 'success')
    },
    [documentSwitcher, showToast, setRootOriginal, switchActiveRoot, beginSwitchHint, openImages, isSmartErasing, isOneClickCleaning]
  )

  // Crop drag output: visible immediately, not yet an undoable step.
  const handleCropChange = useCallback(
    (crop: Rect) => {
      editVisibleState((state) => ({ ...state, crop }))
    },
    [editVisibleState]
  )

  // End of a gesture: commits the session's own draft.
  const handleCommitDraft = useCallback(() => {
    updateSession((prev) => commitDraft(prev))
  }, [updateSession])

  // A cancelled gesture is dropped rather than committed, so an interrupted
  // crop or slider sweep leaves no phantom undo step.
  const handleCancelDraft = useCallback(() => {
    updateSession((prev) => discardDraft(prev))
  }, [updateSession])

  // Undo and redo can land on a different image, so the target bitmap is
  // decoded before the session swaps: the canvas never renders one document's
  // parameters against another document's pixels. A switch still in flight is
  // chained from, so a repeated ⌘Z keeps walking back through history.
  const handleUndo = useCallback(() => {
    // An erase run owns the active session until it lands; undoing mid-run
    // would let the result chain onto a tree the user already walked away from.
    if (isSmartErasing) return
    const from = documentSwitcher.pendingSession() ?? sessionRef.current
    const next = undoSession(from)
    if (next !== from) void documentSwitcher.applySession(next)
  }, [documentSwitcher, isSmartErasing])

  const handleRedo = useCallback(() => {
    if (isSmartErasing) return
    const from = documentSwitcher.pendingSession() ?? sessionRef.current
    const next = redoSession(from)
    if (next !== from) void documentSwitcher.applySession(next)
  }, [documentSwitcher, isSmartErasing])

  const handleRevert = useCallback(() => {
    if (!decodedSource || !file) return
    // Resetting is a normal step in the tree, so it can be undone like any edit.
    const { width, height } = decodedSource
    commitEdit(() => createEditorState(width, height))
    // The pixels go back to the original, so the view must follow: otherwise the
    // user keeps staring at whichever corner they had zoomed into while the
    // content behind it jumped back to the full frame.
    frameToFit()
    showToast('已还原为原始状态', 'info')
  }, [decodedSource, file, commitEdit, frameToFit, showToast])

  // Crop controls
  const handleRatioSelect = useCallback(
    (ratioStr: string) => {
      const ratio = normalizeAspectRatio(ratioStr)
      commitEdit((state) => ({ ...state, aspectRatio: ratio }))
    },
    [commitEdit]
  )

  const handleRotate90 = useCallback(() => {
    commitEdit((state) => rotateEditorState(state, 1))
  }, [commitEdit])

  const handleFlipH = useCallback(() => {
    commitEdit((state) => ({ ...state, flipX: !state.flipX }))
  }, [commitEdit])

  const handleFlipV = useCallback(() => {
    commitEdit((state) => ({ ...state, flipY: !state.flipY }))
  }, [commitEdit])

  const handleResetCrop = useCallback(() => {
    if (!decodedSource) return
    const { width, height } = decodedSource
    commitEdit((state) => ({
      ...state,
      crop: { x: 0, y: 0, width, height },
      aspectRatio: null,
    }))
  }, [decodedSource, commitEdit])

  // Adjustments change: a slider sweep is a live gesture until it is committed.
  const handleAdjustmentsChange = useCallback(
    (adj: Adjustments) => {
      editVisibleState((state) => ({ ...state, adjustments: adj }))
    },
    [editVisibleState]
  )

  const handleAdjustmentsReset = useCallback(() => {
    commitEdit((state) => ({ ...state, adjustments: { ...DEFAULT_ADJUSTMENTS } }))
    showToast('调色已重置', 'info')
  }, [commitEdit, showToast])

  // Export to Blob
  const exportImage = useCallback(
    async (mime: string, q: number): Promise<{ blob: Blob; filename: string }> => {
      if (!decodedSource || !currentState || !file) {
        throw new Error('未加载图片')
      }
      const baseName = file.name.replace(/\.[^/.]+$/, '')
      const ext = mime === 'image/webp' ? 'webp' : mime === 'image/png' ? 'png' : mime === 'image/jpeg' ? 'jpg' : 'avif'
      const filename = `${baseName}_edited.${ext}`

      // Keep the original compressed payload only when privacy stripping is off.
      // When it is on, remove container metadata without touching image pixels.
      const pristine = editorStatesEqual(createEditorState(decodedSource.width, decodedSource.height), currentState)
      if (pristine && file.type === mime) {
        if (!stripMetadata) return { blob: file, filename: `${baseName}_original.${ext}` }
        if (mime === 'image/jpeg' || mime === 'image/png' || mime === 'image/webp') {
          const { stripImageMetadata } = await import('./application/image-metadata-stripper')
          const cleaned = await stripImageMetadata(file, mime)
          return { blob: cleaned.blob, filename: `${baseName}_privacy_cleaned.${ext}` }
        }
      }

      const { exportEditor } = await import('./application/editor-renderer')
      const blob = await exportEditor(decodedSource, currentState, factory, mime, q / 100)
      return { blob, filename }
    },
    [decodedSource, currentState, file, factory, stripMetadata]
  )

  // Download Trigger
  const handleQuickExport = useCallback(async () => {
    if (!file || !decodedSource || !currentState) return
    setIsProcessing(true)
    try {
      const { blob, filename } = await exportImage(outputMime, quality)
      downloadBlob(blob, filename)

      showToast(`已导出并下载：${filename}`, 'success')
    } catch (err) {
      console.error('Export failed:', err)
      // 清理器对「无法安全处理」的文件（如 EXIF 旋转方向）会给出具体原因，
      // 直接转发，避免用户只看到笼统的失败提示。
      const message = err instanceof Error ? err.message : String(err)
      showToast(`导出失败：${message}`, 'error')
    } finally {
      setIsProcessing(false)
    }
  }, [file, decodedSource, currentState, exportImage, outputMime, quality, showToast])

  const handleExportFormat = useCallback(
    async (mime: string) => {
      setOutputMime(mime)
      setIsProcessing(true)
      try {
        const { blob, filename } = await exportImage(mime, quality)
        downloadBlob(blob, filename)
        showToast(`已保存为 ${mime.split('/')[1].toUpperCase()}：${filename}`, 'success')
      } catch (err) {
        console.error('Export failed:', err)
        showToast('保存失败', 'error')
      } finally {
        setIsProcessing(false)
      }
    },
    [exportImage, quality, showToast]
  )

  // Copy to Clipboard (as PNG)
  const handleCopyToClipboard = useCallback(async () => {
    if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
      showToast('当前浏览器不支持直接写入剪贴板图片', 'error')
      return
    }
    setIsProcessing(true)
    try {
      const { blob } = await exportImage('image/png', 100)
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      showToast(`已复制图片到系统剪贴板！可以直接在微信/QQ等按 ${formatModKey('V', isMacPlatform())} 粘贴`, 'success')
    } catch (err) {
      console.error('Copy to clipboard failed:', err)
      showToast('复制到剪贴板失败', 'error')
    } finally {
      setIsProcessing(false)
    }
  }, [exportImage, showToast])

  // Live estimated size (debounced). A settled state change must not run a
  // full-resolution render+encode (up to a 25MP canvas + encode on the main
  // thread) — encode the 2400px preview and scale by pixel count instead; the
  // panel presents this as an estimate.
  useEffect(() => {
    if (activeTool !== 'compress' || !decodedSource || !currentState || !file) {
      setEstimatedBytes(null)
      return
    }
    // Pristine state exporting to the original format is the original file's
    // exact bytes (see exportImage) — skip rendering entirely.
    const pristine = editorStatesEqual(createEditorState(decodedSource.width, decodedSource.height), currentState)
    if (pristine && outputMime === file.type && !stripMetadata) {
      setEstimatedBytes(file.size)
      return
    }
    let cancelled = false
    const timer = window.setTimeout(async () => {
      try {
        const { planRenderDimensions, renderEditor } = await import('./application/editor-renderer')
        const rendered = renderEditor(decodedSource, currentState, factory, PREVIEW_MAX_EDGE)
        const canvas = rendered.canvas as {
          convertToBlob?: (options?: { type: string; quality?: number }) => Promise<Blob>
          toBlob?: (callback: (blob: Blob | null) => void, type?: string, quality?: number) => void
        }
        const blob = canvas.convertToBlob
          ? await canvas.convertToBlob({ type: outputMime, quality: quality / 100 })
          : await new Promise<Blob>((resolve, reject) =>
              canvas.toBlob?.((b) => (b ? resolve(b) : reject(new Error('估算编码失败'))), outputMime, quality / 100),
            )
        const full = planRenderDimensions(currentState, Number.POSITIVE_INFINITY, false)
        const previewPixels = rendered.width * rendered.height
        const bytes = previewPixels > 0 ? Math.round(blob.size * (full.width * full.height / previewPixels)) : blob.size
        if (!cancelled) setEstimatedBytes(Math.max(1, bytes))
      } catch (err) {
        if (!cancelled) console.warn('Size estimation skipped:', err)
      }
    }, 200)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [activeTool, decodedSource, currentState, file, outputMime, quality, factory, stripMetadata])

  // Provenance AI Signal Check
  const handleCheckProvenance = useCallback(async () => {
    if (!file || !decodedSource || !currentState) return
    const startEpoch = docEpochRef.current
    setIsCheckingProvenance(true)
    try {
      const [{ blob }, { checkProvenance, createProvenanceInput, describeProvenanceResult, isProvenanceDetected }] =
        await Promise.all([exportImage('image/jpeg', 92), import('./infrastructure/provenance-client')])
      const input = createProvenanceInput(blob, file.name)
      const result = await checkProvenance(input)
      if (docEpochRef.current !== startEpoch) return
      const detected = isProvenanceDetected(result)
      setProvenanceResult({ detected, note: describeProvenanceResult(result, { reencoded: true }) })
      setProvenanceResultDetail(result)
      showToast(detected ? '检出 AI 来源信号' : '未检出 AI 信号', detected ? 'info' : 'success')
    } catch (err) {
      if (docEpochRef.current !== startEpoch) return
      console.error('Provenance check failed:', err)
      showToast('来源检测失败，服务可能未开启', 'error')
    } finally {
      setIsCheckingProvenance(false)
    }
  }, [file, decodedSource, currentState, exportImage, showToast])

  // Watermark Actions
  const handleAddWatermark = useCallback(
    (options: {
      text: string
      layout: WatermarkLayout
      opacity: number
      color: string
      fontSize?: number
      angle?: number
    }) => {
      if (!sessionState(sessionRef.current)) return
      const isTile = options.layout === 'tile'
      const newLayer: AnnotationLayer = {
        id: `watermark_${Date.now()}`,
        type: 'watermark',
        text: options.text,
        watermarkStyle: options.layout,
        opacity: options.opacity,
        color: options.color,
        strokeWidth: 0,
        fontSize: resolveWatermarkFontSize(options.fontSize, isTile),
        watermarkPosition: isTile ? { x: 0.5, y: 0.5 } : { x: 0.86, y: 0.9 },
        watermarkAngle: options.angle ?? (isTile ? WATERMARK_TILE_DEFAULT_ANGLE : 0),
      }
      addAnnotation(newLayer)
      setSelectedWatermarkId(newLayer.id)
      showToast(
        isTile ? '已添加平铺水印，可在画布拖动偏移' : '已添加自由水印，可在画布直接拖动定位',
        'success'
      )
    },
    [addAnnotation, showToast]
  )

  const handleUpdateWatermark = useCallback(
    (id: string, patch: Partial<AnnotationLayer>, options?: { live?: boolean }) => {
      const mutate = options?.live ? editVisibleState : commitEdit
      mutate((prev) => ({
        ...prev,
        annotations: (prev.annotations ?? []).map((layer) =>
          layer.id === id && layer.type === 'watermark' ? { ...layer, ...patch } : layer
        ),
      }))
    },
    [commitEdit, editVisibleState]
  )

  const handleMoveWatermark = useCallback(
    (id: string, position: Point) => {
      editVisibleState((prev) => ({
        ...prev,
        annotations: (prev.annotations ?? []).map((layer) =>
          layer.id === id && layer.type === 'watermark'
            ? { ...layer, watermarkPosition: position }
            : layer
        ),
      }))
    },
    [editVisibleState]
  )

  const handleDeleteWatermark = useCallback(
    (id: string) => {
      commitEdit((prev) => ({
        ...prev,
        annotations: (prev.annotations ?? []).filter((layer) => layer.id !== id),
      }))
      setSelectedWatermarkId((prev) => (prev === id ? null : prev))
      showToast('已删除当前水印', 'info')
    },
    [commitEdit, showToast]
  )

  // Every erase mode shares one mask representation: an `erase-ai` layer that
  // the run handler turns into the selected filler. Blur/pixel/blackout used to
  // mint live annotation layers here, which made them whole-rectangle effects
  // and left brush strokes (always erase-ai) unusable in those modes.
  const handleAddEraseRegion = useCallback(() => {
    if (!sessionState(sessionRef.current)) return
    // The mask is placed against the crop the user is looking at, so it is
    // computed inside the session rather than from a render snapshot.
    commitEdit((state) => {
      const cropW = state.crop.width
      const cropH = state.crop.height
      const boxW = Math.min(Math.round(cropW * 0.4), 320)
      const boxH = Math.min(Math.round(cropH * 0.2), 120)
      const boxX = state.crop.x + Math.round((cropW - boxW) / 2)
      const boxY = state.crop.y + Math.round((cropH - boxH) / 2)
      const layerId = `erase_${Date.now()}`

      const newLayer: AnnotationLayer = {
        id: layerId,
        type: 'erase-ai',
        rect: { x: boxX, y: boxY, width: boxW, height: boxH },
        color: '#34d399',
        strokeWidth: 0,
      }

      return { ...state, annotations: [...(state.annotations ?? []), newLayer] }
    })
    showToast('已生成消除选框（绿色虚线），点击「运行」执行', 'success')
  }, [commitEdit, showToast])

  const handleClearEraseRegions = useCallback(() => {
    const state = sessionState(sessionRef.current)
    if (!state) return
    commitEdit((prev) => ({
      ...prev,
      annotations: (prev.annotations ?? []).filter((layer) => layer.type !== 'erase-ai'),
    }))
  }, [commitEdit])

  // Working-set list handlers. Switching installs that image's own session
  // (decode handled by the switcher); closing drops the session and, when the
  // active image is closed, lands on the most recently opened remaining one.
  const handleSelectImage = useCallback(
    (rootId: string) => {
      // Switching mid-erase would let the result chain onto (or wipe masks of)
      // an image the user is no longer looking at.
      if (isSmartErasing || isOneClickCleaning) return
      if (rootId === activeRootIdRef.current) return
      const target = imageSessionsRef.current.get(rootId)
      if (!target) return
      beginSwitchHint(
        resolveSwitchDirection(
          openImages.map((img) => img.rootId),
          activeRootIdRef.current ?? '',
          rootId,
        ),
      )
      void documentSwitcher.applySession(target, () => switchActiveRoot(rootId))
    },
    [documentSwitcher, switchActiveRoot, beginSwitchHint, openImages, isSmartErasing, isOneClickCleaning]
  )

  const handleCloseImage = useCallback(
    (rootId: string) => {
      if (isSmartErasing || isOneClickCleaning) return
      const entry = openImages.find((img) => img.rootId === rootId)
      if (!entry) return
      flushPendingPersist()
      URL.revokeObjectURL(entry.url)
      imageSessionsRef.current.delete(rootId)
      rootOriginalMap.current.delete(rootId)
      const remaining = openImages.filter((img) => img.rootId !== rootId)
      setOpenImages(remaining)
      if (rootId !== activeRootIdRef.current) return
      const next = remaining[remaining.length - 1] ?? null
      if (next) {
        beginSwitchHint(
          resolveSwitchDirection(
            openImages.map((img) => img.rootId),
            rootId,
            next.rootId,
          ),
        )
        const target = imageSessionsRef.current.get(next.rootId)!
        void documentSwitcher.applySession(target, () => switchActiveRoot(next.rootId))
      } else {
        // Last image closed: back to the landing screen.
        docEpochRef.current += 1
        switchActiveRoot(null)
        rootOriginalMap.current.clear()
        sessionRef.current = EMPTY_SESSION
        setSession(EMPTY_SESSION)
        setFile(null)
        setDecodedSource(null)
      }
    },
    [openImages, documentSwitcher, switchActiveRoot, beginSwitchHint, flushPendingPersist, isSmartErasing, isOneClickCleaning]
  )

  // Watermark erase: bake the current state at full resolution, run the filler
  // chosen by the erase mode in the browser-local worker under the pending mask
  // regions, and open the result as a new document. Pixels outside the mask are
  // preserved bit-for-bit by the compositor; everything here stays on-device.

  // modeOverride lets the one-click cleanup pin the routing to the safe local
  // path regardless of which engine the toolbar happens to have selected.
  const handleRunErase = useCallback(async (eraseType: WatermarkEraseType, modeOverride?: SmartEraseMode) => {
    const state = sessionState(sessionRef.current)
    if (!decodedSource || !file || !state) return
    // The one-click cleanup swaps the active document mid-run; the erase
    // snapshot would land on a doc the user is no longer looking at. Cheap to
    // refuse, confusing to interleave.
    if (isOneClickCleaning || isPreparingRegen) {
      showToast('正在执行一键去水印，请等待完成后再使用智能修复', 'info')
      return
    }
    const aiLayers = (state.annotations ?? []).filter((layer) => layer.type === 'erase-ai' && layer.rect)
    if (aiLayers.length === 0) {
      showToast('请先涂抹或框选水印', 'info')
      return
    }

    setIsSmartErasing(true)
    setSmartEraseError(null)
    setSmartEraseStage(null)
    try {
      const { runErasePipeline } = await import('./application/smart-erase-run')
      const outcome = await runErasePipeline({
        decodedSource,
        file,
        state,
        factory,
        eraseType,
        eraseMode,
        modeOverride,
        serverLamaAvailable,
        serverMiganAvailable,
        onStage: setSmartEraseStage,
      })
      if (!outcome.ok) {
        // Same sign-in gate as generation: open the login modal instead of a
        // dead-end error toast.
        if (outcome.reason === 'needs-auth') {
          setShowAuthModal(true)
          return
        }
        showToast('选区为空：请先涂抹或框选水印', 'info')
        return
      }
      const { resultFile, provider, regions, clearedMask } = outcome
      // The pending marquees have served their purpose. Clear them from the
      // source document BEFORE switching, so undoing back to it does not
      // resurrect a stale "pending" frame over an already-erased region. If
      // the switch fails the source document is still current, so the finally
      // restores exactly what was removed.
      commitEdit((prev) => ({
        ...prev,
        annotations: (prev.annotations ?? []).filter((layer) => layer.type !== 'erase-ai'),
      }))
      let opened = false
      try {
        opened = await documentSwitcher.openDocument(resultFile, (decoded) => ({
          docId: createDraftId(),
          file: resultFile,
          state: createEditorState(decoded.width, decoded.height),
        }))
      } finally {
        if (!opened) {
          commitEdit((prev) => ({
            ...prev,
            annotations: [
              ...(prev.annotations ?? []).filter((layer) => !clearedMask.some((cleared) => cleared.id === layer.id)),
              ...clearedMask,
            ],
          }))
        }
      }
      if (opened) {
        showToast(`消除完成（${ERASE_ENGINE_LABELS[provider]}）：${regions} 个区域，掩膜外像素未改动`, 'success')
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      setSmartEraseError(message)
      showToast(`消除失败：${message}`, 'error')
    } finally {
      setIsSmartErasing(false)
      setSmartEraseStage(null)
    }
  }, [decodedSource, file, factory, documentSwitcher, showToast, commitEdit, eraseMode, serverLamaAvailable, serverMiganAvailable, isOneClickCleaning, isPreparingRegen])

  // Lossless metadata cleanup, shared by the standalone strip button and the
  // one-click watermark entry. Pristine files get pure container surgery
  // (pixels untouched, byte-identical image data); edited files re-export as
  // PNG, which drops metadata by construction.
  const buildCleanedFile = useCallback(async (): Promise<{ file: File; removed: string[] }> => {
    if (!file || !decodedSource || !currentState) throw new Error('没有打开的图片')
    const pristine = editorStatesEqual(createEditorState(decodedSource.width, decodedSource.height), currentState)
    if (pristine) {
      const { stripImageMetadata } = await import('./application/image-metadata-stripper')
      const output = await stripImageMetadata(file)
      const filename = `${file.name.replace(/\.[^/.]+$/, '')}_privacy_cleaned${extensionForMime(file.type)}`
      return { file: new File([output.blob], filename, { type: output.blob.type }), removed: output.removed }
    }
    const { exportEditor } = await import('./application/editor-renderer')
    const blob = await exportEditor(decodedSource, currentState, factory, 'image/png', 1)
    return {
      file: new File([blob], `${file.name.replace(/\.[^/.]+$/, '')}_privacy_cleaned.png`, { type: blob.type }),
      removed: ['EXIF/GPS/XMP/C2PA 源容器信息'],
    }
  }, [file, decodedSource, currentState, factory])

  const openCleanedDocument = useCallback(
    async (cleaned: { file: File; removed: string[] }): Promise<boolean> => {
      const opened = await documentSwitcher.openDocument(cleaned.file, (decoded) => ({
        docId: createDraftId(),
        file: cleaned.file,
        state: createEditorState(decoded.width, decoded.height),
      }))
      return Boolean(opened)
    },
    [documentSwitcher]
  )

  const handleStripMetadata = useCallback(async () => {
    if (!file || !decodedSource || !currentState) return
    setIsStrippingMetadata(true)
    try {
      const cleaned = await buildCleanedFile()
      const opened = await openCleanedDocument(cleaned)
      if (opened) {
        showToast(
          cleaned.removed.length
            ? `已清理容器信息：${cleaned.removed.join('、')}；像素未作算法修改`
            : '未发现可移除的容器元数据；图片像素未作修改',
          'success'
        )
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      showToast(`隐私信息清理失败：${message}`, 'error')
    } finally {
      setIsStrippingMetadata(false)
    }
  }, [file, decodedSource, currentState, buildCleanedFile, openCleanedDocument, showToast])

  const handleCheckProvenanceTarget = useCallback(
    async (target: 'current' | 'original') => {
      if (!file) return
      const startEpoch = docEpochRef.current
      setIsCheckingProvenance(true)
      setProvenanceError(null)
      try {
        let blob: Blob
        let filename = file.name
        if (target === 'original') {
          blob = file
        } else {
          if (!decodedSource || !currentState) return
          const exported = await exportImage('image/jpeg', 92)
          blob = exported.blob
          filename = exported.filename
        }
        const [{ checkProvenance, createProvenanceInput, describeProvenanceResult, isProvenanceDetected }] =
          await Promise.all([import('./infrastructure/provenance-client')])
        const input = createProvenanceInput(blob, filename)
        const result = await checkProvenance(input)
        if (docEpochRef.current !== startEpoch) return
        setProvenanceResultDetail(result)
        const detected = isProvenanceDetected(result)
        setProvenanceResult({ detected, note: describeProvenanceResult(result, { reencoded: target !== 'original' }) })
        showToast(
          detected ? '检出 AI / C2PA 隐形水印信号' : '未检出嵌入式 AI / C2PA 信号',
          detected ? 'info' : 'success'
        )
      } catch (err: unknown) {
        if (docEpochRef.current !== startEpoch) return
        console.error('Provenance check failed:', err)
        const msg = err instanceof Error ? err.message : '来源检测服务响应异常'
        setProvenanceError(msg)
        showToast(`检测失败: ${msg}`, 'error')
      } finally {
        if (docEpochRef.current === startEpoch) setIsCheckingProvenance(false)
      }
    },
    [file, decodedSource, currentState, exportImage, showToast]
  )

  // 智能一键去水印: scan the *original* bytes for provenance, then run the
  // lossless container cleanup. The pixel-level SynthID story is told honestly
  // either way — measured on synthid.com, nothing lossless clears it, so the
  // report points at the manual 换源重绘 instead of promising removal.
  const handleOneClickCleanWatermark = useCallback(async () => {
    if (!file) return
    if (isSmartErasing || isOneClickCleaning) {
      showToast('正在执行清理任务，请等待完成后再试', 'info')
      return
    }
    const startEpoch = docEpochRef.current
    setIsOneClickCleaning(true)
    setProvenanceError(null)
    try {
      let geminiSignal = false
      let scanFailed = false
      // One safe retry: the scan is a plain browser fetch across the edge, and
      // a transient connect failure must not downgrade the report to "unknown"
      // when a second attempt would answer. Same philosophy as the server's
      // connect-phase upstream retry (PR #43).
      let result: ProvenanceRouteResponse | null = null
      const { checkProvenance, createProvenanceInput } = await import('./infrastructure/provenance-client')
      for (let attempt = 0; attempt < 2 && !result; attempt += 1) {
        try {
          if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 1500))
          if (docEpochRef.current !== startEpoch) return
          result = await checkProvenance(createProvenanceInput(file, file.name))
        } catch (err: unknown) {
          console.error(`One-click provenance scan failed (attempt ${attempt + 1}):`, err)
          if (attempt === 1) scanFailed = true
        }
      }
      if (docEpochRef.current !== startEpoch) return
      if (result) {
        setProvenanceResultDetail(result)
        const upstreamSynthid = result.evidence.some((e) => e.signal === 'synthid' && e.outcome === 'detected')
        const declared = (result.selfDeclared ?? []).some((s) => /synthid|google generative ai/i.test(s.statement))
        geminiSignal = upstreamSynthid || declared
      }
      const cleaned = await buildCleanedFile()
      if (docEpochRef.current !== startEpoch) return
      const opened = await openCleanedDocument(cleaned)
      if (!opened) return
      const scanNote = scanFailed ? '来源检测不可用；' : ''
      if (geminiSignal) {
        showToast(
          `${scanNote}元数据层已无损清理。此图带像素级 SynthID（Google 生成）——像素水印无法无损去除，官方检测仍会命中；需要能过检测的版本请到「水印 → 测试」用换源重绘。`,
          'info'
        )
      } else if (scanFailed) {
        // Never claim "not detected" when the scan did not answer — say what
        // is known and where to get a real verdict.
        showToast(
          `${scanNote}已无损清理元数据层${cleaned.removed.length ? `（${cleaned.removed.join('、')}）` : ''}；像素级水印未能判定，请用「水印 → 测试」的检测原图确认`,
          'info'
        )
      } else {
        showToast(
          `已无损清理元数据层${cleaned.removed.length ? `（${cleaned.removed.join('、')}）` : ''}；未发现像素级 AI 水印信号，像素未作算法修改`,
          'success'
        )
      }
    } catch (err: unknown) {
      if (docEpochRef.current !== startEpoch) return
      const message = err instanceof Error ? err.message : String(err)
      showToast(`一键去水印失败：${message}`, 'error')
    } finally {
      setIsOneClickCleaning(false)
    }
  }, [file, isSmartErasing, isOneClickCleaning, buildCleanedFile, openCleanedDocument, showToast])

  // Restoring a local draft is a document switch, so it joins the undo tree:
  // the image that was open stays one undo away.
  const restoreLocalDraft = useCallback(
    async (local: LocalHistoryRecord) => {
      if (isSmartErasing || isOneClickCleaning) {
        showToast(isOneClickCleaning ? '正在执行一键去水印，请等待完成后再恢复草稿' : '正在执行智能清理，请等待完成后再恢复草稿', 'info')
        return
      }
      const alreadyListed = openImages.some((img) => img.rootId === local.id)
      if (!alreadyListed && openImages.length >= MAX_OPEN_IMAGES) {
        showToast(`工作集最多同时打开 ${MAX_OPEN_IMAGES} 张图片，请先在左侧列表移除部分图片`, 'info')
        return
      }
      const blob = local.originalBlob ?? (await getLocalHistory(local.id))?.originalBlob
      if (!blob) {
        showToast('恢复草稿失败：本地原图缓存已失效', 'error')
        return
      }
      const restoredFile = new File([blob], local.fileName, { type: local.mimeType })
      beginSwitchHint('open')
      let dims = { width: 0, height: 0 }
      const restored = await documentSwitcher.openStandaloneDocument(
        restoredFile,
        (decoded) => {
          setRootOriginal(local.id, decoded)
          dims = { width: decoded.width, height: decoded.height }
          return { docId: local.id, file: restoredFile, state: local.editorState }
        },
        'restore',
        () => switchActiveRoot(local.id),
      )
      if (!restored) {
        return
      }
      setOpenImages((prev) =>
        prev.some((img) => img.rootId === local.id)
          ? prev
          : [...prev, { rootId: local.id, name: local.fileName, size: local.fileSize, url: URL.createObjectURL(restoredFile), ...dims }]
      )
      setShowHistoryDrawer(false)
      showToast(`已恢复草稿：${local.title}`, 'success')
    },
    [documentSwitcher, showToast, setRootOriginal, switchActiveRoot, beginSwitchHint, openImages, isSmartErasing, isOneClickCleaning]
  )

  // Restore project from history item
  const handleRestoreUnifiedItem = useCallback(
    async (item: UnifiedHistoryItem) => {
      if (item.localItem) {
        await restoreLocalDraft(item.localItem)
        return
      }

      const cloud = item.cloudItem
      if (!cloud) return
      // The sync flow stores the local draft id as the cloud project id, so a
      // surviving local copy is found by id instead of guessing by file name.
      const match = localHistoryItems.find((l) => l.cloudId === cloud.id || l.id === cloud.id)
      if (!match) {
        showToast('该云端草稿的原图未缓存在当前浏览器中，请先在原设备使用或重新拖入原图', 'info')
        return
      }
      await restoreLocalDraft(match)
    },
    [localHistoryItems, restoreLocalDraft, showToast]
  )

  // Fast direct download from history drawer
  const handleExportUnifiedItem = useCallback(
    async (item: UnifiedHistoryItem) => {
      if (!item.localItem) {
        showToast('该草稿无本地图像源，请在原设备下载', 'info')
        return
      }
      setIsProcessing(true)
      let decoded: DecodedSource | null = null
      try {
        const blobSrc = item.localItem.originalBlob ?? (await getLocalHistory(item.localItem.id))?.originalBlob
        if (!blobSrc) {
          showToast('快速导出失败：本地原图缓存已失效', 'error')
          return
        }
        decoded = await decodeEditorSource(blobSrc)
        const { exportEditor } = await import('./application/editor-renderer')
        const blob = await exportEditor(decoded, item.localItem.editorState, factory, 'image/webp', 0.85)
        downloadBlob(blob, `${item.title}_exported.webp`)
        showToast(`已快速导出：${item.title}`, 'success')
      } catch (err) {
        console.error('Fast export failed:', err)
        showToast('快速导出失败', 'error')
      } finally {
        // Also releases the bitmap when the export itself failed.
        decoded?.close()
        setIsProcessing(false)
      }
    },
    [factory, showToast]
  )

  // Sync local item to user's cloud projects
  const handleSyncToCloud = useCallback(
    async (localItem: LocalHistoryRecord) => {
      if (!currentUser) {
        setShowAuthModal(true)
        showToast('请先登录账号以同步草稿至云端', 'info')
        return
      }

      try {
        const savedProject = await saveCloudProject({
          id: localItem.cloudId || localItem.id,
          title: localItem.title,
          original_filename: localItem.fileName,
          dimensions_width: localItem.width,
          dimensions_height: localItem.height,
          thumbnail_data: localItem.thumbnail,
          state_json: JSON.stringify(localItem.editorState),
        })

        if (savedProject) {
          const fullLocal = localItem.originalBlob ? { ...localItem, originalBlob: localItem.originalBlob } : await getLocalHistory(localItem.id)
          if (fullLocal) {
            const updated = await saveLocalHistory({
              ...fullLocal,
              isCloudSynced: true,
              cloudId: savedProject.id,
            })
            if (updated === null) {
              console.warn('Cloud sync succeeded but local linkage update failed')
            }
          }
          await refreshHistory()
          showToast(`已同步「${localItem.title}」至云端项目`, 'success')
        } else {
          showToast('同步至云端失败', 'error')
        }
      } catch (err) {
        console.error('Sync to cloud failed:', err)
        showToast('网络错误，同步失败', 'error')
      }
    },
    [currentUser, refreshHistory, showToast]
  )

  // Delete item from local or cloud
  const handleDeleteUnifiedItem = useCallback(
    async (item: UnifiedHistoryItem) => {
      try {
        if (item.localItem) {
          await deleteLocalHistory(item.localItem.id)
        }
        if (item.cloudItem) {
          await deleteCloudProject(item.cloudItem.id)
        }
        await refreshHistory()
        showToast(`已删除草稿「${item.title}」`, 'info')
      } catch (err) {
        console.error('Delete item failed:', err)
        showToast('删除失败', 'error')
      }
    },
    [refreshHistory, showToast]
  )

  // Clear all local drafts
  const handleClearAllLocal = useCallback(async () => {
    try {
      await clearAllLocalHistory()
      await refreshHistory()
      showToast('已清空全部本地历史草稿', 'success')
    } catch (err) {
      console.error('Clear history failed:', err)
      showToast('清空失败', 'error')
    }
  }, [refreshHistory, showToast])

  // Logout handler
  const handleLogout = useCallback(async () => {
    try {
      await logoutUser()
      setCurrentUser(null)
      setCloudProjects([])
      showToast('已退出登录，当前继续使用访客模式', 'info')
    } catch (err) {
      console.warn('Logout failed:', err)
    }
  }, [showToast])

  // Reference image for image-to-image: the canvas as the user sees it (crop,
  // rotation, colour, annotations) rather than the file that came in, capped at
  // the size the upload pipeline would keep anyway.
  const getCurrentReference = useCallback(async (): Promise<ReferenceSource | null> => {
    if (!decodedSource || !currentState) return null
    const { renderEditor } = await import('./application/editor-renderer')
    const rendered = renderEditor(decodedSource, currentState, factory, REFERENCE_MAX_EDGE)
    const canvas = rendered.canvas
    if (canvas.convertToBlob) {
      return { blob: canvas.convertToBlob({ type: 'image/png' }), mimeType: 'image/png' }
    }
    if (!canvas.toBlob) throw new Error('当前浏览器无法导出参考图')
    const toBlob = canvas.toBlob.bind(canvas)
    return {
      blob: new Promise<Blob>((resolve, reject) =>
        toBlob((blob) => (blob ? resolve(blob) : reject(new Error('参考图渲染失败'))), 'image/png')
      ),
      mimeType: 'image/png',
    }
  }, [decodedSource, currentState, factory])

  // 换源重绘 prefill: caption what the user is looking at (the edited canvas
  // when edits exist, the original otherwise), then open the generator with
  // the description seeded and no reference. The generation itself (and its
  // quota spend) stays a manual click in the modal — this handler only prepares.
  const handleOpenRegenerate = useCallback(async () => {
    if (!file) return
    if (isSmartErasing || isOneClickCleaning) {
      showToast('正在执行清理任务，请等待完成后再使用换源重绘', 'info')
      return
    }
    const startEpoch = docEpochRef.current
    setIsPreparingRegen(true)
    setRegenSeed(null)
    try {
      let caption: string | null = null
      try {
        // The edited canvas is the honest subject: a crop or recolour must not
        // come back in the regenerated image as the uncropped original.
        const ref = await getCurrentReference().catch(() => null)
        if (docEpochRef.current !== startEpoch) return
        const source: { blob: Promise<Blob>; mimeType: string } = ref ?? {
          blob: Promise.resolve(file),
          mimeType: file.type || 'image/png',
        }
        const prepared = await prepareReferenceImage(source)
        if (docEpochRef.current !== startEpoch) return
        const result = await captionImage({ image: { mimeType: prepared.mimeType, base64: prepared.base64 }, timeoutMs: 45_000 })
        if (docEpochRef.current !== startEpoch) return
        // Same sign-in gate as generate/caption inside the modal: hand the
        // anonymous visitor to the login modal instead of opening the gen
        // surface just to dead-end there.
        if (result.needsAuth) {
          setShowAuthModal(true)
          return
        }
        if (result.ok && result.data?.caption) caption = result.data.caption
        else showToast(`自动描述失败：${result.message ?? '未知原因'}；可手动描述画面后生成`, 'info')
      } catch (err: unknown) {
        if (docEpochRef.current !== startEpoch) return
        console.error('Caption prefill failed:', err)
        showToast('自动描述失败；可手动描述画面后生成', 'info')
      }
      if (docEpochRef.current !== startEpoch) return
      if (caption) {
        setRegenSeed({ prompt: caption, nonce: Date.now() })
        showToast('已根据当前画面生成描述。生成的是不带参考图的新图——可过官方检测，但画面是重绘而非原图。', 'info')
      }
      setShowImageGenModal(true)
    } finally {
      setIsPreparingRegen(false)
    }
  }, [file, isSmartErasing, isOneClickCleaning, getCurrentReference, showToast])

  // Total local cache size bytes
  const totalStorageBytes = useMemo(() => {
    return localHistoryItems.reduce((acc, cur) => {
      // Thumbnails are base64 data URLs: 4 characters carry 3 bytes.
      const thumbnailBytes = cur.thumbnail ? Math.round((cur.thumbnail.length * 3) / 4) : 0
      return acc + (cur.fileSize || 0) + thumbnailBytes
    }, 0)
  }, [localHistoryItems])

  const isOverlayOpen =
    showCommandPalette ||
    showShortcuts ||
    showSettingsDrawer ||
    showMobileSheet ||
    showHistoryDrawer ||
    showImageGenModal ||
    showVideoGenModal ||
    showAuthModal ||
    showProfileModal

  const closeTopOverlay = useCallback((): boolean => {
    if (showCommandPalette) {
      setShowCommandPalette(false)
      return true
    }
    if (showShortcuts) {
      setShowShortcuts(false)
      return true
    }
    if (showSettingsDrawer) {
      setShowSettingsDrawer(false)
      return true
    }
    if (showMobileSheet) {
      setShowMobileSheet(false)
      return true
    }
    if (showAuthModal) {
      setShowAuthModal(false)
      return true
    }
    if (showProfileModal) {
      setShowProfileModal(false)
      return true
    }
    if (showImageGenModal) {
      setShowImageGenModal(false)
      setRegenSeed(null)
      return true
    }
    if (showVideoGenModal) {
      setShowVideoGenModal(false)
      return true
    }
    if (showHistoryDrawer) {
      setShowHistoryDrawer(false)
      return true
    }
    return false
  }, [
    showAuthModal,
    showCommandPalette,
    showHistoryDrawer,
    showImageGenModal,
    showMobileSheet,
    showProfileModal,
    showSettingsDrawer,
    showShortcuts,
    showVideoGenModal,
  ])

  const handleToggleHistory = useCallback(() => {
    flushPendingPersist()
    setShowHistoryDrawer((v) => !v)
  }, [flushPendingPersist])

  useStudioShortcuts({
    hasFile: Boolean(file),
    isOverlayOpen,
    gestureActiveRef: editorGestureRef,
    onOpenCommandPalette: () => setShowCommandPalette((v) => !v),
    onOpenShortcuts: () => setShowShortcuts((v) => !v),
    onCloseTopOverlay: closeTopOverlay,
    onClearTool: () => setActiveTool('none'),
    onSelectTool: (tool) => setActiveTool((prev) => (prev === tool ? 'none' : tool)),
    onUndo: handleUndo,
    onRedo: handleRedo,
    onCopy: () => void handleCopyToClipboard(),
    onExport: () => void handleQuickExport(),
    onToggleHistory: handleToggleHistory,
    onCompareStart: () => setIsComparingOriginal(true),
    onCompareEnd: () => setIsComparingOriginal(false),
  })

  // Global Paste listener (Cmd/Ctrl+V) — skipped when any overlay or editable control holds focus
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      if (isOverlayOpen || isEditableTarget(e.target as HTMLElement | null)) {
        return
      }
      if (e.clipboardData && e.clipboardData.files && e.clipboardData.files.length > 0) {
        const pasted = e.clipboardData.files[0]
        if (pasted.type.startsWith('image/')) {
          e.preventDefault()
          void loadFile(pasted)
        }
      }
    }
    window.addEventListener('paste', handlePaste)
    return () => window.removeEventListener('paste', handlePaste)
  }, [isOverlayOpen, loadFile])

  const isMac = isMacPlatform()
  const totalHistoryCount =
    localHistoryItems.length +
    cloudProjects.filter((c) => !localHistoryItems.some((l) => l.id === c.id || l.cloudId === c.id)).length

  const commandItems = useMemo<CommandItem[]>(() => {
    const modZ = formatModKey('Z', isMac)
    const modS = formatModKey('S', isMac)
    const modC = formatModKey('C', isMac)
    const items: CommandItem[] = [
      { id: 'open-file', label: '打开本地图片', hint: '导入图片或拖拽到工作台', icon: 'upload', group: '文件与视图' },
      {
        id: 'history',
        label: '历史草稿抽屉',
        hint: '管理本地与云端项目',
        icon: 'clock',
        group: '工作区',
        shortcut: 'H',
      },
      {
        id: 'shortcuts',
        label: '快捷键速查',
        hint: '查看全部键盘快捷键',
        icon: 'keyboard',
        group: '工作区',
        shortcut: '?',
      },
      {
        id: 'theme-light',
        label: '切换到白天主题（日光画室）',
        hint: resolvedTheme === 'light' ? '当前正在使用 · 温暖明亮画室浅色' : '切换到温暖明亮的日光画室浅色界面',
        icon: 'sun',
        group: '外观主题',
      },
      {
        id: 'theme-dark',
        label: '切换到夜晚主题（深空暗房）',
        hint: resolvedTheme === 'dark' ? '当前正在使用 · 高对比沉静暗房深色' : '切换到高对比沉静的深空暗房界面',
        icon: 'moon',
        group: '外观主题',
      },
      {
        id: 'theme-auto',
        label: '自动按昼夜时段切换',
        hint: themePreference === 'auto' ? '已启用（07:00–19:00 白天，其余夜晚）' : '按昼夜时段自动切换 (07:00–19:00 白天)',
        icon: 'monitor',
        group: '外观主题',
      },
      {
        id: 'settings',
        label: '外观与背景设置',
        hint: `当前背景：${getBackdropPresetMeta(backdrop).label}`,
        icon: 'settings',
        group: '外观主题',
      },
      ...BACKDROP_PRESETS.map((preset) => ({
        id: `backdrop-${preset.id}`,
        label: `背景：${preset.label}`,
        hint: backdrop === preset.id ? '当前正在使用' : preset.description,
        icon: 'sparkles' as const,
        group: '外观主题',
      })),
    ]

    if (imagegenEnabled) {
      items.push({ id: 'ai-image', label: 'AI 文生图 / 图生图', hint: '使用云端图像模型生成或重绘', icon: 'sparkles', group: 'AI 创作' })
    }
    if (videogenEnabled) {
      items.push({ id: 'ai-video', label: 'AI 视频生成', hint: '基于提示词生成短视频', icon: 'film', group: 'AI 创作' })
    }

    if (file && decodedSource && currentState) {
      items.push(
        { id: 'tool-crop', label: '裁剪与旋转', hint: '比例裁剪、旋转与翻转', icon: 'crop', group: '编辑工具', shortcut: 'C' },
        { id: 'tool-markup', label: '画笔与几何标注', hint: '画笔、箭头与选框', icon: 'brush', group: '编辑工具', shortcut: 'B' },
        { id: 'tool-mosaic', label: '马赛克与模糊遮挡', hint: '像素化或毛玻璃抹除敏感信息', icon: 'mosaic', group: '编辑工具', shortcut: 'M' },
        { id: 'tool-text', label: '文字贴图', hint: '添加气泡或纯文本标注', icon: 'type', group: '编辑工具', shortcut: 'T' },
        { id: 'tool-adjust', label: '滤镜调色', hint: '曝光、对比度、饱和度与胶片预设', icon: 'sliders', group: '编辑工具', shortcut: 'F' },
        { id: 'tool-watermark', label: '水印与智能去水印', hint: '全图防盗水印、AI 局部擦除与溯源检测', icon: 'shield-check', group: '编辑工具', shortcut: 'W' },
        { id: 'tool-compress', label: '压缩与格式转换', hint: '体积预估、WebP/PNG/AVIF 输出与 EXIF 剥离', icon: 'compress', group: '编辑工具', shortcut: 'O' },
        { id: 'clean-watermark', label: '一键清隐形元数据与溯源', hint: '无损剥离 EXIF/XMP/C2PA 隐形信息', icon: 'shield-check', group: 'AI 创作' },
        { id: 'undo', label: '撤销上一步', icon: 'undo', group: '编辑历史', shortcut: modZ },
        { id: 'redo', label: '重做', icon: 'redo', group: '编辑历史', shortcut: isMac ? '⌘⇧Z' : 'Ctrl+Shift+Z' },
        { id: 'revert', label: '重置全部修改与视口', icon: 'refresh', group: '编辑历史' },
        { id: 'copy', label: '复制当前画面到剪贴板', icon: 'clipboard', group: '导出与分享', shortcut: modC },
        { id: 'export', label: '导出当前格式图片', icon: 'download', group: '导出与分享', shortcut: modS },
      )
    }

    if (currentUser) {
      items.push({ id: 'profile', label: '个人中心与账号配额', icon: 'user', group: '账号' })
    } else {
      items.push({ id: 'auth', label: '登录 / 注册账号', hint: '同步云端草稿与 AI 生图配额', icon: 'user', group: '账号' })
    }

    return items
  }, [backdrop, currentState, currentUser, decodedSource, file, imagegenEnabled, isMac, resolvedTheme, themePreference, videogenEnabled])

  const handleCommandSelect = useCallback(
    (item: CommandItem) => {
      if (item.id.startsWith('backdrop-')) {
        const nextBackdrop = normalizeBackdropPreset(item.id.slice('backdrop-'.length))
        setBackdrop(nextBackdrop)
        showToast(`已切换启动页背景：${getBackdropPresetMeta(nextBackdrop).label}`, 'success')
        return
      }
      switch (item.id) {
        case 'open-file':
          fileInputRef.current?.click()
          break
        case 'history':
          flushPendingPersist()
          setShowHistoryDrawer(true)
          break
        case 'shortcuts':
          setShowShortcuts(true)
          break
        case 'theme-light':
          setThemePreference('light')
          break
        case 'theme-dark':
          setThemePreference('dark')
          break
        case 'theme-auto':
          setThemePreference('auto')
          break
        case 'settings':
          setShowSettingsDrawer(true)
          break
        case 'ai-image':
          setShowImageGenModal(true)
          break
        case 'ai-video':
          setShowVideoGenModal(true)
          break
        case 'tool-crop':
          setActiveTool((prev) => (prev === 'crop' ? 'none' : 'crop'))
          break
        case 'tool-markup':
          setActiveTool((prev) => (prev === 'markup' ? 'none' : 'markup'))
          break
        case 'tool-mosaic':
          setActiveTool((prev) => (prev === 'mosaic' ? 'none' : 'mosaic'))
          break
        case 'tool-text':
          setActiveTool((prev) => (prev === 'text' ? 'none' : 'text'))
          break
        case 'tool-adjust':
          setActiveTool((prev) => (prev === 'adjust' ? 'none' : 'adjust'))
          break
        case 'tool-watermark':
          setActiveTool((prev) => (prev === 'watermark' ? 'none' : 'watermark'))
          break
        case 'tool-compress':
          setActiveTool((prev) => (prev === 'compress' ? 'none' : 'compress'))
          break
        case 'clean-watermark':
          void handleOneClickCleanWatermark()
          break
        case 'undo':
          handleUndo()
          break
        case 'redo':
          handleRedo()
          break
        case 'revert':
          handleRevert()
          break
        case 'copy':
          void handleCopyToClipboard()
          break
        case 'export':
          void handleQuickExport()
          break
        case 'profile':
          setShowProfileModal(true)
          break
        case 'auth':
          setShowAuthModal(true)
          break
      }
    },
    [
      flushPendingPersist,
      handleCopyToClipboard,
      handleOneClickCleanWatermark,
      handleQuickExport,
      handleRedo,
      handleRevert,
      handleUndo,
      setBackdrop,
      setThemePreference,
      showToast,
      themePreference,
    ],
  )

  const shortcutGroups = useMemo<ShortcutGroup[]>(
    () => [
      {
        id: 'global',
        label: '全局与工作区',
        items: [
          { keys: modKeyCaps('K', isMac), label: '打开命令面板' },
          { keys: ['?'], label: '显示快捷键速查' },
          { keys: ['H'], label: '切换历史草稿抽屉' },
          { keys: modKeyCaps('V', isMac), label: '直接粘贴剪贴板图片' },
          { keys: ['Esc'], label: '关闭浮层或退出当前工具' },
        ],
      },
      {
        id: 'tools',
        label: '编辑工具切换',
        items: [
          { keys: ['C'], label: '裁剪与旋转' },
          { keys: ['B'], label: '标注与画笔' },
          { keys: ['M'], label: '马赛克与模糊' },
          { keys: ['T'], label: '文字贴图' },
          { keys: ['F'], label: '滤镜调色' },
          { keys: ['W'], label: '水印与智能去水印' },
          { keys: ['O'], label: '压缩与格式转换' },
        ],
      },
      {
        id: 'canvas',
        label: '画布与导出',
        items: [
          { keys: modKeyCaps('Z', isMac), label: '撤销' },
          { keys: isMac ? ['⌘', '⇧', 'Z'] : ['Ctrl', 'Shift', 'Z'], label: '重做' },
          { keys: ['\\'], label: '按住对比原图' },
          { keys: modKeyCaps('C', isMac), label: '复制当前画面到剪贴板' },
          { keys: modKeyCaps('S', isMac), label: '导出当前格式图片' },
        ],
      },
    ],
    [isMac],
  )

  const mobileActions = useMemo<ActionSheetAction[]>(() => {
    const list: ActionSheetAction[] = [
      {
        id: 'history',
        label: '历史草稿抽屉',
        hint: `${totalHistoryCount} 个本地/云端草稿`,
        icon: 'clock',
      },
      {
        id: 'theme-cycle',
        label: resolvedTheme === 'dark' ? '切换到白天主题（日光画室）' : '切换到夜晚主题（深空暗房）',
        hint: `当前：${
          themePreference === 'auto'
            ? resolvedTheme === 'dark'
              ? '自动 · 夜晚暗房'
              : '自动 · 白天画室'
            : resolvedTheme === 'dark'
            ? '夜晚暗房'
            : '白天画室'
        }`,
        icon: resolvedTheme === 'dark' ? 'sun' : 'moon',
      },
      ...(themePreference !== 'auto'
        ? [
            {
              id: 'theme-auto',
              label: '恢复自动昼夜切换',
              hint: '07:00–19:00 白天，其余夜晚',
              icon: 'monitor' as const,
            },
          ]
        : []),
      { id: 'command', label: '打开命令面板', icon: 'search' },
      {
        id: 'settings',
        label: '外观与背景设置',
        hint: `当前背景：${getBackdropPresetMeta(backdrop).label}`,
        icon: 'settings',
      },
      { id: 'shortcuts', label: '快捷键速查', icon: 'keyboard' },
    ]
    if (file && decodedSource) {
      if (imagegenEnabled) list.push({ id: 'ai-image', label: 'AI 文生图 / 图生图', icon: 'sparkles' })
      if (videogenEnabled) list.push({ id: 'ai-video', label: 'AI 视频生成', icon: 'film' })
      list.push({ id: 'clean-watermark', label: '一键清隐形元数据与溯源', icon: 'shield-check' })
      list.push({ id: 'replace', label: '更换或打开新图片', icon: 'image' })
      list.push({ id: 'revert', label: '还原全部编辑与视口', icon: 'refresh', tone: 'danger' })
    }
    if (currentUser) {
      list.push({ id: 'profile', label: '个人中心', hint: currentUser.nickname || currentUser.username, icon: 'user' })
    } else {
      list.push({ id: 'auth', label: '登录 / 注册账号', icon: 'user' })
    }
    return list
  }, [backdrop, currentUser, decodedSource, file, imagegenEnabled, resolvedTheme, themePreference, totalHistoryCount, videogenEnabled])

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[var(--canvas-bg)] text-zinc-900 dark:text-zinc-100 select-none transition-colors">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files?.[0]
          e.target.value = ''
          if (picked) {
            void loadFile(picked)
          }
        }}
      />

      {/* Unified Floating Top Studio Capsule Bar */}
      <StudioTopBar
        hasImage={Boolean(file && decodedSource && currentState)}
        fileName={file?.name}
        fileSize={file?.size}
        dimensions={decodedSource ? { width: decodedSource.width, height: decodedSource.height } : undefined}
        zoomPercent={Math.round(zoomScale * 100)}
        canUndo={canUndoSession(session)}
        canRedo={canRedoSession(session)}
        canReset={
          canUndoSession(session) ||
          Boolean(session.draft) ||
          (decodedSource
            ? isViewportOffFit(panOffset, zoomScale, computeFitScale(decodedSource, viewportSize()))
            : false)
        }
        isComparingOriginal={isComparingOriginal}
        isProcessing={isProcessing}
        isOneClickCleaning={isOneClickCleaning}
        serverMiganWarm={serverMiganAvailable}
        user={currentUser}
        historyCount={totalHistoryCount}
        themeMode={themePreference}
        resolvedTheme={resolvedTheme}
        onThemeChange={onThemeChange}
        onOpenCommandPalette={() => setShowCommandPalette(true)}
        onOpenShortcuts={() => setShowShortcuts(true)}
        onOpenSettings={() => setShowSettingsDrawer(true)}
        onOpenHistory={() => {
          flushPendingPersist()
          setShowHistoryDrawer(true)
        }}
        onOpenAuth={() => setShowAuthModal(true)}
        onOpenProfile={() => setShowProfileModal(true)}
        onLogout={() => void handleLogout()}
        onOpenMobileSheet={() => setShowMobileSheet(true)}
        onOpenImageGen={imagegenEnabled ? () => setShowImageGenModal(true) : undefined}
        onOpenVideoGen={videogenEnabled ? () => setShowVideoGenModal(true) : undefined}
        onOneClickCleanWatermark={file ? () => void handleOneClickCleanWatermark() : undefined}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onRevert={handleRevert}
        onZoomIn={() => setZoomScale((s) => clampZoom(s * 1.25))}
        onZoomOut={() => setZoomScale((s) => clampZoom(s * 0.8))}
        onZoomTo={(percent) => setZoomScale(clampZoom(percent / 100))}
        onZoomReset={() => {
          if (isNearActualSize(zoomScale)) {
            frameToFit()
          } else {
            setZoomScale(MAX_FIT_SCALE)
            setPanOffset({ x: 0, y: 0 })
          }
        }}
        onCompareStart={() => setIsComparingOriginal(true)}
        onCompareEnd={() => setIsComparingOriginal(false)}
        onReplaceImage={() => fileInputRef.current?.click()}
        onQuickExport={() => void handleQuickExport()}
        onExportFormat={(mime) => void handleExportFormat(mime)}
        onCopyToClipboard={() => void handleCopyToClipboard()}
      />

      {file && decodedSource && currentState ? (
        <Suspense
          fallback={
            <div className="w-full h-full flex items-center justify-center bg-[var(--canvas-bg)]">
              <div
                className="w-6 h-6 rounded-full border-2 border-emerald-500/30 border-t-emerald-500 animate-spin"
                aria-label="正在加载工作台"
              />
            </div>
          }
        >

          <ImageListPanel
            images={openImages}
            activeRootId={activeRootId}
            disabled={isSmartErasing}
            onSelect={handleSelectImage}
            onClose={handleCloseImage}
          />

          {/* Master Spatial Canvas Viewport */}
          <main className="w-full h-full">
            <CanvasViewport
              gestureActiveRef={editorGestureRef}
              source={decodedSource}
              docKey={activeRootId}
              switchHint={switchHint}
              compareSource={resolveCompareSource(decodedSource, rootOriginalMap.current, activeRootIdRef.current)}
              state={currentState}
              activeTool={activeTool}
              markupMode={markupMode}
              markupColor={markupColor}
              markupWidth={markupWidth}
              mosaicType={mosaicType}
              mosaicBlockSize={mosaicBlockSize}
              mosaicShape={mosaicShape}
              mosaicBrushSize={mosaicBrushSize}
              textStyle={textStyle}
              textColor={textColor}
              textSize={textSize}
              isComparingOriginal={isComparingOriginal}
              zoomScale={zoomScale}
              panOffset={panOffset}
              onZoomChange={setZoomScale}
              onPanChange={setPanOffset}
              onFitViewport={frameToFit}
              onCropChange={handleCropChange}
              onCommitDraft={handleCommitDraft}
              onCancelDraft={handleCancelDraft}
              onAddAnnotation={addAnnotation}
              eraseMaskShape={eraseMaskShape}
              eraseBrushSize={eraseBrushSize}
              eraseDrawingEnabled={activeTool === 'watermark' && watermarkTab === 'erase'}
              watermarkDragEnabled={activeTool === 'watermark' && watermarkTab === 'add'}
              selectedWatermarkId={effectiveSelectedWatermarkId}
              onSelectWatermark={setSelectedWatermarkId}
              onMoveWatermark={handleMoveWatermark}
              onDeleteWatermark={handleDeleteWatermark}
              isSmartErasing={isSmartErasing}
            />
          </main>

          {/* Bottom Liquid Glass Capsule Dock */}
          <BottomDock
            activeTool={activeTool}
            onToolSelect={setActiveTool}
            crop={{
              ratio: cropRatio,
              onRatioSelect: handleRatioSelect,
              onRotate90: handleRotate90,
              onFlipH: handleFlipH,
              onFlipV: handleFlipV,
              onResetCrop: handleResetCrop,
            }}
            markup={{
              mode: markupMode,
              color: markupColor,
              width: markupWidth,
              onModeSelect: setMarkupMode,
              onColorSelect: setMarkupColor,
              onWidthSelect: setMarkupWidth,
            }}
            mosaic={{
              type: mosaicType,
              blockSize: mosaicBlockSize,
              shape: mosaicShape,
              brushSize: mosaicBrushSize,
              onTypeSelect: setMosaicType,
              onBlockSizeSelect: setMosaicBlockSize,
              onShapeSelect: setMosaicShape,
              onBrushSizeSelect: setMosaicBrushSize,
            }}
            text={{
              style: textStyle,
              color: textColor,
              size: textSize,
              onStyleSelect: setTextStyle,
              onColorSelect: setTextColor,
              onSizeSelect: setTextSize,
            }}
            adjust={{
              adjustments: currentState.adjustments,
              onChange: handleAdjustmentsChange,
              onCommit: handleCommitDraft,
              onReset: handleAdjustmentsReset,
            }}
            watermark={{
              onAddWatermark: handleAddWatermark,
              watermarks: watermarkLayers,
              selectedWatermarkId: effectiveSelectedWatermarkId,
              onSelectWatermark: setSelectedWatermarkId,
              onUpdateWatermark: handleUpdateWatermark,
              onCommitWatermark: handleCommitDraft,
              onDeleteWatermark: handleDeleteWatermark,
              onAddEraseRegion: handleAddEraseRegion,
              onCheckProvenance: handleCheckProvenanceTarget,
              onStripMetadata: () => void handleStripMetadata(),
              isStrippingMetadata,
              isCheckingProvenance,
              onOpenRegenerate: imagegenEnabled && imagegenCaptionEnabled ? () => void handleOpenRegenerate() : undefined,
              isPreparingRegen,
              provenanceResultDetail,
              provenanceError,
              hasEraseAiRegions,
              onRunErase: (type) => void handleRunErase(type),
              isSmartErasing,
              smartEraseStage,
              smartEraseError,
              eraseMaskShape,
              eraseBrushSize,
              eraseMode,
              serverLamaAvailable,
              onEraseMaskShapeSelect: setEraseMaskShape,
              onEraseBrushSizeSelect: setEraseBrushSize,
              onEraseModeSelect: setEraseMode,
              onClearEraseRegions: handleClearEraseRegions,
              activeTab: watermarkTab,
              onTabChange: setWatermarkTab,
            }}
            compress={{
              outputMime,
              quality,
              estimatedBytes,
              originalBytes: file.size,
              stripMetadata,
              isCheckingProvenance,
              provenanceResult,
              onMimeSelect: setOutputMime,
              onQualityChange: setQuality,
              onToggleStripMetadata: () => setStripMetadata((v) => !v),
              onCheckProvenance: handleCheckProvenance,
            }}
          />
        </Suspense>
      ) : (
        /* Empty State Dropzone with Recent Items shelf */
        <EmptyDropzone
          theme={resolvedTheme}
          backdrop={backdrop}
          onFileSelect={loadFile}
          error={errorMessage}
          onOpenImageGen={imagegenEnabled ? () => setShowImageGenModal(true) : undefined}
          onOpenVideoGen={videogenEnabled ? () => setShowVideoGenModal(true) : undefined}
          recentItems={localHistoryItems.map((item) => ({
            id: item.id,
            title: item.title,
            thumbnail: item.thumbnail,
            dimensions: { width: item.width, height: item.height },
            updatedAt: item.updatedAt,
          }))}
          onSelectRecent={(id) => {
            const item = localHistoryItems.find((x) => x.id === id)
            if (item) {
              void handleRestoreUnifiedItem({
                id: item.id,
                source: 'local',
                title: item.title,
                fileName: item.fileName,
                fileSize: item.fileSize,
                dimensions: { width: item.width, height: item.height },
                thumbnail: item.thumbnail,
                updatedAt: item.updatedAt,
                localItem: item,
              })
            }
          }}
          onViewAllHistory={() => setShowHistoryDrawer(true)}
        />
      )}

      {/* Slide-over History Drawer */}
      <LazyMount open={showHistoryDrawer}>
        <HistoryDrawer
          isOpen={showHistoryDrawer}
          user={currentUser}
          localItems={localHistoryItems}
          cloudItems={cloudProjects}
          storageBytes={totalStorageBytes}
          onClose={() => setShowHistoryDrawer(false)}
          onRestoreItem={(item) => void handleRestoreUnifiedItem(item)}
          onExportItem={(item) => void handleExportUnifiedItem(item)}
          onSyncToCloud={(item) => void handleSyncToCloud(item)}
          onDeleteItem={(item) => void handleDeleteUnifiedItem(item)}
          onClearAllLocal={() => void handleClearAllLocal()}
          onOpenAuth={() => {
            flushPendingPersist()
            setShowHistoryDrawer(false)
            setShowAuthModal(true)
          }}
        />
      </LazyMount>

      {/* AI Image Generation Modal */}
      <LazyMount open={showImageGenModal}>
        <ImageGenModal
          isOpen={showImageGenModal}
          onClose={() => {
            setShowImageGenModal(false)
            setRegenSeed(null)
          }}
          currentImage={file}
          getCurrentReference={getCurrentReference}
          initialPrompt={regenSeed}
          onGenerated={(files, outcome) => {
            setShowImageGenModal(false)
            // A 换源重绘 seed must not survive its own session: otherwise the
            // next *plain* open would silently overwrite the user's prompt with
            // the stale caption and clear their reference again.
            setRegenSeed(null)
            void (async () => {
              // Each opened image pushes the previous one into the undo tree,
              // so a multi-image batch stays fully walkable; when starting from
              // an empty workspace, bootstrap a standalone root for openImages
              // and 原图对比 first.
              for (const genFile of files) {
                if (!activeRootIdRef.current) {
                  const rootId = createDraftId()
                  beginSwitchHint('open')
                  let dims = { width: 0, height: 0 }
                  const opened = await documentSwitcher.openStandaloneDocument(
                    genFile,
                    (decoded) => {
                      setRootOriginal(rootId, decoded)
                      dims = { width: decoded.width, height: decoded.height }
                      return {
                        docId: rootId,
                        file: genFile,
                        state: createEditorState(decoded.width, decoded.height),
                      }
                    },
                    'load',
                    () => switchActiveRoot(rootId),
                  )
                  if (opened) {
                    setOpenImages((prev) => [
                      ...prev,
                      { rootId, name: genFile.name, size: genFile.size, url: URL.createObjectURL(genFile), ...dims },
                    ])
                  }
                } else {
                  await documentSwitcher.openDocument(genFile, (decoded) => ({
                    docId: createDraftId(),
                    file: genFile,
                    state: createEditorState(decoded.width, decoded.height),
                  }))
                }
              }
              showToast(describeImageGenOutcome(outcome, files.length), outcome.failed > 0 ? 'info' : 'success')
            })()
          }}
          onNeedAuth={() => setShowAuthModal(true)}
        />
      </LazyMount>

      {/* AI Video Generation Modal: results play in place, never in the workspace */}
      <LazyMount open={showVideoGenModal}>
        <VideoGenModal isOpen={showVideoGenModal} onClose={() => setShowVideoGenModal(false)} onNeedAuth={() => setShowAuthModal(true)} />
      </LazyMount>

      {/* Auth Modal (Login / Register) */}
      <LazyMount open={showAuthModal}>
        <AuthModal
          isOpen={showAuthModal}
          onClose={() => setShowAuthModal(false)}
          onSuccess={(user) => {
            // refreshHistory is owned by the effect watching currentUser; calling
            // it here would run a stale closure and duplicate the refresh.
            setCurrentUser(user)
            showToast(`欢迎回来，${user.nickname || user.username}！`, 'success')
          }}
        />
      </LazyMount>

      {/* Profile Modal */}
      <LazyMount open={showProfileModal}>
        <ProfileModal
          isOpen={showProfileModal}
          user={currentUser}
          localHistoryCount={localHistoryItems.length}
          cloudProjectsCount={cloudProjects.length}
          onClose={() => setShowProfileModal(false)}
          onUserUpdated={(updated) => {
            setCurrentUser(updated)
            showToast('个人资料已保存', 'success')
          }}
          onLogout={() => {
            void handleLogout()
            setShowProfileModal(false)
          }}
        />
      </LazyMount>

      {/* Appearance & Backdrop Settings Drawer */}
      <LazyMount open={showSettingsDrawer}>
        <StudioSettingsDrawer
          isOpen={showSettingsDrawer}
          onClose={() => setShowSettingsDrawer(false)}
          themePreference={themePreference}
          resolvedTheme={resolvedTheme}
          onThemeChange={onThemeChange}
          backdrop={backdrop}
          onBackdropChange={setBackdrop}
          hasImage={Boolean(file && decodedSource && currentState)}
          outputMime={outputMime}
          onOutputMimeChange={setOutputMime}
          stripMetadata={stripMetadata}
          onToggleStripMetadata={setStripMetadata}
        />
      </LazyMount>

      {/* Root Overlays (always outside LiquidGlass backdrops, mounted lazily on first open) */}
      <LazyMount open={showCommandPalette}>
        <CommandPalette
          items={commandItems}
          isOpen={showCommandPalette}
          onClose={() => setShowCommandPalette(false)}
          onSelect={handleCommandSelect}
        />
      </LazyMount>

      <LazyMount open={showShortcuts}>
        <ShortcutsOverlay
          isOpen={showShortcuts}
          groups={shortcutGroups}
          onClose={() => setShowShortcuts(false)}
        />
      </LazyMount>

      <LazyMount open={showMobileSheet}>
        <ActionSheet
          open={showMobileSheet}
          title="工作台快捷菜单"
          description={file ? `${file.name}` : '浏览器本地像素级图像处理'}
          actions={mobileActions}
          onAction={(id) => {
            setShowMobileSheet(false)
            if (id === 'history') {
              flushPendingPersist()
              setShowHistoryDrawer(true)
            } else if (id === 'theme-cycle') {
              toggleDayNight()
            } else if (id === 'theme-auto') {
              setThemePreference('auto')
            } else if (id === 'command') {
              setShowCommandPalette(true)
            } else if (id === 'settings') {
              setShowSettingsDrawer(true)
            } else if (id === 'shortcuts') {
              setShowShortcuts(true)
            } else if (id === 'ai-image') {
              setShowImageGenModal(true)
            } else if (id === 'ai-video') {
              setShowVideoGenModal(true)
            } else if (id === 'clean-watermark') {
              void handleOneClickCleanWatermark()
            } else if (id === 'replace') {
              fileInputRef.current?.click()
            } else if (id === 'revert') {
              handleRevert()
            } else if (id === 'profile') {
              setShowProfileModal(true)
            } else if (id === 'auth') {
              setShowAuthModal(true)
            }
          }}
          onCancel={() => setShowMobileSheet(false)}
        />
      </LazyMount>

      {/* Toast Notification Stack (#21) */}
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  )
}
