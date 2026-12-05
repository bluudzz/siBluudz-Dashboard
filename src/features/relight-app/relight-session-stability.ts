import {
  defaultRelightSettings,
  relightOptions,
  relightPresets,
  type RelightResolution,
  type RelightSettings,
} from '../../../shared/relight.js'

const PRESET_ID_SET = new Set(relightPresets.map((item) => item.id))
const OPTION_ID_SETS = {
  intensity: new Set(relightOptions.intensity.map((item) => item.id)),
  temperature: new Set(relightOptions.temperature.map((item) => item.id)),
  shadows: new Set(relightOptions.shadows.map((item) => item.id)),
  pattern: new Set(relightOptions.pattern.map((item) => item.id)),
  direction: new Set(relightOptions.direction.map((item) => item.id)),
} as const

export type StudioResolutionChoice = 'auto' | Exclude<RelightResolution, '1K'>

export function restoreHistoryEditorState(
  item: {
    preset?: string
    settings?: Partial<RelightSettings> | null
    resolution?: string
    instructions?: string
  },
  allow4k: boolean
): {
  settings: RelightSettings
  resolution: StudioResolutionChoice
  instructions: string
} {
  const rawSettings = item.settings && typeof item.settings === 'object' ? item.settings : {}
  const candidatePreset =
    typeof item.preset === 'string' && PRESET_ID_SET.has(item.preset)
      ? item.preset
      : typeof rawSettings.preset === 'string' && PRESET_ID_SET.has(rawSettings.preset)
        ? rawSettings.preset
        : defaultRelightSettings.preset

  const pickOption = <K extends keyof typeof OPTION_ID_SETS>(key: K): string => {
    const val = rawSettings[key]
    return typeof val === 'string' && OPTION_ID_SETS[key].has(val) ? val : defaultRelightSettings[key]
  }

  const settings: RelightSettings = {
    preset: candidatePreset,
    intensity: pickOption('intensity'),
    temperature: pickOption('temperature'),
    shadows: pickOption('shadows'),
    pattern: pickOption('pattern'),
    direction: pickOption('direction'),
  }

  const resolution: StudioResolutionChoice =
    item.resolution === '4K' && allow4k
      ? '4K'
      : item.resolution === '2K' || (item.resolution === '4K' && !allow4k)
        ? '2K'
        : 'auto'

  const instructions = typeof item.instructions === 'string' ? item.instructions : ''

  return { settings, resolution, instructions }
}

export interface ComparableRelightUser {
  id: string
  username: string
  email: string
  name: string
  isActive: boolean
  dailyLimit: number
  quotaLimit?: number
  usageToday: number
  usageTotal?: number
  remaining: number
  isUnlimited: boolean
  canChangePassword?: boolean
  note?: string
}

export interface ComparableSiteConfig {
  studioTitle: string
  studioSubtitle: string
  loginHeadline: string
  announcement: string
  supportUrl: string
  supportLabel: string
  defaultResolution: 'auto' | '2K' | '4K'
  allow4k: boolean
  allowSelfPasswordChange: boolean
  maintenanceMode: boolean
}

export interface ComparableHeroSample {
  label: string
  beforeUrl: string
  afterUrl: string
}

const DUMMY_ORIGIN = 'https://relight.local'

function parseAmzDateMs(amzDate: string): number | null {
  const match = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/i.exec(amzDate.trim())
  if (!match) return null
  const [, y, mo, d, h, mi, s] = match
  const ms = Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s))
  return Number.isNaN(ms) ? null : ms
}

export function areRelightUsersEqual<T extends ComparableRelightUser>(
  a: T | null,
  b: T | null
): boolean {
  if (a === b) return true
  if (!a || !b) return false
  return (
    a.id === b.id &&
    a.username === b.username &&
    a.email === b.email &&
    a.name === b.name &&
    a.isActive === b.isActive &&
    a.dailyLimit === b.dailyLimit &&
    (a.quotaLimit ?? a.dailyLimit) === (b.quotaLimit ?? b.dailyLimit) &&
    a.usageToday === b.usageToday &&
    (a.usageTotal ?? 0) === (b.usageTotal ?? 0) &&
    a.remaining === b.remaining &&
    a.isUnlimited === b.isUnlimited &&
    (a.canChangePassword ?? true) === (b.canChangePassword ?? true) &&
    (a.note ?? '') === (b.note ?? '')
  )
}

export function areSiteConfigsEqual(a: ComparableSiteConfig, b: ComparableSiteConfig): boolean {
  if (a === b) return true
  return (
    a.studioTitle === b.studioTitle &&
    a.studioSubtitle === b.studioSubtitle &&
    a.loginHeadline === b.loginHeadline &&
    a.announcement === b.announcement &&
    a.supportUrl === b.supportUrl &&
    a.supportLabel === b.supportLabel &&
    a.defaultResolution === b.defaultResolution &&
    a.allow4k === b.allow4k &&
    a.allowSelfPasswordChange === b.allowSelfPasswordChange &&
    a.maintenanceMode === b.maintenanceMode
  )
}

