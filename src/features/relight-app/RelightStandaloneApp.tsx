import * as React from 'react'
import {
  AlertTriangle,
  ArrowLeftRight,
  ChevronDown,
  Clock,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  ImagePlus,
  LayoutGrid,
  Loader2,
  Moon,
  Share2,
  SlidersHorizontal,
  Sun,
  User,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { defaultRelightSettings, relightOptions, relightPresets } from '../../../shared/relight.js'
import type { RelightResolution, RelightSettings } from '../../../shared/relight.js'
import {
  canShareFile,
  exportRelightImage,
  isIOSDevice,
  prepareSyncRelightExport,
} from '@/features/ai-generator/relight-export'
import { BeforeAfterSlider } from './BeforeAfterSlider'
import {
  RelightAccountView,
  type RelightAccountUser,
  type RelightSiteConfig,
} from './RelightAccountView'
import { RelightHistoryView, type RelightHistoryItem } from './RelightHistoryView'
import { getPresetDefaultSamples, resolvePresetSamples } from './relight-sample-art'
import {
  areHeroSamplesEqual,
  areRelightUsersEqual,
  areSiteConfigsEqual,
  stabilizeHistoryItems,
} from './relight-session-stability'
import './relight-app.css'

interface PresetShowcase {
  id: string
  label: string
  description: string
  hasCustomBefore: boolean
  hasCustomAfter: boolean
  beforeUrl: string
  afterUrl: string
}

interface SourcePhoto {
  data: string
  name: string
}

interface RelightOutput {
  image: string
  source: SourcePhoto
  model: string
  format?: string
  warning?: string
}

type Stage = 'picker' | 'editor' | 'history' | 'account'
type StudioSheetTab = 'preset' | 'main' | 'detail' | 'notes'
type ResolutionChoice = 'auto' | Exclude<RelightResolution, '1K'>

const ALL_RESOLUTIONS: { id: ResolutionChoice; label: string }[] = [
  { id: 'auto', label: 'Otomatis' },
  { id: '2K', label: '2K' },
  { id: '4K', label: '4K' },
]

const DEFAULT_SITE_CONFIG: RelightSiteConfig = {
  studioTitle: 'Relight Studio',
  studioSubtitle: 'by siBluudz',
  loginHeadline: 'Pencahayaan studio presisi untuk potret dan produk',
  announcement: '',
  supportUrl: '',
  supportLabel: 'Hubungi Admin',
  defaultResolution: 'auto',
  allow4k: true,
  allowSelfPasswordChange: true,
  maintenanceMode: false,
}

const THEME_STORAGE_KEY = 'relight-studio-theme'
const MIN_ZOOM = 1
const MAX_ZOOM = 8
const ZOOM_STEP = 1.25
const DEFAULT_VIEWPORT_CONTENT = 'width=device-width, initial-scale=1.0, viewport-fit=cover'
const LOCKED_VIEWPORT_CONTENT = 'width=device-width, initial-scale=1.0, maximum-scale=1.0, viewport-fit=cover'
const VALID_INTENSITY_IDS = new Set(relightOptions.intensity.map((opt) => opt.id))

function resetMobileViewport() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return
  const active = document.activeElement
  if (active instanceof HTMLElement && typeof active.blur === 'function') {
    active.blur()
  }
  window.scrollTo(0, 0)

  const scale = window.visualViewport?.scale ?? 1
  if (scale > 1.01) {
    const viewportMeta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]')
    if (viewportMeta) {
      viewportMeta.setAttribute('content', LOCKED_VIEWPORT_CONTENT)
      window.requestAnimationFrame(() => {
        window.setTimeout(() => {
          viewportMeta.setAttribute('content', DEFAULT_VIEWPORT_CONTENT)
          window.scrollTo(0, 0)
        }, 120)
      })
    }
  }
}

function RelightLogoMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="2.5" y="2.5" width="19" height="19" rx="5" stroke="currentColor" strokeWidth="1.75" />
      <circle cx="10.5" cy="13.5" r="4" stroke="currentColor" strokeWidth="1.75" />
      <path d="M14.5 9.5L19 5" stroke="var(--rs-accent)" strokeWidth="2.1" strokeLinecap="round" />
      <circle cx="18.5" cy="5.5" r="1.4" fill="var(--rs-accent)" />
    </svg>
  )
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result)
      } else {
        reject(new Error('Gagal membaca data gambar.'))
      }
    }
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'))
    reader.readAsDataURL(blob)
  })
}

async function fetchHistoryAsset(primaryUrl: string, fallbackUrl?: string): Promise<Response> {
  const isSameOrigin = (url: string) =>
    url.startsWith('/') || (typeof window !== 'undefined' && url.startsWith(window.location.origin))

  try {
    const res = await fetch(
      primaryUrl,
      isSameOrigin(primaryUrl) ? { credentials: 'same-origin' } : { mode: 'cors' }
    )
    if (res.ok || !fallbackUrl || fallbackUrl === primaryUrl) {
      return res
    }
  } catch {
    if (!fallbackUrl || fallbackUrl === primaryUrl) {
      throw new Error('Gagal mengunduh gambar riwayat.')
    }
  }
  return fetch(fallbackUrl, { credentials: 'same-origin' })
}

function getRenderedImageSize(
  viewportWidth: number,
  viewportHeight: number,
  naturalWidth: number,
  naturalHeight: number
) {
  if (viewportWidth <= 0 || viewportHeight <= 0) return { width: 0, height: 0 }
  if (naturalWidth <= 0 || naturalHeight <= 0) {
    return { width: viewportWidth, height: viewportHeight }
  }
  const scale = Math.min(viewportWidth / naturalWidth, viewportHeight / naturalHeight)
  return { width: naturalWidth * scale, height: naturalHeight * scale }
}

function clampPan(x: number, y: number, zoom: number, renderedWidth: number, renderedHeight: number) {
  const maxX = Math.max(0, (renderedWidth * zoom) / 2)
  const maxY = Math.max(0, (renderedHeight * zoom) / 2)
  return {
    x: Math.min(maxX, Math.max(-maxX, x)),
    y: Math.min(maxY, Math.max(-maxY, y)),
  }
}

function getViewportMetrics(el: HTMLElement | null) {
  const box = el?.querySelector<HTMLElement>('.rs-zoom-comparison, .rs-zoom-photo-viewport') ?? el
  if (!box) return null
  const rect = box.getBoundingClientRect()
  const img = box.querySelector('img')
  const rendered = getRenderedImageSize(rect.width, rect.height, img?.naturalWidth ?? 0, img?.naturalHeight ?? 0)
  return { rect, rendered }
}