export function areHeroSamplesEqual(
  a: ComparableHeroSample | null,
  b: ComparableHeroSample | null
): boolean {
  if (a === b) return true
  if (!a || !b) return false
  return a.label === b.label && a.beforeUrl === b.beforeUrl && a.afterUrl === b.afterUrl
}

export function isReusablePresignedOrMediaUrl(
  prevUrl: string,
  nextUrl: string,
  nowMs = Date.now(),
  minRemainingMs = 15 * 60_000
): boolean {
  if (prevUrl === nextUrl) return true
  if (!prevUrl || !nextUrl) return false
  if (prevUrl.startsWith('data:') || nextUrl.startsWith('data:')) return prevUrl === nextUrl

  let prevParsed: URL
  let nextParsed: URL
  try {
    prevParsed = new URL(prevUrl, DUMMY_ORIGIN)
    nextParsed = new URL(nextUrl, DUMMY_ORIGIN)
  } catch {
    return false
  }

  if (prevParsed.origin !== nextParsed.origin || prevParsed.pathname !== nextParsed.pathname) {
    return false
  }

  const amzDate = prevParsed.searchParams.get('X-Amz-Date')
  const amzExpires = prevParsed.searchParams.get('X-Amz-Expires')
  if (amzDate && amzExpires) {
    const issuedAtMs = parseAmzDateMs(amzDate)
    const expiresSec = Number(amzExpires)
    if (issuedAtMs !== null && Number.isFinite(expiresSec) && expiresSec > 0) {
      const expiresAtMs = issuedAtMs + expiresSec * 1000
      return expiresAtMs - nowMs > minRemainingMs
    }
  }

  return false
}

export function stripUrlSignatureForIdentity(url: string): string {
  if (!url || url.startsWith('data:') || url.startsWith('blob:')) return url
  try {
    const parsed = new URL(url, DUMMY_ORIGIN)
    let stripped = false
    for (const key of Array.from(parsed.searchParams.keys())) {
      if (/^x-amz-/i.test(key)) {
        parsed.searchParams.delete(key)
        stripped = true
      }
    }
    if (!stripped) return url
    const qs = parsed.searchParams.toString()
    const base = url.startsWith('http://') || url.startsWith('https://')
      ? `${parsed.origin}${parsed.pathname}`
      : parsed.pathname
    return qs ? `${base}?${qs}` : base
  } catch {
    return url
  }
}

export function stabilizeHistoryItems<
  T extends {
    id: string
    beforeUrl: string
    afterUrl: string
    daysRemaining: number
    createdAt?: string
  },
>(prev: T[], next: T[], nowMs = Date.now()): T[] {
  if (next.length === 0) {
    return prev.length === 0 ? prev : next
  }

  const orderedNext =
    next.length <= 1
      ? next
      : next
          .map((item, idx) => {
            const parsed = item.createdAt ? Date.parse(item.createdAt) : Number.NaN
            return { item, idx, ms: Number.isNaN(parsed) ? null : parsed }
          })
          .sort((a, b) => {
            if (a.ms !== null && b.ms !== null && a.ms !== b.ms) {
              return b.ms - a.ms
            }
            return a.idx - b.idx
          })
          .map((entry) => entry.item)

  const prevById = new Map<string, T>()
  for (const item of prev) {
    prevById.set(item.id, item)
  }

  let allSameRefs = prev.length === orderedNext.length
  const merged = orderedNext.map((nextItem, idx) => {
    const prevItem = prevById.get(nextItem.id)
    if (!prevItem) {
      allSameRefs = false
      return nextItem
    }
    const beforeUrl = isReusablePresignedOrMediaUrl(prevItem.beforeUrl, nextItem.beforeUrl, nowMs)
      ? prevItem.beforeUrl
      : nextItem.beforeUrl
    const afterUrl = isReusablePresignedOrMediaUrl(prevItem.afterUrl, nextItem.afterUrl, nowMs)
      ? prevItem.afterUrl
      : nextItem.afterUrl

    if (
      beforeUrl === prevItem.beforeUrl &&
      afterUrl === prevItem.afterUrl &&
      prevItem.daysRemaining === nextItem.daysRemaining
    ) {
      if (prev[idx] !== prevItem) {
        allSameRefs = false
      }
      return prevItem
    }

    allSameRefs = false
    return {
      ...nextItem,
      beforeUrl,
      afterUrl,
    }
  })

  return allSameRefs ? prev : merged
}