export function RelightStandaloneApp() {
  const [theme, setTheme] = React.useState<'light' | 'dark'>(() => {
    if (typeof window === 'undefined') return 'light'
    return window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light'
  })

  const [authChecking, setAuthChecking] = React.useState(true)
  const [user, setUser] = React.useState<RelightAccountUser | null>(null)
  const [configured, setConfigured] = React.useState(true)
  const [siteConfig, setSiteConfig] = React.useState<RelightSiteConfig>({ ...DEFAULT_SITE_CONFIG })
  const [presets, setPresets] = React.useState<PresetShowcase[]>([])
  const [heroSample, setHeroSample] = React.useState<{
    label: string
    beforeUrl: string
    afterUrl: string
  } | null>(null)

  // Login form state
  const [identifier, setIdentifier] = React.useState('')
  const [password, setPassword] = React.useState('')
  const [showPassword, setShowPassword] = React.useState(false)
  const [loginBusy, setLoginBusy] = React.useState(false)
  const [loginError, setLoginError] = React.useState('')

  // Workspace stages & controls
  const [stage, setStage] = React.useState<Stage>('picker')
  const [studioSheet, setStudioSheet] = React.useState<StudioSheetTab | null>(null)
  const [settings, setSettings] = React.useState<RelightSettings>({ ...defaultRelightSettings })
  const [resolution, setResolution] = React.useState<ResolutionChoice>('auto')
  const userTouchedResolutionRef = React.useRef(false)
  const [instructions, setInstructions] = React.useState('')

  // Editor & photo state
  const [source, setSource] = React.useState<SourcePhoto | null>(null)
  const [result, setResult] = React.useState<RelightOutput | null>(null)
  const [strength, setStrength] = React.useState(100)
  const [comparePos, setComparePos] = React.useState(52)
  const [draggingFile, setDraggingFile] = React.useState(false)
  const [processing, setProcessing] = React.useState(false)
  const [exporting, setExporting] = React.useState(false)
  const [editorError, setEditorError] = React.useState('')
  const [iosSheet, setIosSheet] = React.useState<{
    url: string
    filename: string
    file: File
    bytes: number
    ext: string
  } | null>(null)
  const [view, setView] = React.useState({ zoom: 1, x: 0, y: 0 })
  const [panning, setPanning] = React.useState(false)
  const [viewportSize, setViewportSize] = React.useState({ width: 0, height: 0 })
  const [naturalSize, setNaturalSize] = React.useState({ width: 0, height: 0 })

  // History state
  const [historyItems, setHistoryItems] = React.useState<RelightHistoryItem[]>([])
  const [historyLoading, setHistoryLoading] = React.useState(false)
  const [historyError, setHistoryError] = React.useState('')
  const [historyRetentionDays, setHistoryRetentionDays] = React.useState(14)
  const [deletingHistoryId, setDeletingHistoryId] = React.useState<string | null>(null)
  const [openingHistoryId, setOpeningHistoryId] = React.useState<string | null>(null)
  const [downloadingHistoryId, setDownloadingHistoryId] = React.useState<string | null>(null)

  const fileInputRef = React.useRef<HTMLInputElement>(null)
  const quickUploadInputRef = React.useRef<HTMLInputElement>(null)
  const viewportRef = React.useRef<HTMLElement>(null)
  const comparisonRef = React.useRef<HTMLDivElement>(null)
  const dividerDragRef = React.useRef<number | null>(null)
  const panStartRef = React.useRef<{
    pointerId: number
    clientX: number
    clientY: number
    startX: number
    startY: number
  } | null>(null)

  const handleChangeTheme = React.useCallback((nextTheme: 'light' | 'dark') => {
    setTheme(nextTheme)
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme)
    } catch {
      // ignore storage errors in private mode
    }
  }, [])

  const isLoggedIn = Boolean(user)
  const syncInFlightRef = React.useRef<Promise<void> | null>(null)
  const lastSessionSyncAtRef = React.useRef(0)
  const lastHistoryLoadAtRef = React.useRef(0)
  const prevStageRef = React.useRef<Stage>(stage)

  React.useEffect(() => {
    if (!isLoggedIn || typeof window === 'undefined') return
    window.scrollTo(0, 0)
  }, [stage, isLoggedIn])

  React.useEffect(() => {
    const titleParts = [siteConfig.studioTitle, siteConfig.studioSubtitle].filter(Boolean)
    document.title = titleParts.join(' ') || 'Relight Studio'
  }, [siteConfig.studioSubtitle, siteConfig.studioTitle])

  const applyIncomingSiteConfig = React.useCallback((incoming?: Partial<RelightSiteConfig>) => {
    if (!incoming) return
    const merged: RelightSiteConfig = {
      ...DEFAULT_SITE_CONFIG,
      ...incoming,
    }
    setSiteConfig((prev) => (areSiteConfigsEqual(prev, merged) ? prev : merged))
    setResolution((prev) => {
      if (!merged.allow4k && prev === '4K') return '2K'
      if (!userTouchedResolutionRef.current) {
        return merged.defaultResolution
      }
      return prev
    })
  }, [])

  const activeStudioSheet = stage === 'editor' ? studioSheet : null

  const closeStudioSheet = React.useCallback(() => {
    setStudioSheet(null)
    resetMobileViewport()
  }, [])

  React.useEffect(() => {
    if (!activeStudioSheet) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeStudioSheet()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [activeStudioSheet, closeStudioSheet])

  const resetView = React.useCallback(() => {
    panStartRef.current = null
    setPanning(false)
    setView({ zoom: 1, x: 0, y: 0 })
  }, [])

  const stepZoom = React.useCallback((direction: 1 | -1) => {
    const metrics = getViewportMetrics(viewportRef.current)
    const width = metrics?.rendered.width ?? 0
    const height = metrics?.rendered.height ?? 0
    setView((prev) => {
      const nextZoom =
        direction > 0 ? Math.min(MAX_ZOOM, prev.zoom * ZOOM_STEP) : Math.max(MIN_ZOOM, prev.zoom / ZOOM_STEP)
      if (nextZoom <= 1.02) return { zoom: 1, x: 0, y: 0 }
      const ratio = nextZoom / prev.zoom
      const clamped = clampPan(prev.x * ratio, prev.y * ratio, nextZoom, width, height)
      return { zoom: nextZoom, ...clamped }
    })
  }, [])

  const updateCompareFromClientX = React.useCallback((clientX: number) => {
    const el = comparisonRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    if (rect.width <= 0) return
    const pct = ((clientX - rect.left) / rect.width) * 100
    setComparePos(Math.min(100, Math.max(0, Math.round(pct * 10) / 10)))
  }, [])

  const handleCanvasImageLoad = React.useCallback((event: React.SyntheticEvent<HTMLImageElement>) => {
    const { naturalWidth, naturalHeight } = event.currentTarget
    if (naturalWidth > 0 && naturalHeight > 0) {
      setNaturalSize((prev) =>
        prev.width === naturalWidth && prev.height === naturalHeight
          ? prev
          : { width: naturalWidth, height: naturalHeight }
      )
    }
  }, [])

  const loadHistory = React.useCallback(async (quiet = false) => {
    if (!quiet) setHistoryLoading(true)
    setHistoryError('')
    try {
      const res = await fetch('/api/relight/history', {
        credentials: 'same-origin',
        cache: 'no-store',
      })
      if (!res.ok) {
        if (res.status === 401) {
          setUser(null)
          return
        }
        const data = await res.json().catch(() => ({}))
        throw new Error(data?.error || 'Gagal memuat riwayat Relight.')
      }
      const data = (await res.json()) as {
        retentionDays?: number
        items?: RelightHistoryItem[]
      }
      if (typeof data.retentionDays === 'number' && data.retentionDays > 0) {
        const nextRetention = data.retentionDays
        setHistoryRetentionDays((prev) => (prev === nextRetention ? prev : nextRetention))
      }
      if (Array.isArray(data.items)) {
        const nextItems = data.items
        lastHistoryLoadAtRef.current = Date.now()
        setHistoryItems((prev) => stabilizeHistoryItems(prev, nextItems))
      }
    } catch (err) {
      if (!quiet) {
        setHistoryError(err instanceof Error ? err.message : 'Gagal memuat riwayat Relight.')
      }
    } finally {
      if (!quiet) setHistoryLoading(false)
    }
  }, [])

  const loadWorkspace = React.useCallback(async () => {
    const res = await fetch('/api/relight/presets', { credentials: 'same-origin', cache: 'no-store' })
    if (!res.ok) return
    const data = (await res.json()) as {
      configured?: boolean
      presets?: PresetShowcase[]
      user?: RelightAccountUser
      siteConfig?: Partial<RelightSiteConfig>
    }
    setConfigured(data.configured !== false)
    if (Array.isArray(data.presets)) setPresets(data.presets)
    if (data.user) {
      const nextUser = data.user
      setUser((prev) => (areRelightUsersEqual(prev, nextUser) ? prev : nextUser))
    }
    if (data.siteConfig) applyIncomingSiteConfig(data.siteConfig)
  }, [applyIncomingSiteConfig])

  const syncUserSession = React.useCallback(
    async (force = false) => {
      if (syncInFlightRef.current) {
        return syncInFlightRef.current
      }
      const now = Date.now()
      if (!force && now - lastSessionSyncAtRef.current < 15_000) {
        return
      }
      const task = (async () => {
        try {
          const res = await fetch('/api/relight/auth/me', {
            credentials: 'same-origin',
            cache: 'no-store',
          })
          if (!res.ok) return
          lastSessionSyncAtRef.current = Date.now()
          const data = (await res.json()) as {
            authenticated?: boolean
            user?: RelightAccountUser
            heroSample?: { label: string; beforeUrl: string; afterUrl: string } | null
            siteConfig?: Partial<RelightSiteConfig>
          }
          if (data?.heroSample !== undefined) {
            const nextHero = data.heroSample ?? null
            setHeroSample((prev) => (areHeroSamplesEqual(prev, nextHero) ? prev : nextHero))
          }
          if (data?.siteConfig) {
            applyIncomingSiteConfig(data.siteConfig)
          }
          if (data?.authenticated && data.user) {
            const nextUser = data.user
            setUser((prev) => (areRelightUsersEqual(prev, nextUser) ? prev : nextUser))
          } else if (data?.authenticated === false) {
            setUser(null)
          }
        } catch {
          // ignore transient network errors during background quota sync
        } finally {
          syncInFlightRef.current = null
        }
      })()
      syncInFlightRef.current = task
      return task
    },
    [applyIncomingSiteConfig]
  )

  React.useEffect(() => {
    let active = true
    fetch('/api/relight/auth/me', { credentials: 'same-origin', cache: 'no-store' })
      .then((res) => res.json())
      .then(
        async (data: {
          authenticated?: boolean
          user?: RelightAccountUser
          heroSample?: { label: string; beforeUrl: string; afterUrl: string } | null
          siteConfig?: Partial<RelightSiteConfig>
        }) => {
          if (!active) return
          lastSessionSyncAtRef.current = Date.now()
          const nextHero = data?.heroSample ?? null
          setHeroSample((prev) => (areHeroSamplesEqual(prev, nextHero) ? prev : nextHero))
          if (data?.siteConfig) applyIncomingSiteConfig(data.siteConfig)
          if (data?.authenticated && data.user) {
            const nextUser = data.user
            setUser((prev) => (areRelightUsersEqual(prev, nextUser) ? prev : nextUser))
            await Promise.all([loadWorkspace(), loadHistory()])
          } else {
            setUser(null)
          }
        }
      )
      .catch(() => {
        if (active) setUser(null)
      })
      .finally(() => {
        if (active) setAuthChecking(false)
      })
    return () => {
      active = false
    }
  }, [applyIncomingSiteConfig, loadHistory, loadWorkspace])

  React.useEffect(() => {
    if (!isLoggedIn) return
    const handleFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void syncUserSession(false)
      }
    }
    window.addEventListener('focus', handleFocusOrVisible)
    document.addEventListener('visibilitychange', handleFocusOrVisible)
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncUserSession(false)
      }
    }, 60_000)
    return () => {
      window.removeEventListener('focus', handleFocusOrVisible)
      document.removeEventListener('visibilitychange', handleFocusOrVisible)
      window.clearInterval(timer)
    }
  }, [isLoggedIn, syncUserSession])

  React.useEffect(() => {
    if (!isLoggedIn) {
      prevStageRef.current = stage
      return
    }
    if (prevStageRef.current === stage) return
    prevStageRef.current = stage
    const timer = window.setTimeout(() => {
      void syncUserSession(false)
      if (stage === 'history' && Date.now() - lastHistoryLoadAtRef.current > 45_000) {
        void loadHistory(true)
      }
    }, 0)
    return () => window.clearTimeout(timer)
  }, [stage, isLoggedIn, loadHistory, syncUserSession])

  React.useEffect(() => {
    const root = viewportRef.current
    if (!root) return
    const target = root.querySelector<HTMLElement>('.rs-zoom-comparison, .rs-zoom-photo-viewport') ?? root
    const measure = () => {
      const rect = target.getBoundingClientRect()
      setViewportSize((prev) =>
        prev.width === rect.width && prev.height === rect.height
          ? prev
          : { width: rect.width, height: rect.height }
      )
    }
    measure()
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(measure)
      observer.observe(target)
      return () => observer.disconnect()
    }
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [source, result, stage])

  React.useEffect(() => {
    const el = viewportRef.current
    if (!el) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const metrics = getViewportMetrics(el)
      if (!metrics) return
      const clampedDelta = Math.max(-240, Math.min(240, event.deltaY))
      const factor = Math.pow(1.0018, -clampedDelta)
      const mx = event.clientX - (metrics.rect.left + metrics.rect.width / 2)
      const my = event.clientY - (metrics.rect.top + metrics.rect.height / 2)
      setView((prev) => {
        const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, prev.zoom * factor))
        if (nextZoom < 1.02 && event.deltaY > 0) return { zoom: 1, x: 0, y: 0 }
        const ratio = nextZoom / prev.zoom
        const nextX = prev.x * ratio + mx * (1 - ratio)
        const nextY = prev.y * ratio + my * (1 - ratio)
        const clamped = clampPan(nextX, nextY, nextZoom, metrics.rendered.width, metrics.rendered.height)
        return { zoom: nextZoom, ...clamped }
      })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [source, result, stage])

  React.useEffect(() => {
    if (!iosSheet) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIosSheet(null)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      URL.revokeObjectURL(iosSheet.url)
    }
  }, [iosSheet])

  const openIosSaveSheet = React.useCallback((blob: Blob, filename: string, ext: string) => {
    const file = new File([blob], filename, { type: blob.type || 'image/png' })
    const url = URL.createObjectURL(blob)
    setIosSheet({ url, filename, file, bytes: blob.size, ext })
  }, [])

  const sharePreparedFile = React.useCallback(
    (file: File, filename: string, onFallback?: () => void) => {
      try {
        const sharePromise = navigator.share({ files: [file], title: filename })
        void sharePromise.catch((err) => {
          if (err instanceof DOMException && err.name === 'AbortError') return
          onFallback?.()
        })
      } catch {
        onFallback?.()
      }
    },
    []
  )

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    resetMobileViewport()
    setLoginError('')
    setLoginBusy(true)
    try {
      const res = await fetch('/api/relight/auth/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: identifier.trim(), password }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data?.error || 'Gagal masuk ke Relight Studio.')
      }
      lastSessionSyncAtRef.current = Date.now()
      setUser(data.user)
      setPassword('')
      setStage('picker')
      window.requestAnimationFrame(() => resetMobileViewport())
      await Promise.all([loadWorkspace(), loadHistory()])
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Gagal masuk ke Relight Studio.')
    } finally {
      setLoginBusy(false)
    }
  }

  const handleLogout = async () => {
    await fetch('/api/relight/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {})
    setUser(null)
    setPresets([])
    setHistoryItems([])
    setHistoryError('')
    setSource(null)
    setResult(null)
    setStage('picker')
  }

  const handleOpenHistoryInEditor = React.useCallback(
    async (item: RelightHistoryItem) => {
      if (openingHistoryId) return
      setOpeningHistoryId(item.id)
      setHistoryError('')
      setEditorError('')
      try {
        const afterPromise = fetchHistoryAsset(item.afterUrl, item.afterFallbackUrl)
        const beforePromise = item.beforeUrl
          ? fetchHistoryAsset(item.beforeUrl, item.beforeFallbackUrl)
          : Promise.resolve(null)
        const [afterRes, beforeRes] = await Promise.all([afterPromise, beforePromise])
        if (!afterRes.ok) {
          throw new Error('Foto hasil tidak lagi tersedia atau sudah melewati masa simpan 14 hari.')
        }
        const afterDataUrl = await blobToDataUrl(await afterRes.blob())
        let beforeDataUrl = afterDataUrl
        if (beforeRes && beforeRes.ok) {
          beforeDataUrl = await blobToDataUrl(await beforeRes.blob())
        }

        const nextSource: SourcePhoto = {
          data: beforeDataUrl,
          name: item.sourceName || `relight-${item.preset}.png`,
        }
        const rawIntensity = item.settings?.intensity
        setSettings({
          ...defaultRelightSettings,
          ...(item.settings || {}),
          intensity:
            rawIntensity && VALID_INTENSITY_IDS.has(rawIntensity)
              ? rawIntensity
              : defaultRelightSettings.intensity,
          preset: item.preset || defaultRelightSettings.preset,
        })
        setInstructions(item.instructions || '')
        setResolution(
          item.resolution === '4K' && siteConfig.allow4k
            ? '4K'
            : item.resolution === '2K'
              ? '2K'
              : 'auto'
        )
        setSource(nextSource)
        setResult({
          image: afterDataUrl,
          source: nextSource,
          model: item.model || '',
          format: item.afterFormat,
        })
        setStrength(100)
        setComparePos(52)
        setNaturalSize({ width: 0, height: 0 })
        setIosSheet(null)
        resetView()
        setStage('editor')
      } catch (err) {
        setHistoryError(err instanceof Error ? err.message : 'Gagal membuka riwayat ke Studio.')
      } finally {
        setOpeningHistoryId(null)
      }
    },
    [openingHistoryId, resetView, siteConfig.allow4k]
  )

  const handleDownloadHistoryItem = React.useCallback(
    async (item: RelightHistoryItem) => {
      if (!item.afterUrl || downloadingHistoryId) return
      setDownloadingHistoryId(item.id)
      setHistoryError('')
      try {
        const res = await fetchHistoryAsset(item.afterUrl, item.afterFallbackUrl)
        if (!res.ok) {
          throw new Error('Foto tidak lagi tersedia atau sudah melewati masa simpan 14 hari.')
        }
        const blob = await res.blob()
        const safeName = (item.sourceName || 'relight-photo').replace(/\.[^.]+$/, '')
        const ext = blob.type.includes('jpeg')
          ? 'jpg'
          : blob.type.includes('webp')
            ? 'webp'
            : item.afterFormat === 'jpeg'
              ? 'jpg'
              : item.afterFormat || 'png'
        const fullName = `${safeName}-${item.preset}.${ext}`

        if (isIOSDevice()) {
          const file = new File([blob], fullName, { type: blob.type || 'image/png' })
          if (canShareFile(file)) {
            sharePreparedFile(file, fullName, () => openIosSaveSheet(blob, fullName, ext))
          } else {
            openIosSaveSheet(blob, fullName, ext)
          }
          return
        }

        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = fullName
        document.body.appendChild(a)
        a.click()
        window.setTimeout(() => {
          a.remove()
          URL.revokeObjectURL(url)
        }, 60_000)
      } catch (err) {
        setHistoryError(err instanceof Error ? err.message : 'Gagal mengunduh foto riwayat.')
      } finally {
        setDownloadingHistoryId(null)
      }
    },
    [downloadingHistoryId, openIosSaveSheet, sharePreparedFile]
  )

  const handleDeleteHistoryItem = React.useCallback(
    async (id: string) => {
      if (deletingHistoryId) return
      setDeletingHistoryId(id)
      setHistoryError('')
      try {
        const res = await fetch(`/api/relight/history/${encodeURIComponent(id)}`, {
          method: 'DELETE',
          credentials: 'same-origin',
        })
        if (!res.ok && res.status !== 204) {
          const data = await res.json().catch(() => ({}))
          throw new Error(data?.error || 'Gagal menghapus riwayat.')
        }
        setHistoryItems((prev) => prev.filter((item) => item.id !== id))
      } catch (err) {
        setHistoryError(err instanceof Error ? err.message : 'Gagal menghapus riwayat.')
      } finally {
        setDeletingHistoryId(null)
      }
    },
    [deletingHistoryId]
  )

  const handleChoosePreset = (presetId: string) => {
    setSettings((prev) => ({ ...prev, preset: presetId }))
    setEditorError('')
    setStage('editor')
  }

  const handlePhotoFile = (file: File | undefined, switchToEditor = false) => {
    if (!file) return
    if (!/^image\/(png|jpeg|webp)$/i.test(file.type)) {
      setEditorError('Format foto harus PNG, JPG, atau WEBP.')
      if (switchToEditor) setStage('editor')
      return
    }
    if (file.size > 6 * 1024 * 1024) {
      setEditorError('Ukuran foto maksimal 6 MB.')
      if (switchToEditor) setStage('editor')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSource({ data: reader.result, name: file.name })
        setResult(null)
        setNaturalSize({ width: 0, height: 0 })
        setIosSheet(null)
        setEditorError('')
        resetView()
        if (switchToEditor) {
          setStage('editor')
        }
      }
    }
    reader.onerror = () => {
      setEditorError('Gagal membaca berkas foto.')
      if (switchToEditor) setStage('editor')
    }
    reader.readAsDataURL(file)
  }

  const handleProcess = async () => {
    if (!source || processing) return
    setStudioSheet(null)
    resetMobileViewport()
    setProcessing(true)
    setEditorError('')
    try {
      const effectiveRes = !siteConfig.allow4k && resolution === '4K' ? '2K' : resolution
      const res = await fetch('/api/relight/process', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceImage: source.data,
          sourceName: source.name,
          settings,
          instructions,
          ...(effectiveRes !== 'auto' ? { resolution: effectiveRes } : {}),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        if (res.status === 401) {
          setUser(null)
        }
        throw new Error(data?.error || 'Gagal memproses pencahayaan foto.')
      }
      setResult({
        image: data.image,
        source,
        model: data.model || '',
        format: data.output?.format,
        warning: data.warning,
      })
      if (data.historyItem) {
        const savedItem = data.historyItem as RelightHistoryItem
        setHistoryItems((prev) => [savedItem, ...prev.filter((entry) => entry.id !== savedItem.id)])
      }
      setStrength(100)
      setComparePos(52)
      setIosSheet(null)
      resetView()
      if (data.usage) {
        setUser((prev) =>
          prev
            ? {
                ...prev,
                usageToday: data.usage.usageToday,
                usageTotal: data.usage.usageTotal ?? prev.usageTotal,
                dailyLimit: data.usage.dailyLimit,
                quotaLimit: data.usage.quotaLimit ?? data.usage.dailyLimit,
                remaining: data.usage.remaining,
              }
            : prev
        )
      }
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : 'Gagal memproses relight foto.')
    } finally {
      setProcessing(false)
    }
  }

  const handleDownloadResult = async () => {
    if (!result || exporting) return
    const safeName = (result.source.name || 'relight-photo').replace(/\.[^.]+$/, '')
    const filenameBase = `${safeName}-${settings.preset}`
    const ios = isIOSDevice()

    const syncExport = prepareSyncRelightExport({
      sourceDataUrl: result.source.data,
      resultImageUrl: result.image,
      strength,
      resultFormat: result.format,
    })

    if (syncExport) {
      const fullName =
        strength >= 100
          ? `${filenameBase}.${syncExport.ext}`
          : `${filenameBase}-${strength}pct.${syncExport.ext}`
      setEditorError('')

      if (ios) {
        const file = new File([syncExport.blob], fullName, {
          type: syncExport.blob.type || 'image/png',
        })
        if (canShareFile(file)) {
          sharePreparedFile(file, fullName, () =>
            openIosSaveSheet(syncExport.blob, fullName, syncExport.ext)
          )
        } else {
          openIosSaveSheet(syncExport.blob, fullName, syncExport.ext)
        }
        return
      }

      const url = URL.createObjectURL(syncExport.blob)
      const a = document.createElement('a')
      a.href = url
      a.download = fullName
      document.body.appendChild(a)
      a.click()
      window.setTimeout(() => {
        a.remove()
        URL.revokeObjectURL(url)
      }, 60_000)
      return
    }

    setExporting(true)
    setEditorError('')
    try {
      const exported = await exportRelightImage({
        sourceDataUrl: result.source.data,
        resultImageUrl: result.image,
        strength,
        resultFormat: result.format,
      })
      if (!exported) throw new Error('Gagal menyiapkan file foto untuk diunduh.')

      const fullName =
        strength >= 100
          ? `${filenameBase}.${exported.ext}`
          : `${filenameBase}-${strength}pct.${exported.ext}`
      if (ios) {
        openIosSaveSheet(exported.blob, fullName, exported.ext)
        return
      }

      const url = URL.createObjectURL(exported.blob)
      const a = document.createElement('a')
      a.href = url
      a.download = fullName
      document.body.appendChild(a)
      a.click()
      window.setTimeout(() => {
        a.remove()
        URL.revokeObjectURL(url)
      }, 60_000)
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : 'Gagal mengunduh hasil.')
    } finally {
      setExporting(false)
    }
  }

  if (authChecking) {
    return (
      <div className="rs-shell" data-rs-theme={theme}>
        <div className="rs-loading-screen">
          <Loader2 size={22} className="rs-spin" />
          <span>Memuat {siteConfig.studioTitle}...</span>
        </div>
      </div>
    )
  }

  // Stage 0: Standalone Login Screen
  if (!user) {
    const fallbackHero = getPresetDefaultSamples('strobist')
    const heroPreview = heroSample
      ? { beforeUrl: heroSample.beforeUrl, afterUrl: heroSample.afterUrl, label: heroSample.label }
      : { beforeUrl: fallbackHero.beforeUrl, afterUrl: fallbackHero.afterUrl, label: 'Strobist Flash' }

    return (
      <div className="rs-shell" data-rs-theme={theme}>
        <div className="rs-login-stage">
          <div className="rs-login-frame">
            <div className="rs-login-showcase">
              <div className="rs-login-showcase-top">
                <div className="rs-brand is-light-on-dark">
                  <span className="rs-brand-mark">
                    <RelightLogoMark />
                  </span>
                  <div className="rs-brand-text">
                    <strong>{siteConfig.studioTitle}</strong>
                    {siteConfig.studioSubtitle && <span>{siteConfig.studioSubtitle}</span>}
                  </div>
                </div>

                <button
                  type="button"
                  className="rs-icon-btn is-on-dark"
                  aria-label={theme === 'dark' ? 'Beralih ke mode terang' : 'Beralih ke mode gelap'}
                  onClick={() => handleChangeTheme(theme === 'dark' ? 'light' : 'dark')}
                >
                  {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
                </button>
              </div>

              <div className="rs-login-showcase-preview">
                <BeforeAfterSlider
                  beforeSrc={heroPreview.beforeUrl}
                  afterSrc={heroPreview.afterUrl}
                  beforeLabel="Asli"
                  afterLabel={heroPreview.label}
                />
              </div>

              <div className="rs-login-showcase-caption">
                <strong>Geser garis tengah untuk melihat perbandingan cahaya</strong>
                <p>
                  Tujuh karakter pencahayaan terarah mulai dari Strobist Flash, Slow Shutter, Smart HDR, Softbox, hingga Backlit Rim.
                </p>
              </div>
            </div>

            <form className="rs-login-form-pane" onSubmit={(e) => void handleLogin(e)}>
              <div className="rs-login-head">
                <h1>{siteConfig.loginHeadline}</h1>
                <p>Masuk menggunakan akun {siteConfig.studioTitle} Anda untuk mulai mengatur pencahayaan foto.</p>
              </div>

              {siteConfig.announcement && (
                <div className="rs-notice-banner" role="status">
                  <span>{siteConfig.announcement}</span>
                </div>
              )}

              {loginError && (
                <div className="rs-alert" role="alert">
                  <AlertTriangle size={16} />
                  <span>{loginError}</span>
                </div>
              )}

              <div className="rs-field">
                <label htmlFor="rs-id">Username atau Email</label>
                <input
                  id="rs-id"
                  type="text"
                  autoComplete="username"
                  required
                  className="rs-input"
                  placeholder="Masukkan username atau email"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                />
              </div>

              <div className="rs-field">
                <label htmlFor="rs-pw">Kata Sandi</label>
                <div className="rs-password-wrap">
                  <input
                    id="rs-pw"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    className="rs-input"
                    placeholder="Masukkan kata sandi"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    className="rs-password-toggle"
                    aria-label={showPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                    onClick={() => setShowPassword((prev) => !prev)}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <button type="submit" className="rs-primary-btn rs-login-submit" disabled={loginBusy}>
                {loginBusy && <Loader2 size={16} className="rs-spin" />}
                <span>{loginBusy ? 'Memverifikasi akun...' : 'Masuk ke Studio'}</span>
              </button>

              {siteConfig.supportUrl && (
                <div className="rs-login-support">
                  <span>Belum punya akses atau ingin top-up kuota?</span>
                  <a href={siteConfig.supportUrl} target="_blank" rel="noreferrer" className="rs-text-link">
                    {siteConfig.supportLabel || 'Hubungi Admin'}
                  </a>
                </div>
              )}
            </form>
          </div>
        </div>
      </div>
    )
  }

  const presetList =
    presets.length > 0
      ? presets
      : relightPresets.map((p) => ({
          id: p.id,
          label: p.label,
          description: p.description,
          hasCustomBefore: false,
          hasCustomAfter: false,
          beforeUrl: '',
          afterUrl: '',
        }))

  const activePreset = presetList.find((p) => p.id === settings.preset) || presetList[0]
  const quotaDepleted = !user.isUnlimited && user.remaining <= 0
  const availableResolutions = siteConfig.allow4k
    ? ALL_RESOLUTIONS
    : ALL_RESOLUTIONS.filter((opt) => opt.id !== '4K')
  const defaultResForSite: ResolutionChoice =
    !siteConfig.allow4k && siteConfig.defaultResolution === '4K'
      ? '2K'
      : siteConfig.defaultResolution

  const intensityLabel =
    relightOptions.intensity.find((o) => o.id === settings.intensity)?.label ?? 'Sedang'
  const temperatureLabel =
    relightOptions.temperature.find((o) => o.id === settings.temperature)?.label ?? 'Netral'
  const directionLabel =
    relightOptions.direction.find((o) => o.id === settings.direction)?.label ?? 'Otomatis'
  const shadowsLabel =
    relightOptions.shadows.find((o) => o.id === settings.shadows)?.label ?? 'Normal'
  const patternLabel =
    relightOptions.pattern.find((o) => o.id === settings.pattern)?.label ?? 'Tanpa'
  const resSummary = resolution === 'auto' ? 'Auto' : resolution

  const mainToolSummary = `${intensityLabel} · ${temperatureLabel} · ${resSummary}`
  const detailToolSummary =
    settings.pattern !== 'none'
      ? `${directionLabel} · ${shadowsLabel} · ${patternLabel}`
      : `${directionLabel} · ${shadowsLabel}`
  const hasCustomMain =
    settings.intensity !== defaultRelightSettings.intensity ||
    settings.temperature !== defaultRelightSettings.temperature ||
    resolution !== defaultResForSite
  const hasCustomDetail =
    settings.direction !== defaultRelightSettings.direction ||
    settings.shadows !== defaultRelightSettings.shadows ||
    settings.pattern !== defaultRelightSettings.pattern
  const hasNotes = instructions.trim().length > 0
  const isModifiedFromDefault = hasCustomMain || hasCustomDetail || hasNotes
  const canProcessNow =
    Boolean(source) && !processing && configured && !quotaDepleted && !siteConfig.maintenanceMode

  const handleResetLightingSettings = () => {
    setSettings((prev) => ({
      ...defaultRelightSettings,
      preset: prev.preset,
    }))
    setInstructions('')
    userTouchedResolutionRef.current = false
    setResolution(defaultResForSite)
  }

  const baseRendered = getRenderedImageSize(
    viewportSize.width,
    viewportSize.height,
    naturalSize.width,
    naturalSize.height
  )
  const isTransformed = view.zoom > 1 || view.x !== 0 || view.y !== 0
  let zoomStyle: React.CSSProperties | undefined
  if (isTransformed) {
    if (baseRendered.width > 0 && baseRendered.height > 0) {
      const stageWidth = Math.max(1, Math.round(baseRendered.width * view.zoom))
      const stageHeight = Math.max(1, Math.round(baseRendered.height * view.zoom))
      zoomStyle = {
        position: 'absolute',
        left: '50%',
        top: '50%',
        width: `${stageWidth}px`,
        height: `${stageHeight}px`,
        marginLeft: `${Math.round(-stageWidth / 2 + view.x)}px`,
        marginTop: `${Math.round(-stageHeight / 2 + view.y)}px`,
      }
    } else {
      const pct = Math.round(view.zoom * 100)
      zoomStyle = {
        position: 'absolute',
        left: '50%',
        top: '50%',
        width: `${pct}%`,
        height: `${pct}%`,
        marginLeft: `${Math.round(view.x)}px`,
        marginTop: `${Math.round(view.y)}px`,
        transform: 'translate(-50%, -50%)',
      }
    }
  }

  const navDestinations: { id: Stage; label: string; shortLabel: string; badge?: number; icon: React.ReactNode }[] = [
    { id: 'picker', label: 'Gaya Cahaya', shortLabel: 'Gaya', icon: <LayoutGrid size={17} /> },
    { id: 'editor', label: 'Studio Editor', shortLabel: 'Studio', icon: <SlidersHorizontal size={17} /> },
    {
      id: 'history',
      label: 'Riwayat',
      shortLabel: 'Riwayat',
      badge: historyItems.length > 0 ? historyItems.length : undefined,
      icon: <Clock size={17} />,
    },
    { id: 'account', label: 'Akun', shortLabel: 'Akun', icon: <User size={17} /> },
  ]

  return (
    <div className="rs-shell" data-rs-theme={theme} data-stage={stage}>
      {/* Framed-Sheet Top Chrome */}
      <header className="rs-topbar">
        <div className="rs-topbar-inner">
          <button
            type="button"
            className="rs-brand rs-brand-btn"
            onClick={() => !processing && setStage('picker')}
          >
            <span className="rs-brand-mark">
              <RelightLogoMark />
            </span>
            <div className="rs-brand-text">
              <strong>{siteConfig.studioTitle}</strong>
              {siteConfig.studioSubtitle && <span>{siteConfig.studioSubtitle}</span>}
            </div>
          </button>

          {/* Desktop Navigation Tabs (Underline Move) */}
          <nav className="rs-desktop-tabs" aria-label="Navigasi utama Relight Studio">
            {navDestinations.map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={processing && stage !== item.id}
                className={`rs-desktop-tab${stage === item.id ? ' is-active' : ''}`}
                onClick={() => setStage(item.id)}
              >
                <span>{item.label}</span>
                {item.badge !== undefined && <span className="rs-tab-count rs-num">{item.badge}</span>}
              </button>
            ))}
          </nav>

          <div className="rs-topbar-right">
            <button
              type="button"
              className={`rs-quota-chip rs-num${quotaDepleted ? ' is-empty' : ''}`}
              onClick={() => !processing && setStage('account')}
              title="Lihat detail saldo kuota dan akun"
            >
              <span className="rs-quota-dot" aria-hidden="true" />
              {user.isUnlimited ? (
                <span>Unlimited</span>
              ) : (
                <>
                  <span className="rs-quota-desktop">Kuota {user.remaining}/{user.dailyLimit}</span>
                  <span className="rs-quota-mobile">{user.remaining}/{user.dailyLimit}</span>
                </>
              )}
            </button>

            <button
              type="button"
              className="rs-icon-btn"
              aria-label={theme === 'dark' ? 'Mode Terang Studio' : 'Mode Gelap Darkroom'}
              title={theme === 'dark' ? 'Mode Terang Studio' : 'Mode Gelap Darkroom'}
              onClick={() => handleChangeTheme(theme === 'dark' ? 'light' : 'dark')}
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </div>
      </header>

      {/* Main White / Darkroom Framed Sheet */}
      <div className="rs-sheet-wrap">
        <main className="rs-sheet">
          {siteConfig.announcement && (
            <div className="rs-notice-banner" role="status">
              <span>{siteConfig.announcement}</span>
              {siteConfig.supportUrl && (
                <a href={siteConfig.supportUrl} target="_blank" rel="noreferrer" className="rs-text-link">
                  {siteConfig.supportLabel || 'Info Selengkapnya'}
                </a>
              )}
            </div>
          )}

          {siteConfig.maintenanceMode && (
            <div className="rs-alert is-warn" role="alert">
              <AlertTriangle size={16} />
              <span>
                Studio sedang dalam pemeliharaan sementara. Anda tetap dapat melihat dan mengunduh foto di halaman Riwayat.
              </span>
            </div>
          )}

          {!configured && (
            <div className="rs-alert is-warn" role="alert">
              <AlertTriangle size={16} />
              <span>Layanan pemrosesan gambar belum diaktifkan oleh administrator.</span>
            </div>
          )}

          {/* Stage: Gaya Cahaya (Preset Picker + Quick Upload) */}
          {stage === 'picker' && (
            <section className="rs-picker-stage" aria-label="Galeri Gaya Pencahayaan">
              <input
                ref={quickUploadInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                onChange={(e) => {
                  handlePhotoFile(e.target.files?.[0], true)
                  e.currentTarget.value = ''
                }}
              />

              <div className="rs-picker-hero-bar">
                <div className="rs-picker-hero-copy">
                  <h1>Pilih Karakter Pencahayaan</h1>
                  <p>
                    Geser contoh Before / After di bawah untuk memilih karakter lampu, atau langsung unggah foto Anda ke Studio.
                  </p>
                </div>

                <div className="rs-picker-hero-actions">
                  <button
                    type="button"
                    className="rs-primary-btn"
                    onClick={() => quickUploadInputRef.current?.click()}
                  >
                    <ImagePlus size={16} />
                    <span>{source ? 'Unggah Foto' : 'Unggah Foto Langsung'}</span>
                  </button>
                  {source && (
                    <button
                      type="button"
                      className="rs-secondary-btn"
                      onClick={() => setStage('editor')}
                    >
                      <span>Lanjutkan Edit</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="rs-preset-grid">
                {presetList.map((preset) => {
                  const samples = resolvePresetSamples(preset)
                  const isCurrent = settings.preset === preset.id
                  return (
                    <article
                      key={preset.id}
                      className={`rs-preset-card${isCurrent ? ' is-selected' : ''}`}
                    >
                      <div className="rs-preset-media">
                        <BeforeAfterSlider
                          beforeSrc={samples.beforeUrl}
                          afterSrc={samples.afterUrl}
                          beforeLabel="Asli"
                          afterLabel={preset.label}
                          interactiveCard
                          ariaLabel={`Contoh Before After ${preset.label}`}
                        />
                      </div>
                      <div className="rs-preset-body">
                        <div className="rs-preset-copy">
                          <div className="rs-preset-title-row">
                            <h2>{preset.label}</h2>
                            {(preset.hasCustomBefore || preset.hasCustomAfter) && (
                              <span className="rs-sample-pill">Sample Asli</span>
                            )}
                          </div>
                          <p>{preset.description}</p>
                        </div>
                        <button
                          type="button"
                          className={isCurrent ? 'rs-primary-btn rs-preset-cta-btn' : 'rs-secondary-btn rs-preset-cta-btn'}
                          onClick={() => handleChoosePreset(preset.id)}
                        >
                          <span>{isCurrent ? 'Mode Aktif' : 'Pilih Mode'}</span>
                        </button>
                      </div>
                    </article>
                  )
                })}
              </div>
            </section>
          )}

          {/* Stage: Studio Editor (Fixed Viewport Darkroom + Popup Tool Tray) */}
          {stage === 'editor' && (
            <section className="rs-editor-stage" aria-label="Studio Editor Pencahayaan">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                onChange={(e) => {
                  handlePhotoFile(e.target.files?.[0])
                  e.currentTarget.value = ''
                }}
              />

              {/* Compact Fixed Studio Top Bar */}
              <div className="rs-studio-top-strip">
                <div className="rs-studio-top-left">
                  <button
                    type="button"
                    className="rs-studio-preset-trigger"
                    disabled={processing}
                    onClick={() => setStudioSheet('preset')}
                    aria-haspopup="dialog"
                    aria-expanded={studioSheet === 'preset'}
                  >
                    <span className="rs-studio-preset-name">{activePreset.label}</span>
                    <ChevronDown size={14} aria-hidden="true" />
                  </button>

                  {source && (
                    <button
                      type="button"
                      className="rs-studio-photo-btn"
                      disabled={processing}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <ImagePlus size={14} />
                      <span>Ganti Foto</span>
                    </button>
                  )}
                </div>

                {source && (
                  <div className="rs-zoom-controls" role="group" aria-label="Kontrol perbesaran">
                    <button
                      type="button"
                      className="rs-zoom-btn"
                      aria-label="Perkecil tampilan"
                      disabled={view.zoom <= MIN_ZOOM}
                      onClick={() => stepZoom(-1)}
                    >
                      <ZoomOut size={14} />
                    </button>
                    <button
                      type="button"
                      className="rs-zoom-reset rs-num"
                      title="Kembalikan ukuran 100%"
                      onClick={() => resetView()}
                    >
                      {Math.round(view.zoom * 100)}%
                    </button>
                    <button
                      type="button"
                      className="rs-zoom-btn"
                      aria-label="Perbesar tampilan"
                      disabled={view.zoom >= MAX_ZOOM}
                      onClick={() => stepZoom(1)}
                    >
                      <ZoomIn size={14} />
                    </button>
                  </div>
                )}
              </div>

              {editorError && (
                <div className="rs-alert rs-studio-inline-alert" role="alert">
                  <AlertTriangle size={15} />
                  <span>{editorError}</span>
                  <button
                    type="button"
                    className="rs-alert-dismiss"
                    aria-label="Tutup pesan kesalahan"
                    onClick={() => setEditorError('')}
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              {!editorError && result?.warning && (
                <div className="rs-alert is-warn rs-studio-inline-alert" role="status">
                  <AlertTriangle size={15} />
                  <span>{result.warning}</span>
                  <button
                    type="button"
                    className="rs-alert-dismiss"
                    aria-label="Tutup catatan"
                    onClick={() =>
                      setResult((prev) => (prev ? { ...prev, warning: undefined } : prev))
                    }
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              {/* Fixed Centerpiece Photo Canvas */}
              <div className="rs-studio-canvas-frame">
                {!source ? (
                  <div
                    className={`rs-dropzone${draggingFile ? ' is-dragging' : ''}`}
                    role="button"
                    tabIndex={0}
                    onClick={() => fileInputRef.current?.click()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        fileInputRef.current?.click()
                      }
                    }}
                    onDragOver={(e) => {
                      e.preventDefault()
                      setDraggingFile(true)
                    }}
                    onDragLeave={() => setDraggingFile(false)}
                    onDrop={(e) => {
                      e.preventDefault()
                      setDraggingFile(false)
                      handlePhotoFile(e.dataTransfer.files?.[0])
                    }}
                  >
                    <div className="rs-dropzone-icon">
                      <ImagePlus size={22} />
                    </div>
                    <strong>Ketuk untuk memilih foto atau tarik ke area ini</strong>
                    <span>Mendukung JPG, PNG, atau WEBP hingga 6 MB (resolusi utuh terjaga).</span>
                  </div>
                ) : (
                  <>
                    <div className="rs-viewer-box">
                      <figure
                        ref={viewportRef}
                        className="rs-zoom-viewport"
                        data-zoomed={view.zoom > 1}
                        data-transformed={isTransformed}
                        data-panning={panning}
                        onDoubleClick={() => {
                          if (isTransformed) resetView()
                        }}
                        onPointerDown={(event) => {
                          if (event.pointerType === 'touch' && view.zoom <= 1) return
                          if (event.button !== 0 && event.button !== 1) return
                          const targetEl = event.target as HTMLElement | null
                          if (targetEl?.closest('.rs-zoom-divider')) return
                          event.preventDefault()
                          panStartRef.current = {
                            pointerId: event.pointerId,
                            clientX: event.clientX,
                            clientY: event.clientY,
                            startX: view.x,
                            startY: view.y,
                          }
                          event.currentTarget.setPointerCapture(event.pointerId)
                          setPanning(true)
                        }}
                        onPointerMove={(event) => {
                          const start = panStartRef.current
                          if (!start || start.pointerId !== event.pointerId) return
                          const metrics = getViewportMetrics(event.currentTarget)
                          const width = metrics?.rendered.width ?? 0
                          const height = metrics?.rendered.height ?? 0
                          const dx = event.clientX - start.clientX
                          const dy = event.clientY - start.clientY
                          const clamped = clampPan(start.startX + dx, start.startY + dy, view.zoom, width, height)
                          setView((prev) => ({ ...prev, ...clamped }))
                        }}
                        onPointerUp={(event) => {
                          if (panStartRef.current?.pointerId !== event.pointerId) return
                          panStartRef.current = null
                          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                            event.currentTarget.releasePointerCapture(event.pointerId)
                          }
                          setPanning(false)
                        }}
                        onPointerCancel={(event) => {
                          if (panStartRef.current?.pointerId !== event.pointerId) return
                          panStartRef.current = null
                          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                            event.currentTarget.releasePointerCapture(event.pointerId)
                          }
                          setPanning(false)
                        }}
                      >
                        {result ? (
                          <div ref={comparisonRef} className="rs-zoom-comparison">
                            <div className="rs-zoom-stage" style={zoomStyle}>
                              <img
                                src={result.source.data}
                                alt="Foto dasar pembanding"
                                decoding="sync"
                                draggable={false}
                                onLoad={handleCanvasImageLoad}
                              />
                              <img
                                className="rs-zoom-blended"
                                src={result.image}
                                alt={`Hasil ${activePreset.label}`}
                                style={{ opacity: strength / 100 }}
                                decoding="sync"
                                draggable={false}
                              />
                            </div>

                            <div
                              className="rs-zoom-original"
                              style={{ clipPath: `inset(0 ${100 - comparePos}% 0 0)` }}
                            >
                              <div className="rs-zoom-stage" style={zoomStyle}>
                                <img
                                  src={result.source.data}
                                  alt="Foto asli"
                                  decoding="sync"
                                  draggable={false}
                                />
                              </div>
                            </div>

                            <span className="rs-compare-tag is-before">Asli</span>
                            <span className="rs-compare-tag is-after rs-num">
                              {strength < 100 ? `${activePreset.label} ${strength}%` : activePreset.label}
                            </span>

                            <div
                              className="rs-zoom-divider"
                              role="slider"
                              tabIndex={0}
                              aria-label="Geser pembatas foto asli dan hasil"
                              aria-valuemin={0}
                              aria-valuemax={100}
                              aria-valuenow={comparePos}
                              style={{ left: `${comparePos}%` }}
                              onDoubleClick={(event) => event.stopPropagation()}
                              onPointerDown={(event) => {
                                if (event.button !== 0) return
                                event.stopPropagation()
                                event.preventDefault()
                                dividerDragRef.current = event.pointerId
                                event.currentTarget.setPointerCapture(event.pointerId)
                                updateCompareFromClientX(event.clientX)
                              }}
                              onPointerMove={(event) => {
                                if (dividerDragRef.current !== event.pointerId) return
                                event.stopPropagation()
                                updateCompareFromClientX(event.clientX)
                              }}
                              onPointerUp={(event) => {
                                if (dividerDragRef.current !== event.pointerId) return
                                event.stopPropagation()
                                dividerDragRef.current = null
                                if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                                  event.currentTarget.releasePointerCapture(event.pointerId)
                                }
                              }}
                              onPointerCancel={(event) => {
                                if (dividerDragRef.current !== event.pointerId) return
                                dividerDragRef.current = null
                                if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                                  event.currentTarget.releasePointerCapture(event.pointerId)
                                }
                              }}
                              onKeyDown={(event) => {
                                const step = event.shiftKey ? 10 : 2
                                if (event.key === 'ArrowLeft') {
                                  event.preventDefault()
                                  setComparePos((prev) => Math.max(0, prev - step))
                                } else if (event.key === 'ArrowRight') {
                                  event.preventDefault()
                                  setComparePos((prev) => Math.min(100, prev + step))
                                } else if (event.key === 'Home') {
                                  event.preventDefault()
                                  setComparePos(0)
                                } else if (event.key === 'End') {
                                  event.preventDefault()
                                  setComparePos(100)
                                }
                              }}
                            >
                              <span aria-hidden="true">
                                <ArrowLeftRight size={15} />
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div className="rs-zoom-photo-viewport">
                            <div className="rs-zoom-stage" style={zoomStyle}>
                              <img
                                src={source.data}
                                alt={source.name}
                                decoding="sync"
                                draggable={false}
                                onLoad={handleCanvasImageLoad}
                              />
                            </div>
                          </div>
                        )}
                      </figure>

                      {processing && (
                        <div className="rs-viewer-busy">
                          <Loader2 size={26} className="rs-spin" />
                          <span>Memproses pencahayaan {activePreset.label}...</span>
                        </div>
                      )}
                    </div>

                    {result && (
                      <div className="rs-strength-bar">
                        <label htmlFor="rs-strength">Kekuatan Efek</label>
                        <input
                          id="rs-strength"
                          type="range"
                          min={0}
                          max={100}
                          value={strength}
                          onChange={(e) => {
                            setStrength(Number(e.target.value))
                            setIosSheet(null)
                          }}
                        />
                        <span className="rs-num">{strength}%</span>
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Bottom Dock: 4 Popup Tool Triggers + Primary Action Bar */}
              <div className="rs-studio-dock">
                <div className="rs-tool-tray" role="group" aria-label="Menu pengaturan pencahayaan">
                  <button
                    type="button"
                    className={`rs-tool-chip${studioSheet === 'preset' ? ' is-open' : ''}`}
                    disabled={processing}
                    onClick={() => setStudioSheet('preset')}
                    aria-haspopup="dialog"
                    aria-expanded={studioSheet === 'preset'}
                  >
                    <span className="rs-tool-chip-top">
                      <span>Gaya</span>
                    </span>
                    <span className="rs-tool-chip-sub">{activePreset.label}</span>
                  </button>

                  <button
                    type="button"
                    className={`rs-tool-chip${studioSheet === 'main' ? ' is-open' : ''}`}
                    disabled={processing}
                    onClick={() => setStudioSheet('main')}
                    aria-haspopup="dialog"
                    aria-expanded={studioSheet === 'main'}
                  >
                    <span className="rs-tool-chip-top">
                      <span>Cahaya</span>
                      {hasCustomMain && <span className="rs-tool-dot" aria-hidden="true" />}
                    </span>
                    <span className="rs-tool-chip-sub rs-num">{mainToolSummary}</span>
                  </button>

                  <button
                    type="button"
                    className={`rs-tool-chip${studioSheet === 'detail' ? ' is-open' : ''}`}
                    disabled={processing}
                    onClick={() => setStudioSheet('detail')}
                    aria-haspopup="dialog"
                    aria-expanded={studioSheet === 'detail'}
                  >
                    <span className="rs-tool-chip-top">
                      <span>Bayangan</span>
                      {hasCustomDetail && <span className="rs-tool-dot" aria-hidden="true" />}
                    </span>
                    <span className="rs-tool-chip-sub">{detailToolSummary}</span>
                  </button>

                  <button
                    type="button"
                    className={`rs-tool-chip${studioSheet === 'notes' ? ' is-open' : ''}`}
                    disabled={processing}
                    onClick={() => setStudioSheet('notes')}
                    aria-haspopup="dialog"
                    aria-expanded={studioSheet === 'notes'}
                  >
                    <span className="rs-tool-chip-top">
                      <span>Arahan</span>
                      {hasNotes && <span className="rs-tool-dot" aria-hidden="true" />}
                    </span>
                    <span className="rs-tool-chip-sub">{hasNotes ? 'Terisi' : 'Opsional'}</span>
                  </button>
                </div>

                <div className="rs-studio-action-bar">
                  {quotaDepleted && siteConfig.supportUrl ? (
                    <a
                      href={siteConfig.supportUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="rs-primary-btn rs-action-main"
                    >
                      <ExternalLink size={16} />
                      <span>Kuota Habis · {siteConfig.supportLabel || 'Isi Ulang'}</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      className="rs-primary-btn rs-action-main"
                      disabled={
                        !source ||
                        processing ||
                        !configured ||
                        quotaDepleted ||
                        siteConfig.maintenanceMode
                      }
                      onClick={() => void handleProcess()}
                    >
                      {processing && <Loader2 size={16} className="rs-spin" />}
                      <span>
                        {processing
                          ? 'Memproses Foto...'
                          : siteConfig.maintenanceMode
                            ? 'Sedang Pemeliharaan'
                            : quotaDepleted
                              ? 'Saldo Kuota Habis'
                              : !source
                                ? 'Pilih Foto Terlebih Dahulu'
                                : result
                                  ? 'Proses Ulang'
                                  : 'Proses Relight'}
                      </span>
                    </button>
                  )}

                  {result && (
                    <button
                      type="button"
                      className="rs-secondary-btn rs-action-download"
                      disabled={exporting || processing}
                      onClick={() => void handleDownloadResult()}
                    >
                      {exporting ? <Loader2 size={16} className="rs-spin" /> : <Download size={16} />}
                      <span>{exporting ? 'Menyiapkan...' : 'Unduh'}</span>
                    </button>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* Stage: Riwayat (14-Day Archive) */}
          {stage === 'history' && (
            <RelightHistoryView
              items={historyItems}
              loading={historyLoading}
              error={historyError}
              retentionDays={historyRetentionDays}
              deletingId={deletingHistoryId}
              openingId={openingHistoryId}
              downloadingId={downloadingHistoryId}
              onRefresh={() => void loadHistory()}
              onBackToStudio={() => setStage('picker')}
              onOpenInEditor={(item) => void handleOpenHistoryInEditor(item)}
              onDownload={(item) => void handleDownloadHistoryItem(item)}
              onDelete={(id) => void handleDeleteHistoryItem(id)}
            />
          )}

          {/* Stage: Akun & Kuota */}
          {stage === 'account' && (
            <RelightAccountView
              user={user}
              siteConfig={siteConfig}
              historyCount={historyItems.length}
              retentionDays={historyRetentionDays}
              theme={theme}
              onChangeTheme={handleChangeTheme}
              onUserUpdated={(updatedUser) => setUser(updatedUser)}
              onOpenHistory={() => {
                setStage('history')
              }}
              onLogout={() => void handleLogout()}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="rs-bottom-nav" aria-label="Navigasi bawah ponsel">
        {navDestinations.map((item) => (
          <button
            key={item.id}
            type="button"
            disabled={processing && stage !== item.id}
            className={`rs-bottom-nav-item${stage === item.id ? ' is-active' : ''}`}
            aria-current={stage === item.id ? 'page' : undefined}
            onClick={() => setStage(item.id)}
          >
            <span className="rs-bottom-nav-icon">
              {item.icon}
              {item.badge !== undefined && (
                <span className="rs-bottom-nav-badge rs-num">{item.badge}</span>
              )}
            </span>
            <span className="rs-bottom-nav-label">{item.shortLabel}</span>
          </button>
        ))}
      </nav>

      {/* Studio Settings Popup / Bottom Sheet */}
      {activeStudioSheet && (
        <div
          className="rs-studio-sheet-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Pengaturan pencahayaan Studio"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeStudioSheet()
          }}
        >
          <div className="rs-studio-sheet">
            <div className="rs-sheet-grabber" aria-hidden="true" />

            <div className="rs-studio-sheet-head">
              <div className="rs-studio-sheet-tabs" role="tablist" aria-label="Kategori pengaturan cahaya">
                {(
                  [
                    { id: 'preset', label: 'Gaya', dot: false },
                    { id: 'main', label: 'Cahaya', dot: hasCustomMain },
                    { id: 'detail', label: 'Bayangan', dot: hasCustomDetail },
                    { id: 'notes', label: 'Arahan', dot: hasNotes },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={activeStudioSheet === tab.id}
                    className={`rs-studio-sheet-tab${activeStudioSheet === tab.id ? ' is-active' : ''}`}
                    onClick={() => setStudioSheet(tab.id)}
                  >
                    <span>{tab.label}</span>
                    {tab.dot && <span className="rs-tool-dot" aria-hidden="true" />}
                  </button>
                ))}
              </div>

              <button
                type="button"
                className="rs-icon-btn rs-sheet-close-btn"
                aria-label="Tutup pengaturan"
                onClick={closeStudioSheet}
              >
                <X size={16} />
              </button>
            </div>

            <div className="rs-studio-sheet-body">
              {activeStudioSheet === 'preset' && (
                <div className="rs-sheet-preset-grid">
                  {presetList.map((preset) => {
                    const isSelected = settings.preset === preset.id
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        className={`rs-sheet-preset-btn${isSelected ? ' is-active' : ''}`}
                        disabled={processing}
                        onClick={() => setSettings((prev) => ({ ...prev, preset: preset.id }))}
                      >
                        <strong>{preset.label}</strong>
                        <span>{preset.description}</span>
                      </button>
                    )
                  })}
                </div>
              )}

              {activeStudioSheet === 'main' && (
                <div className="rs-sheet-controls-stack">
                  <div className="rs-control-group">
                    <span className="rs-control-label">Intensitas Cahaya</span>
                    <div className="rs-seg-grid is-two">
                      {relightOptions.intensity.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className={`rs-seg-btn${settings.intensity === opt.id ? ' is-active' : ''}`}
                          disabled={processing}
                          onClick={() => setSettings((prev) => ({ ...prev, intensity: opt.id }))}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rs-control-group">
                    <span className="rs-control-label">Suhu Warna</span>
                    <div className="rs-seg-grid">
                      {relightOptions.temperature.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className={`rs-seg-btn${settings.temperature === opt.id ? ' is-active' : ''}`}
                          disabled={processing}
                          onClick={() => setSettings((prev) => ({ ...prev, temperature: opt.id }))}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rs-control-group">
                    <span className="rs-control-label">Resolusi Output</span>
                    <div className="rs-seg-grid">
                      {availableResolutions.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className={`rs-seg-btn rs-num${resolution === opt.id ? ' is-active' : ''}`}
                          disabled={processing}
                          onClick={() => {
                            userTouchedResolutionRef.current = true
                            setResolution(opt.id)
                          }}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {activeStudioSheet === 'detail' && (
                <div className="rs-sheet-controls-stack">
                  <div className="rs-control-group">
                    <span className="rs-control-label">Arah Cahaya</span>
                    <div className="rs-seg-grid is-five">
                      {relightOptions.direction.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className={`rs-seg-btn${settings.direction === opt.id ? ' is-active' : ''}`}
                          disabled={processing}
                          onClick={() => setSettings((prev) => ({ ...prev, direction: opt.id }))}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rs-control-group">
                    <span className="rs-control-label">Karakter Bayangan</span>
                    <div className="rs-seg-grid">
                      {relightOptions.shadows.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className={`rs-seg-btn${settings.shadows === opt.id ? ' is-active' : ''}`}
                          disabled={processing}
                          onClick={() => setSettings((prev) => ({ ...prev, shadows: opt.id }))}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rs-control-group">
                    <span className="rs-control-label">Pola Bayangan</span>
                    <div className="rs-seg-grid is-four">
                      {relightOptions.pattern.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className={`rs-seg-btn${settings.pattern === opt.id ? ' is-active' : ''}`}
                          disabled={processing}
                          onClick={() => setSettings((prev) => ({ ...prev, pattern: opt.id }))}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {activeStudioSheet === 'notes' && (
                <div className="rs-sheet-controls-stack">
                  <div className="rs-control-group">
                    <div className="rs-notes-head">
                      <label htmlFor="rs-instructions" className="rs-control-label">
                        Arahan Tambahan (Opsional)
                      </label>
                      {hasNotes && (
                        <button
                          type="button"
                          className="rs-text-link rs-notes-clear"
                          onClick={() => setInstructions('')}
                        >
                          Kosongkan
                        </button>
                      )}
                    </div>
                    <textarea
                      id="rs-instructions"
                      className="rs-textarea"
                      maxLength={4000}
                      value={instructions}
                      onChange={(e) => setInstructions(e.target.value)}
                      placeholder="Contoh: fokuskan sorotan lembut pada wajah dan biarkan latar belakang tetap redup."
                      disabled={processing}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="rs-studio-sheet-foot">
              <div>
                {isModifiedFromDefault && (
                  <button
                    type="button"
                    className="rs-text-link"
                    disabled={processing}
                    onClick={handleResetLightingSettings}
                  >
                    Reset Default
                  </button>
                )}
              </div>

              <div className="rs-studio-sheet-foot-actions">
                <button
                  type="button"
                  className={canProcessNow ? 'rs-secondary-btn' : 'rs-primary-btn'}
                  onClick={closeStudioSheet}
                >
                  <span>Selesai</span>
                </button>
                {canProcessNow && (
                  <button
                    type="button"
                    className="rs-primary-btn"
                    onClick={() => void handleProcess()}
                  >
                    <span>{result ? 'Proses Ulang' : 'Proses Relight'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* iOS Save Sheet */}
      {iosSheet && (
        <div
          className="rs-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Simpan foto iOS"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIosSheet(null)
          }}
        >
          <div className="rs-modal">
            <div className="rs-modal-head">
              <div>
                <strong>Simpan Foto</strong>
                <div className="rs-modal-meta rs-num">
                  {iosSheet.ext.toUpperCase()} ·{' '}
                  {iosSheet.bytes >= 1024 * 1024
                    ? `${(iosSheet.bytes / (1024 * 1024)).toFixed(2)} MB`
                    : `${Math.ceil(iosSheet.bytes / 1024)} KB`}
                </div>
              </div>
              <button
                type="button"
                className="rs-icon-btn"
                aria-label="Tutup"
                onClick={() => setIosSheet(null)}
              >
                <X size={16} />
              </button>
            </div>
            <img src={iosSheet.url} alt={iosSheet.filename} className="rs-modal-preview" />
            <p className="rs-modal-hint">
              Tekan dan tahan gambar di atas lalu pilih <strong>Simpan ke Foto</strong>, atau ketuk tombol di bawah.
            </p>
            <div className="rs-result-actions">
              {canShareFile(iosSheet.file) && (
                <button
                  type="button"
                  className="rs-primary-btn"
                  style={{ flex: 1 }}
                  onClick={() => sharePreparedFile(iosSheet.file, iosSheet.filename)}
                >
                  <Share2 size={15} />
                  <span>Simpan ke Galeri</span>
                </button>
              )}
              <a
                href={iosSheet.url}
                download={iosSheet.filename}
                target="_blank"
                rel="noreferrer"
                className="rs-secondary-btn"
                style={{ flex: 1, textDecoration: 'none' }}
              >
                <Download size={15} />
                <span>Unduh File</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
