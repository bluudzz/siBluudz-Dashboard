import { Router } from 'express'
import { randomBytes, randomUUID } from 'node:crypto'
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { dataDirectory, db, getNineRouterConfig, getSetting, setSetting } from '../db.js'
import {
  hashPassword,
  hashToken,
  isValidEmail,
  matchesAllowedOrigin,
  normalizeEmail,
  parseCookies,
  rateLimitAuth,
  requireAdmin,
  requireSameOrigin,
  sessionDurationMs,
  verifyPassword,
  verifyPasswordConstantTime,
} from '../middleware/auth.js'
import {
  checkLoginLockout,
  clearLoginFailures,
  recordLoginFailure,
} from '../security.js'
import { sanitizeNineRouterError } from '../ninerouter-security.js'
import {
  buildRelightPrompt,
  defaultRelightSettings,
  normalizeRelightSettings,
  RELIGHT_PROMPT_VERSION,
  relightOptions,
  relightPresets,
} from '../../shared/relight.js'
import {
  hasUnwantedImageMetadata,
  stripImageMetadataBuffer,
  stripImageMetadataDataUrl,
} from '../image-metadata.js'
import {
  buildR2ObjectKey,
  buildR2ReadUrl,
  deleteR2Object,
  getPublicRelightR2Config,
  getR2Object,
  getRelightR2Config,
  isRelightR2Active,
  isRelightR2Configured,
  mergeRelightR2Draft,
  putR2Object,
  testRelightR2Connection,
  updateRelightR2Config,
} from '../relight-r2.js'
import {
  callNineRouterImageEdit,
  fetchNineRouterImageModels,
  getCachedImageModels,
  getImageModelName,
} from './ai.routes.js'
import { GENERATED_RETENTION_DAYS, relightHistoryDirectory } from '../generated-cleanup.js'

const RELIGHT_COOKIE_NAME = 'relight_session'
const RELIGHT_DEFAULT_LIMIT_KEY = 'relight_default_daily_limit'
const RELIGHT_IMAGE_MODEL_KEY = 'relight_standalone_image_model'
const RELIGHT_SITE_CONFIG_KEY = 'relight_standalone_site_config'
const USERNAME_PATTERN = /^[a-zA-Z0-9_.-]{3,30}$/
const PRESET_IDS = new Set(relightPresets.map((preset) => preset.id))
const PRESET_LABEL_MAP = new Map(relightPresets.map((preset) => [preset.id, preset.label]))
const INTENSITY_IDS = new Set(relightOptions.intensity.map((opt) => opt.id))
const HISTORY_ID_PATTERN = /^[a-zA-Z0-9-]{8,64}$/
const DAY_MS = 24 * 60 * 60 * 1000
const LOCKED_PASSWORD_USERNAMES = new Set(['test'])

function isPasswordChangeLocked(username) {
  return LOCKED_PASSWORD_USERNAMES.has(String(username || '').trim().toLowerCase())
}

const DEFAULT_RELIGHT_SITE_CONFIG = {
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

export const relightSamplesDir = path.join(dataDirectory, 'relight-samples')
export const relightHistoryDir = relightHistoryDirectory

function sanitizeSupportUrl(raw) {
  const trimmed = String(raw || '').trim().slice(0, 240)
  if (!trimmed) return ''
  if (/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(trimmed)) return trimmed
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString()
    }
  } catch {
    return null
  }
  return null
}

function getRelightSiteConfig() {
  const raw = getSetting(RELIGHT_SITE_CONFIG_KEY, '')
  let saved = {}
  if (raw) {
    try {
      saved = JSON.parse(raw) || {}
    } catch {
      saved = {}
    }
  }
  const cleanTitle = String(saved.studioTitle ?? DEFAULT_RELIGHT_SITE_CONFIG.studioTitle).trim().slice(0, 60)
  const cleanSubtitle = String(saved.studioSubtitle ?? DEFAULT_RELIGHT_SITE_CONFIG.studioSubtitle).trim().slice(0, 80)
  const cleanHeadline = String(saved.loginHeadline ?? DEFAULT_RELIGHT_SITE_CONFIG.loginHeadline).trim().slice(0, 120)
  const cleanSupportLabel = String(saved.supportLabel ?? DEFAULT_RELIGHT_SITE_CONFIG.supportLabel).trim().slice(0, 40)
  const supportUrl = sanitizeSupportUrl(saved.supportUrl) || ''
  const defaultResolution = ['auto', '2K', '4K'].includes(saved.defaultResolution) ? saved.defaultResolution : 'auto'
  const allow4k = saved.allow4k !== false
  return {
    studioTitle: cleanTitle || DEFAULT_RELIGHT_SITE_CONFIG.studioTitle,
    studioSubtitle: cleanSubtitle,
    loginHeadline: cleanHeadline || DEFAULT_RELIGHT_SITE_CONFIG.loginHeadline,
    announcement: String(saved.announcement ?? '').trim().slice(0, 280),
    supportUrl,
    supportLabel: cleanSupportLabel || DEFAULT_RELIGHT_SITE_CONFIG.supportLabel,
    defaultResolution: !allow4k && defaultResolution === '4K' ? '2K' : defaultResolution,
    allow4k,
    allowSelfPasswordChange: saved.allowSelfPasswordChange !== false,
    maintenanceMode: Boolean(saved.maintenanceMode),
  }
}

function updateRelightSiteConfig(patch = {}) {
  const current = getRelightSiteConfig()
  const next = { ...current }
  if (typeof patch.studioTitle === 'string') {
    const v = patch.studioTitle.trim().slice(0, 60)
    next.studioTitle = v || DEFAULT_RELIGHT_SITE_CONFIG.studioTitle
  }
  if (typeof patch.studioSubtitle === 'string') {
    next.studioSubtitle = patch.studioSubtitle.trim().slice(0, 80)
  }
  if (typeof patch.loginHeadline === 'string') {
    const v = patch.loginHeadline.trim().slice(0, 120)
    next.loginHeadline = v || DEFAULT_RELIGHT_SITE_CONFIG.loginHeadline
  }
  if (typeof patch.announcement === 'string') {
    next.announcement = patch.announcement.trim().slice(0, 280)
  }
  if (typeof patch.supportLabel === 'string') {
    const v = patch.supportLabel.trim().slice(0, 40)
    next.supportLabel = v || DEFAULT_RELIGHT_SITE_CONFIG.supportLabel
  }
  if (patch.supportUrl !== undefined) {
    const sanitized = sanitizeSupportUrl(patch.supportUrl)
    if (sanitized === null) {
      throw new Error('Link kontak admin harus berupa URL https:// atau mailto: yang valid.')
    }
    next.supportUrl = sanitized
  }
  if (typeof patch.allow4k === 'boolean') {
    next.allow4k = patch.allow4k
  }
  if (patch.defaultResolution !== undefined) {
    if (!['auto', '2K', '4K'].includes(patch.defaultResolution)) {
      throw new Error('Resolusi default harus auto, 2K, atau 4K.')
    }
    next.defaultResolution = patch.defaultResolution
  }
  if (!next.allow4k && next.defaultResolution === '4K') {
    next.defaultResolution = '2K'
  }
  if (typeof patch.allowSelfPasswordChange === 'boolean') {
    next.allowSelfPasswordChange = patch.allowSelfPasswordChange
  }
  if (typeof patch.maintenanceMode === 'boolean') {
    next.maintenanceMode = patch.maintenanceMode
  }
  setSetting(RELIGHT_SITE_CONFIG_KEY, JSON.stringify(next))
  return next
}

function getRelightOrigin(overrideOrigin) {
  return String(overrideOrigin || process.env.RELIGHT_APP_ORIGIN || 'https://relight.sibluudz.my.id').replace(/\/+$/, '')
}

function setRelightSessionCookie(res, token) {
  res.cookie(RELIGHT_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: sessionDurationMs,
  })
}

function clearRelightSessionCookie(res) {
  res.clearCookie(RELIGHT_COOKIE_NAME, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
  })
}

function getDefaultDailyLimit() {
  const parsed = Number.parseInt(getSetting(RELIGHT_DEFAULT_LIMIT_KEY, '10'), 10)
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : 10
}

function getStandaloneImageModel() {
  return String(getSetting(RELIGHT_IMAGE_MODEL_KEY, '') || '').trim()
}

function formatRelightUser(user) {
  const usageRow = db
    .prepare(
      `select
         count(*) as usage_total,
         coalesce(sum(case when date(created_at, '+7 hours') = date('now', '+7 hours') then 1 else 0 end), 0) as usage_today
       from relight_usage_logs
       where user_id = ?`
    )
    .get(user.id)
  const usageTotal = Number(usageRow?.usage_total || 0)
  const usageToday = Number(usageRow?.usage_today || 0)
  const quotaLimit = Number.isInteger(user.daily_limit) ? user.daily_limit : getDefaultDailyLimit()
  const isUnlimited = quotaLimit >= 9999
  const remaining = isUnlimited ? 9999 : Math.max(0, quotaLimit - usageTotal)

  return {
    id: user.id,
    username: user.username,
    email: user.email || '',
    name: user.name || '',
    isActive: Boolean(user.is_active),
    dailyLimit: quotaLimit,
    quotaLimit,
    usageToday,
    usageTotal,
    remaining,
    isUnlimited,
    canChangePassword: !isPasswordChangeLocked(user.username),
    note: user.note || '',
    lastLoginAt: user.last_login_at || '',
    createdAt: user.created_at || '',
  }
}

function readRelightSessionUser(req) {
  const token = parseCookies(req.headers.cookie)[RELIGHT_COOKIE_NAME]
  if (!token) return null
  const tokenHash = hashToken(token)
  const row = db
    .prepare(
      `select u.*
       from relight_sessions s
       join relight_users u on u.id = s.user_id
       where s.token_hash = ? and s.expires_at > ?`
    )
    .get(tokenHash, Date.now())
  if (!row || row.is_active !== 1) return null
  return { user: row, tokenHash }
}

function buildSampleSummaryMap(samplesDir) {
  const rows = db.prepare('select * from relight_preset_samples').all()
  const map = new Map(rows.map((r) => [r.preset_id, r]))
  return relightPresets.map((preset) => {
    const row = map.get(preset.id)
    const ver = row?.updated_at ? `?v=${encodeURIComponent(row.updated_at)}` : ''
    const hasCustomBefore = Boolean(row?.before_filename)
    const hasCustomAfter = Boolean(row?.after_filename)
    return {
      id: preset.id,
      label: preset.label,
      description: preset.description,
      hasCustomBefore,
      hasCustomAfter,
      beforeUrl: hasCustomBefore && samplesDir ? `/api/relight/samples/${preset.id}/before${ver}` : '',
      afterUrl: hasCustomAfter && samplesDir ? `/api/relight/samples/${preset.id}/after${ver}` : '',
      updatedAt: row?.updated_at || '',
    }
  })
}

async function processImageBufferToSampleFile(inputBuffer, targetPath) {
  const outputBuffer = await sharp(inputBuffer, { limitInputPixels: 40_000_000 })
    .rotate()
    .resize({ width: 1200, height: 1500, fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 88 })
    .toBuffer()

  await mkdir(path.dirname(targetPath), { recursive: true })
  await writeFile(targetPath, outputBuffer)
}

async function processSampleImageToFile(dataUri, targetPath) {
  if (typeof dataUri !== 'string' || !/^data:image\/(png|jpe?g|webp);base64,/i.test(dataUri)) {
    throw new Error('Format foto contoh harus PNG, JPG, atau WEBP.')
  }
  const encoded = dataUri.slice(dataUri.indexOf(',') + 1)
  if (encoded.length > 12 * 1024 * 1024 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
    throw new Error('Foto contoh tidak valid atau melebihi 8 MB.')
  }
  const inputBuffer = Buffer.from(encoded, 'base64')
  if (!inputBuffer.length || inputBuffer.length > 8 * 1024 * 1024) {
    throw new Error('Ukuran foto contoh maksimal 8 MB.')
  }
  await processImageBufferToSampleFile(inputBuffer, targetPath)
}

async function saveGeneratedImageToSampleFile(imageStr, targetPath) {
  if (typeof imageStr !== 'string' || !imageStr) {
    throw new Error('Model tidak mengembalikan gambar hasil generate.')
  }
  if (/^data:image\//i.test(imageStr)) {
    const encoded = imageStr.slice(imageStr.indexOf(',') + 1)
    const buffer = Buffer.from(encoded, 'base64')
    if (!buffer.length) throw new Error('Data gambar hasil generate kosong.')
    await processImageBufferToSampleFile(buffer, targetPath)
    return
  }
  if (/^https?:\/\//i.test(imageStr)) {
    const res = await fetch(imageStr, { signal: AbortSignal.timeout(30_000) })
    if (!res.ok) throw new Error(`Gagal mengunduh gambar hasil generate (${res.status}).`)
    const buffer = Buffer.from(await res.arrayBuffer())
    if (!buffer.length) throw new Error('Gambar hasil generate kosong.')
    await processImageBufferToSampleFile(buffer, targetPath)
    return
  }
  throw new Error('Format output gambar model tidak didukung.')
}

async function resolveActiveRelightImageModel(deps = {}) {
  let activeModel = getStandaloneImageModel() || getImageModelName()
  if (!activeModel) {
    const models = deps.resolveImageModels
      ? await deps.resolveImageModels()
      : await fetchNineRouterImageModels().catch(() => getCachedImageModels())
    activeModel = models[0] || 'ag/gemini-3.1-flash-image'
  }
  return activeModel
}

function formatSqliteUtc(ms) {
  return new Date(ms).toISOString().slice(0, 19).replace('T', ' ')
}

function parseSqliteUtcMs(raw) {
  if (!raw) return Date.now()
  const iso = String(raw).includes('T') ? String(raw) : `${String(raw).replace(' ', 'T')}Z`
  const ms = Date.parse(iso)
  return Number.isNaN(ms) ? Date.now() : ms
}

function formatToMime(format) {
  const f = String(format || '').toLowerCase()
  if (f === 'jpeg' || f === 'jpg') return 'image/jpeg'
  if (f === 'webp') return 'image/webp'
  return 'image/png'
}

function mimeToFormat(mime) {
  const m = String(mime || '').toLowerCase()
  if (m.includes('jpeg') || m.includes('jpg')) return 'jpeg'
  if (m.includes('webp')) return 'webp'
  return 'png'
}

function mimeToExtension(mime) {
  const fmt = mimeToFormat(mime)
  return fmt === 'jpeg' ? 'jpg' : fmt
}

async function decodeImageBuffer(imageStr) {
  if (typeof imageStr !== 'string' || !imageStr) {
    throw new Error('Data gambar hasil relight kosong.')
  }
  let buffer
  if (/^data:image\//i.test(imageStr)) {
    const encoded = imageStr.slice(imageStr.indexOf(',') + 1)
    buffer = Buffer.from(encoded, 'base64')
  } else if (/^https?:\/\//i.test(imageStr)) {
    const res = await fetch(imageStr, { signal: AbortSignal.timeout(30_000) })
    if (!res.ok) throw new Error(`Gagal mengunduh gambar hasil generate (${res.status}).`)
    buffer = Buffer.from(await res.arrayBuffer())
  } else {
    throw new Error('Format output gambar model tidak didukung.')
  }
  if (!buffer.length) throw new Error('Data gambar hasil generate kosong.')
  const meta = await sharp(buffer, { limitInputPixels: 40_000_000 }).metadata()
  return {
    buffer,
    mimeType: formatToMime(meta.format),
    width: meta.width ?? null,
    height: meta.height ?? null,
  }
}

async function deleteRelightHistoryFiles(row, historyDir) {
  if (!row) return
  if (row.storage_provider === 'r2') {
    const r2Cfg = getRelightR2Config()
    if (isRelightR2Configured(r2Cfg)) {
      await Promise.all(
        [row.before_filename, row.after_filename]
          .filter(Boolean)
          .map((key) =>
            deleteR2Object(r2Cfg, key).catch((err) => {
              console.warn(`Gagal menghapus file R2 (${key}):`, err?.message || err)
            })
          )
      )
    }
    return
  }

  for (const filename of [row.before_filename, row.after_filename]) {
    if (filename && path.basename(filename) === filename) {
      await unlink(path.join(historyDir, filename)).catch((err) => {
        if (err?.code !== 'ENOENT') throw err
      })
    }
  }
}

function formatRelightHistoryRow(row, nowMs = Date.now(), r2Cfg = getRelightR2Config()) {
  const createdMs = parseSqliteUtcMs(row.created_at)
  const retentionMs = GENERATED_RETENTION_DAYS * DAY_MS
  const expiresMs = createdMs + retentionMs
  const daysRemaining = Math.max(1, Math.ceil((expiresMs - nowMs) / DAY_MS))
  let parsedSettings = {}
  try {
    parsedSettings = JSON.parse(row.settings_json || '{}')
  } catch {
    parsedSettings = {}
  }
  const preset = PRESET_IDS.has(row.preset)
    ? row.preset
    : PRESET_IDS.has(parsedSettings?.preset)
      ? parsedSettings.preset
      : defaultRelightSettings.preset
  const safeRaw = parsedSettings && typeof parsedSettings === 'object' ? parsedSettings : {}
  const sanitizedSettings = {
    preset,
    intensity: INTENSITY_IDS.has(safeRaw.intensity) ? safeRaw.intensity : defaultRelightSettings.intensity,
    temperature: relightOptions.temperature.some((o) => o.id === safeRaw.temperature)
      ? safeRaw.temperature
      : defaultRelightSettings.temperature,
    shadows: relightOptions.shadows.some((o) => o.id === safeRaw.shadows)
      ? safeRaw.shadows
      : defaultRelightSettings.shadows,
    pattern: relightOptions.pattern.some((o) => o.id === safeRaw.pattern)
      ? safeRaw.pattern
      : defaultRelightSettings.pattern,
    direction: relightOptions.direction.some((o) => o.id === safeRaw.direction)
      ? safeRaw.direction
      : defaultRelightSettings.direction,
  }
  const versionParam = row.created_at ? `?v=${encodeURIComponent(row.created_at)}` : ''
  const beforeFallbackUrl = row.before_filename ? `/api/relight/history/${row.id}/image/before${versionParam}` : ''
  const afterFallbackUrl = row.after_filename ? `/api/relight/history/${row.id}/image/after${versionParam}` : ''

  const useR2 = row.storage_provider === 'r2' && isRelightR2Configured(r2Cfg)
  const beforeUrl = useR2
    ? row.before_filename
      ? buildR2ReadUrl(r2Cfg, row.before_filename)
      : ''
    : beforeFallbackUrl
  const afterUrl = useR2
    ? row.after_filename
      ? buildR2ReadUrl(r2Cfg, row.after_filename)
      : ''
    : afterFallbackUrl

  return {
    id: row.id,
    preset,
    presetLabel: PRESET_LABEL_MAP.get(preset) || preset,
    settings: sanitizedSettings,
    instructions: row.instructions || '',
    resolution: row.resolution || '',
    model: row.model || '',
    sourceName: row.source_name || '',
    width: Number.isInteger(row.width) ? row.width : null,
    height: Number.isInteger(row.height) ? row.height : null,
    beforeUrl,
    afterUrl,
    beforeFallbackUrl,
    afterFallbackUrl,
    storageProvider: useR2 ? 'r2' : 'local',
    afterFormat: mimeToFormat(row.after_mime),
    createdAt: new Date(createdMs).toISOString(),
    expiresAt: new Date(expiresMs).toISOString(),
    daysRemaining,
  }
}

async function saveRelightHistoryEntry({
  historyDir,
  userId,
  settings,
  instructions,
  resolution,
  model,
  sourceName,
  sourceBuffer,
  sourceMime,
  resultImageStr,
  cleanAfter = null,
}) {
  const id = randomUUID()
  const afterDecoded = cleanAfter || (await decodeImageBuffer(resultImageStr))
  const cleanBeforeMime = formatToMime(mimeToFormat(sourceMime))
  const beforeFilename = `${id}-before.${mimeToExtension(cleanBeforeMime)}`
  const afterFilename = `${id}-after.${mimeToExtension(afterDecoded.mimeType)}`

  const r2Cfg = getRelightR2Config()
  let storageProvider = 'local'
  let storedBefore = beforeFilename
  let storedAfter = afterFilename

  if (isRelightR2Active(r2Cfg)) {
    const beforeKey = buildR2ObjectKey(r2Cfg.prefix, userId, beforeFilename)
    const afterKey = buildR2ObjectKey(r2Cfg.prefix, userId, afterFilename)
    try {
      await Promise.all([
        putR2Object(r2Cfg, beforeKey, sourceBuffer, cleanBeforeMime),
        putR2Object(r2Cfg, afterKey, afterDecoded.buffer, afterDecoded.mimeType),
      ])
      storageProvider = 'r2'
      storedBefore = beforeKey
      storedAfter = afterKey
    } catch (r2Err) {
      console.warn('Upload riwayat ke Cloudflare R2 gagal, beralih ke penyimpanan lokal:', r2Err?.message || r2Err)
    }
  }

  if (storageProvider === 'local') {
    await mkdir(historyDir, { recursive: true })
    await writeFile(path.join(historyDir, beforeFilename), sourceBuffer)
    await writeFile(path.join(historyDir, afterFilename), afterDecoded.buffer)
  }

  const preset = String(settings?.preset || 'strobist')
  db.prepare(
    `insert into relight_history (
       id, user_id, preset, settings_json, instructions, resolution, model, source_name,
       before_filename, before_mime, after_filename, after_mime, width, height, storage_provider
     ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    userId,
    preset,
    JSON.stringify(settings || {}),
    String(instructions || '').slice(0, 4000),
    resolution || '',
    model || '',
    String(sourceName || '').slice(0, 140),
    storedBefore,
    cleanBeforeMime,
    storedAfter,
    afterDecoded.mimeType,
    afterDecoded.width,
    afterDecoded.height,
    storageProvider
  )

  const savedRow = db.prepare('select * from relight_history where id = ?').get(id)
  return savedRow ? formatRelightHistoryRow(savedRow, Date.now(), r2Cfg) : null
}

function getHeroSampleSummary(samplesDir) {
  const list = buildSampleSummaryMap(samplesDir)
  const strobist = list.find((s) => s.id === 'strobist' && s.hasCustomBefore && s.hasCustomAfter)
  const firstComplete = strobist || list.find((s) => s.hasCustomBefore && s.hasCustomAfter)
  if (!firstComplete) return null
  return {
    label: firstComplete.label,
    beforeUrl: firstComplete.beforeUrl,
    afterUrl: firstComplete.afterUrl,
  }
}

export function createRelightPublicRouter(deps = {}) {
  const router = Router()
  const samplesDir = deps.samplesDir || relightSamplesDir
  const historyDir = deps.historyDir || relightHistoryDir

  const requireRelightSameOrigin = (req, res, next) => {
    if (!matchesAllowedOrigin(req, [getRelightOrigin(deps.relightOrigin)])) {
      return res.status(403).json({ error: 'Permintaan lintas situs ditolak.' })
    }
    next()
  }

  const requireRelightUser = (req, res, next) => {
    const session = readRelightSessionUser(req)
    if (!session) {
      clearRelightSessionCookie(res)
      return res.status(401).json({ error: 'Silakan masuk dengan akun Relight Studio Anda.' })
    }
    req.relightUser = session.user
    req.relightSessionTokenHash = session.tokenHash
    next()
  }

  router.get('/auth/me', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate')
    const heroSample = getHeroSampleSummary(samplesDir)
    const siteConfig = getRelightSiteConfig()
    const session = readRelightSessionUser(req)
    if (!session) {
      if (parseCookies(req.headers.cookie)[RELIGHT_COOKIE_NAME]) {
        clearRelightSessionCookie(res)
      }
      return res.json({ authenticated: false, heroSample, siteConfig })
    }
    res.json({ authenticated: true, user: formatRelightUser(session.user), heroSample, siteConfig })
  })

  router.post('/auth/login', requireRelightSameOrigin, rateLimitAuth, async (req, res, next) => {
    try {
      const identifier = String(req.body?.identifier || '').trim().toLowerCase().slice(0, 254)
      const password = typeof req.body?.password === 'string' ? req.body.password.slice(0, 256) : ''

      if (!identifier || !password) {
        return res.status(400).json({ error: 'Username/email dan kata sandi wajib diisi.' })
      }

      const lockState = checkLoginLockout(req, `relight:${identifier}`)
      if (lockState.locked) {
        res.setHeader('Retry-After', String(lockState.retryAfterSec))
        const minutes = Math.max(1, Math.ceil(lockState.retryAfterSec / 60))
        return res.status(429).json({
          error: `Terlalu banyak percobaan login gagal. Coba kembali dalam ${minutes} menit.`,
        })
      }

      const user = db
        .prepare('select * from relight_users where lower(username) = ? or lower(email) = ?')
        .get(identifier, identifier)

      const passwordMatched = await verifyPasswordConstantTime(password, user?.password_hash)
      if (!user || !passwordMatched) {
        recordLoginFailure(req, `relight:${identifier}`)
        return res.status(401).json({ error: 'Username/email atau kata sandi salah.' })
      }

      if (user.is_active !== 1) {
        return res.status(403).json({ error: 'Akun Anda sedang dinonaktifkan oleh administrator.' })
      }

      clearLoginFailures(req, `relight:${identifier}`)
      const now = Date.now()
      db.prepare('delete from relight_sessions where expires_at <= ?').run(now)
      const token = randomBytes(32).toString('base64url')
      db.prepare('insert into relight_sessions (token_hash, user_id, expires_at) values (?, ?, ?)').run(
        hashToken(token),
        user.id,
        now + sessionDurationMs
      )
      db.prepare(`update relight_users set last_login_at = datetime('now') where id = ?`).run(user.id)
      setRelightSessionCookie(res, token)

      const freshUser = db.prepare('select * from relight_users where id = ?').get(user.id)
      res.json({ user: formatRelightUser(freshUser) })
    } catch (error) {
      next(error)
    }
  })

  router.post('/auth/logout', requireRelightSameOrigin, (req, res) => {
    const token = parseCookies(req.headers.cookie)[RELIGHT_COOKIE_NAME]
    if (token) {
      db.prepare('delete from relight_sessions where token_hash = ?').run(hashToken(token))
    }
    clearRelightSessionCookie(res)
    res.status(204).end()
  })

  router.get('/samples/:presetId/:side', async (req, res) => {
    const { presetId, side } = req.params
    if (!PRESET_IDS.has(presetId) || !['before', 'after'].includes(side)) {
      return res.status(404).end()
    }
    const row = db
      .prepare('select before_filename, after_filename from relight_preset_samples where preset_id = ?')
      .get(presetId)
    const filename = side === 'before' ? row?.before_filename : row?.after_filename
    if (!filename || path.basename(filename) !== filename) {
      return res.status(404).end()
    }
    try {
      const content = await readFile(path.join(samplesDir, filename))
      res.setHeader('Content-Type', 'image/jpeg')
      res.setHeader('Cache-Control', 'public, max-age=3600')
      res.setHeader('X-Content-Type-Options', 'nosniff')
      res.end(content)
    } catch {
      res.status(404).end()
    }
  })

  router.patch('/account/profile', requireRelightSameOrigin, requireRelightUser, (req, res) => {
    const rawName = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 120) : undefined
    const rawEmail = typeof req.body?.email === 'string' ? normalizeEmail(req.body.email) : undefined

    const updates = {}
    if (rawName !== undefined) {
      updates.name = rawName || req.relightUser.username
    }
    if (rawEmail !== undefined) {
      if (rawEmail && !isValidEmail(rawEmail)) {
        return res.status(400).json({ error: 'Format email tidak valid.' })
      }
      if (rawEmail) {
        const dup = db
          .prepare('select id from relight_users where lower(email) = ? and id != ?')
          .get(rawEmail, req.relightUser.id)
        if (dup) {
          return res.status(409).json({ error: 'Email tersebut sudah terdaftar di akun lain.' })
        }
      }
      updates.email = rawEmail || null
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'Tidak ada perubahan profil yang dikirim.' })
    }

    const assignments = Object.keys(updates)
      .map((field) => `${field} = @${field}`)
      .join(', ')
    db.prepare(`update relight_users set ${assignments}, updated_at = datetime('now') where id = @id`).run({
      ...updates,
      id: req.relightUser.id,
    })

    const updated = db.prepare('select * from relight_users where id = ?').get(req.relightUser.id)
    res.json({ user: formatRelightUser(updated) })
  })

  router.post('/account/password', requireRelightSameOrigin, requireRelightUser, async (req, res, next) => {
    try {
      if (isPasswordChangeLocked(req.relightUser.username)) {
        return res.status(403).json({ error: 'Kata sandi untuk akun @test dikunci dan tidak dapat diubah.' })
      }
      const siteConfig = getRelightSiteConfig()
      if (!siteConfig.allowSelfPasswordChange) {
        return res.status(403).json({ error: 'Perubahan kata sandi mandiri sedang dinonaktifkan oleh administrator.' })
      }

      const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : ''
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : ''

      if (!currentPassword || !newPassword) {
        return res.status(400).json({ error: 'Kata sandi saat ini dan kata sandi baru wajib diisi.' })
      }
      if (newPassword.length < 6 || newPassword.length > 200) {
        return res.status(400).json({ error: 'Kata sandi baru minimal 6 karakter.' })
      }

      const fresh = db.prepare('select * from relight_users where id = ?').get(req.relightUser.id)
      if (!fresh || !(await verifyPassword(currentPassword, fresh.password_hash))) {
        return res.status(401).json({ error: 'Kata sandi saat ini tidak sesuai.' })
      }

      const passwordHash = await hashPassword(newPassword)
      db.prepare(`update relight_users set password_hash = ?, updated_at = datetime('now') where id = ?`).run(
        passwordHash,
        req.relightUser.id
      )
      db.prepare('delete from relight_sessions where user_id = ? and token_hash != ?').run(
        req.relightUser.id,
        req.relightSessionTokenHash || ''
      )

      res.json({ success: true, message: 'Kata sandi Anda berhasil diperbarui.' })
    } catch (error) {
      next(error)
    }
  })

  router.get('/presets', requireRelightUser, (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate')
    const { apiKey } = getNineRouterConfig()
    res.json({
      configured: Boolean(apiKey),
      presets: buildSampleSummaryMap(samplesDir),
      user: formatRelightUser(req.relightUser),
      siteConfig: getRelightSiteConfig(),
    })
  })

  router.post('/process', requireRelightSameOrigin, requireRelightUser, async (req, res) => {
    try {
      const siteConfig = getRelightSiteConfig()
      if (siteConfig.maintenanceMode) {
        return res.status(503).json({
          error: 'Relight Studio sedang dalam pemeliharaan terjadwal. Silakan coba kembali beberapa saat lagi.',
        })
      }

      const config = getNineRouterConfig()
      if (!config.apiKey) {
        return res.status(503).json({ error: 'Layanan AI 9router belum dikonfigurasi oleh admin.' })
      }

      const formatted = formatRelightUser(req.relightUser)
      if (!formatted.isUnlimited && formatted.usageTotal >= formatted.quotaLimit) {
        return res.status(429).json({
          error: `Saldo kuota Relight Anda (${formatted.quotaLimit} foto) sudah habis. Hubungi admin untuk isi ulang saldo.`,
          usage: {
            usageToday: formatted.usageToday,
            usageTotal: formatted.usageTotal,
            dailyLimit: formatted.quotaLimit,
            quotaLimit: formatted.quotaLimit,
            remaining: 0,
          },
        })
      }

      const {
        sourceImage,
        sourceName = '',
        settings = {},
        instructions = '',
        resolution: requestedResolution,
      } = req.body || {}
      if (requestedResolution !== undefined && !['1K', '2K', '4K'].includes(requestedResolution)) {
        return res.status(400).json({ error: 'Resolusi harus 1K, 2K, atau 4K.' })
      }
      if (!siteConfig.allow4k && requestedResolution === '4K') {
        return res.status(400).json({ error: 'Resolusi 4K sedang dinonaktifkan oleh administrator.' })
      }
      if (typeof sourceImage !== 'string' || !/^data:image\/(png|jpe?g|webp);base64,/.test(sourceImage)) {
        return res.status(400).json({ error: 'Unggah foto sumber PNG, JPG, atau WEBP.' })
      }
      if (typeof instructions !== 'string') {
        return res.status(400).json({ error: 'Arahan tambahan tidak valid.' })
      }

      let normalizedSettings
      let prompt
      let sourceBuffer
      let sourceMetadata
      try {
        normalizedSettings = normalizeRelightSettings(settings)
        prompt = buildRelightPrompt(normalizedSettings, instructions, requestedResolution)
        const encoded = sourceImage.slice(sourceImage.indexOf(',') + 1)
        if (encoded.length > 8 * 1024 * 1024 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
          throw new Error('Foto sumber tidak valid atau melebihi 6 MB.')
        }
        sourceBuffer = Buffer.from(encoded, 'base64')
        if (sourceBuffer.length > 6 * 1024 * 1024) {
          throw new Error('Ukuran foto maksimal 6 MB.')
        }
        sourceMetadata = await sharp(sourceBuffer, { limitInputPixels: 40_000_000 }).metadata()
        if (!['png', 'jpeg', 'webp'].includes(sourceMetadata.format) || (sourceMetadata.pages || 1) > 1) {
          throw new Error('Gunakan satu foto PNG/JPG/WEBP statis.')
        }
      } catch (validationErr) {
        return res.status(400).json({
          error: /Pengaturan|Arahan|foto|Foto|Gunakan|Ukuran/.test(validationErr.message)
            ? validationErr.message
            : 'Foto tidak dapat dibaca. Unggah ulang PNG/JPG/WEBP yang valid (maksimal 40 megapiksel).',
        })
      }

      const activeModel = await resolveActiveRelightImageModel(deps)

      const resolution = /^(ag|antigravity)\/gemini-.*image/i.test(activeModel)
        ? requestedResolution === '4K'
          ? '4K'
          : '2K'
        : requestedResolution
      const quality = /^(cx|codex)\//i.test(activeModel) ? 'high' : undefined

      const { image, model: usedModel, output, warning } = deps.callImageEdit
        ? await deps.callImageEdit({
            ...config,
            sceneImage: sourceImage,
            prompt,
            model: activeModel,
            resolution,
            quality,
          })
        : await callNineRouterImageEdit({
            sceneImage: sourceImage,
            prompt,
            model: activeModel,
            resolution,
            quality,
          })

      const cleanedAfter = await stripImageMetadataDataUrl(image, { allowRemoteFetch: true }).catch(() => null)
      const cleanImage = cleanedAfter?.image || image
      const cleanOutput =
        cleanedAfter && output
          ? {
              ...output,
              width: cleanedAfter.width ?? output.width,
              height: cleanedAfter.height ?? output.height,
              bytes: cleanedAfter.buffer.length,
              format: cleanedAfter.format,
            }
          : output

      db.prepare(
        `insert into relight_usage_logs (id, user_id, preset, model, resolution)
         values (?, ?, ?, ?, ?)`
      ).run(
        randomUUID(),
        req.relightUser.id,
        normalizedSettings.preset,
        usedModel || activeModel,
        resolution || ''
      )

      let historyItem = null
      try {
        historyItem = await saveRelightHistoryEntry({
          historyDir,
          userId: req.relightUser.id,
          settings: normalizedSettings,
          instructions,
          resolution: resolution || '',
          model: usedModel || activeModel,
          sourceName: typeof sourceName === 'string' ? sourceName.trim().slice(0, 140) : '',
          sourceBuffer,
          sourceMime: formatToMime(sourceMetadata.format),
          resultImageStr: cleanImage,
          cleanAfter: cleanedAfter,
        })
      } catch (historyErr) {
        console.warn('Gagal menyimpan riwayat Relight:', historyErr?.message || historyErr)
      }

      const updatedUsageToday = formatted.usageToday + 1
      const updatedUsageTotal = formatted.usageTotal + 1
      const remaining = formatted.isUnlimited ? 9999 : Math.max(0, formatted.quotaLimit - updatedUsageTotal)

      res.json({
        image: cleanImage,
        model: usedModel || activeModel,
        promptVersion: RELIGHT_PROMPT_VERSION,
        output: cleanOutput,
        ...(historyItem ? { historyItem } : {}),
        ...(warning ? { warning } : {}),
        usage: {
          usageToday: updatedUsageToday,
          usageTotal: updatedUsageTotal,
          dailyLimit: formatted.quotaLimit,
          quotaLimit: formatted.quotaLimit,
          remaining,
        },
      })
    } catch (error) {
      console.error('Standalone Relight error:', sanitizeNineRouterError(error?.message))
      const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 600 ? error.status : 500
      res.status(status).json({ error: sanitizeNineRouterError(error?.message, 'Gagal memproses relight foto.') })
    }
  })

  router.get('/history', requireRelightUser, (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate')
    const nowMs = Date.now()
    const r2Cfg = getRelightR2Config()
    const cutoffIso = formatSqliteUtc(nowMs - GENERATED_RETENTION_DAYS * DAY_MS)
    const rows = db
      .prepare(
        `select *
         from relight_history
         where user_id = ? and created_at >= ?
         order by datetime(created_at) desc, rowid desc
         limit 60`
      )
      .all(req.relightUser.id, cutoffIso)

    res.json({
      retentionDays: GENERATED_RETENTION_DAYS,
      items: rows.map((row) => formatRelightHistoryRow(row, nowMs, r2Cfg)),
    })
  })

  router.get('/history/:id/image/:side', requireRelightUser, async (req, res) => {
    const { id, side } = req.params
    if (!HISTORY_ID_PATTERN.test(id) || !['before', 'after'].includes(side)) {
      return res.status(404).end()
    }
    const cutoffIso = formatSqliteUtc(Date.now() - GENERATED_RETENTION_DAYS * DAY_MS)
    const row = db
      .prepare('select * from relight_history where id = ? and user_id = ? and created_at >= ?')
      .get(id, req.relightUser.id, cutoffIso)
    if (!row) return res.status(404).end()

    const filename = side === 'before' ? row.before_filename : row.after_filename
    const mimeType = side === 'before' ? row.before_mime : row.after_mime
    if (!filename) {
      return res.status(404).end()
    }

    if (row.storage_provider === 'r2') {
      const r2Cfg = getRelightR2Config()
      if (!isRelightR2Configured(r2Cfg)) {
        return res.status(404).end()
      }
      try {
        const obj = await getR2Object(r2Cfg, filename)
        if (side === 'after' && hasUnwantedImageMetadata(obj.buffer)) {
          const cleaned = await stripImageMetadataBuffer(obj.buffer)
          res.setHeader('Content-Type', cleaned.mimeType)
          res.setHeader('Cache-Control', 'private, max-age=86400')
          res.setHeader('X-Content-Type-Options', 'nosniff')
          res.end(cleaned.buffer)
          return
        }
        res.setHeader('Content-Type', mimeType || obj.contentType || 'image/png')
        res.setHeader('Cache-Control', 'private, max-age=86400')
        res.setHeader('X-Content-Type-Options', 'nosniff')
        res.end(obj.buffer)
      } catch {
        res.status(404).end()
      }
      return
    }

    if (path.basename(filename) !== filename) {
      return res.status(404).end()
    }

    try {
      const localPath = path.join(historyDir, filename)
      const rawContent = await readFile(localPath)
      if (side === 'after' && hasUnwantedImageMetadata(rawContent)) {
        const cleaned = await stripImageMetadataBuffer(rawContent)
        await writeFile(localPath, cleaned.buffer).catch(() => {})
        res.setHeader('Content-Type', cleaned.mimeType)
        res.setHeader('Cache-Control', 'private, max-age=604800, immutable')
        res.setHeader('X-Content-Type-Options', 'nosniff')
        res.end(cleaned.buffer)
        return
      }
      res.setHeader('Content-Type', mimeType || 'image/png')
      res.setHeader('Cache-Control', 'private, max-age=604800, immutable')
      res.setHeader('X-Content-Type-Options', 'nosniff')
      res.end(rawContent)
    } catch {
      res.status(404).end()
    }
  })

  router.delete('/history/:id', requireRelightSameOrigin, requireRelightUser, async (req, res, next) => {
    try {
      const { id } = req.params
      if (!HISTORY_ID_PATTERN.test(id)) {
        return res.status(404).json({ error: 'Riwayat tidak ditemukan.' })
      }
      const row = db
        .prepare('select before_filename, after_filename, storage_provider from relight_history where id = ? and user_id = ?')
        .get(id, req.relightUser.id)
      if (!row) {
        return res.status(404).json({ error: 'Riwayat tidak ditemukan.' })
      }

      db.prepare('delete from relight_history where id = ? and user_id = ?').run(id, req.relightUser.id)
      await deleteRelightHistoryFiles(row, historyDir)

      res.status(204).end()
    } catch (error) {
      next(error)
    }
  })

  return router
}

export function createRelightAdminRouter(deps = {}) {
  const router = Router()
  const samplesDir = deps.samplesDir || relightSamplesDir
  const historyDir = deps.historyDir || relightHistoryDir

  router.get('/overview', requireAdmin, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate')
    const nowMs = Date.now()
    const cutoffIso = formatSqliteUtc(nowMs - GENERATED_RETENTION_DAYS * DAY_MS)
    const users = db
      .prepare(
        `select u.*,
                (select count(*) from relight_usage_logs l where l.user_id = u.id and date(l.created_at, '+7 hours') = date('now', '+7 hours')) as usage_today,
                (select count(*) from relight_usage_logs l where l.user_id = u.id) as usage_total,
                (select count(*) from relight_history h where h.user_id = u.id and h.created_at >= @cutoffIso) as history_count,
                (select count(*) from relight_sessions s where s.user_id = u.id and s.expires_at > @nowMs) as active_sessions
         from relight_users u
         order by u.created_at desc`
      )
      .all({ cutoffIso, nowMs })
      .map((u) => {
        const usageToday = Number(u.usage_today || 0)
        const usageTotal = Number(u.usage_total || 0)
        const historyCount = Number(u.history_count || 0)
        const activeSessions = Number(u.active_sessions || 0)
        const quotaLimit = Number.isInteger(u.daily_limit) ? u.daily_limit : getDefaultDailyLimit()
        return {
          id: u.id,
          username: u.username,
          email: u.email || '',
          name: u.name || '',
          isActive: Boolean(u.is_active),
          dailyLimit: quotaLimit,
          quotaLimit,
          usageToday,
          usageTotal,
          historyCount,
          activeSessions,
          remaining: quotaLimit >= 9999 ? 9999 : Math.max(0, quotaLimit - usageTotal),
          note: u.note || '',
          lastLoginAt: u.last_login_at || '',
          createdAt: u.created_at || '',
        }
      })

    const totalUsageAllTime = users.reduce((sum, u) => sum + (u.usageTotal || 0), 0)
    const totalActiveHistory = users.reduce((sum, u) => sum + (u.historyCount || 0), 0)
    const storageCounts = db
      .prepare(
        `select
           coalesce(sum(case when storage_provider = 'r2' then 1 else 0 end), 0) as r2_count,
           coalesce(sum(case when storage_provider != 'r2' then 1 else 0 end), 0) as local_count
         from relight_history
         where created_at >= @cutoffIso`
      )
      .get({ cutoffIso })
    const { apiKey, baseUrl } = getNineRouterConfig()
    res.json({
      users,
      stats: {
        totalUsageAllTime,
        totalActiveHistory,
        localHistoryCount: Number(storageCounts?.local_count || 0),
        r2HistoryCount: Number(storageCounts?.r2_count || 0),
        retentionDays: GENERATED_RETENTION_DAYS,
      },
      config: {
        defaultDailyLimit: getDefaultDailyLimit(),
        imageModel: getStandaloneImageModel(),
        globalImageModel: getImageModelName(),
        availableImageModels: getCachedImageModels(),
        hasApiKey: Boolean(apiKey),
        baseUrl,
        relightUrl: getRelightOrigin(deps.relightOrigin),
        siteConfig: getRelightSiteConfig(),
        r2Storage: getPublicRelightR2Config(),
      },
      samples: buildSampleSummaryMap(samplesDir),
    })
  })

  router.post('/users', requireSameOrigin, requireAdmin, async (req, res, next) => {
    try {
      const rawUsername = String(req.body?.username || '').trim()
      const rawEmail = normalizeEmail(req.body?.email || '')
      const name = String(req.body?.name || '').trim().slice(0, 120)
      const password = typeof req.body?.password === 'string' ? req.body.password : ''
      const note = String(req.body?.note || '').trim().slice(0, 300)
      const isActive = req.body?.isActive === false ? 0 : 1
      const rawLimit = req.body?.dailyLimit
      const dailyLimit =
        rawLimit === undefined || rawLimit === null || rawLimit === ''
          ? getDefaultDailyLimit()
          : Number(rawLimit)

      if (!USERNAME_PATTERN.test(rawUsername)) {
        return res.status(400).json({
          error: 'Username wajib 3-30 karakter (hanya huruf, angka, titik, dash, underscore).',
        })
      }
      if (rawEmail && !isValidEmail(rawEmail)) {
        return res.status(400).json({ error: 'Format email tidak valid.' })
      }
      if (password.length < 6 || password.length > 200) {
        return res.status(400).json({ error: 'Kata sandi minimal 6 karakter.' })
      }
      if (!Number.isInteger(dailyLimit) || dailyLimit < 0 || dailyLimit > 100000) {
        return res.status(400).json({ error: 'Batas kuota harian harus berupa bilangan bulat >= 0.' })
      }

      const dupUsername = db
        .prepare('select id from relight_users where lower(username) = ?')
        .get(rawUsername.toLowerCase())
      if (dupUsername) {
        return res.status(409).json({ error: 'Username tersebut sudah digunakan di Relight Studio.' })
      }
      if (rawEmail) {
        const dupEmail = db.prepare('select id from relight_users where lower(email) = ?').get(rawEmail)
        if (dupEmail) {
          return res.status(409).json({ error: 'Email tersebut sudah terdaftar di Relight Studio.' })
        }
      }

      const id = randomUUID()
      const passwordHash = await hashPassword(password)
      db.prepare(
        `insert into relight_users (id, username, email, name, password_hash, is_active, daily_limit, note)
         values (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(id, rawUsername, rawEmail || null, name || rawUsername, passwordHash, isActive, dailyLimit, note)

      const created = db.prepare('select * from relight_users where id = ?').get(id)
      res.status(201).json({ user: formatRelightUser(created) })
    } catch (error) {
      next(error)
    }
  })

  router.patch('/users/:id', requireSameOrigin, requireAdmin, (req, res) => {
    const targetId = req.params.id
    const target = db.prepare('select * from relight_users where id = ?').get(targetId)
    if (!target) {
      return res.status(404).json({ error: 'User Relight tidak ditemukan.' })
    }

    const { username, email, name, dailyLimit, note, isActive } = req.body || {}
    const updates = {}

    if (typeof username === 'string') {
      const clean = username.trim()
      if (!USERNAME_PATTERN.test(clean)) {
        return res.status(400).json({
          error: 'Username wajib 3-30 karakter (hanya huruf, angka, titik, dash, underscore).',
        })
      }
      const dup = db
        .prepare('select id from relight_users where lower(username) = ? and id != ?')
        .get(clean.toLowerCase(), targetId)
      if (dup) {
        return res.status(409).json({ error: 'Username tersebut sudah dipakai akun lain.' })
      }
      updates.username = clean
    }

    if (typeof email === 'string') {
      const cleanEmail = normalizeEmail(email)
      if (cleanEmail && !isValidEmail(cleanEmail)) {
        return res.status(400).json({ error: 'Format email tidak valid.' })
      }
      if (cleanEmail) {
        const dupEmail = db
          .prepare('select id from relight_users where lower(email) = ? and id != ?')
          .get(cleanEmail, targetId)
        if (dupEmail) {
          return res.status(409).json({ error: 'Email tersebut sudah dipakai akun lain.' })
        }
      }
      updates.email = cleanEmail || null
    }

    if (typeof name === 'string') {
      updates.name = name.trim().slice(0, 120)
    }
    if (typeof note === 'string') {
      updates.note = note.trim().slice(0, 300)
    }
    if (dailyLimit !== undefined) {
      const parsed = Number(dailyLimit)
      if (!Number.isInteger(parsed) || parsed < 0 || parsed > 100000) {
        return res.status(400).json({ error: 'Batas kuota harian harus bilangan bulat >= 0.' })
      }
      updates.daily_limit = parsed
    }
    if (typeof isActive === 'boolean') {
      updates.is_active = isActive ? 1 : 0
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'Tidak ada perubahan yang dikirim.' })
    }

    const assignments = Object.keys(updates)
      .map((field) => `${field} = @${field}`)
      .join(', ')
    db.prepare(`update relight_users set ${assignments}, updated_at = datetime('now') where id = @id`).run({
      ...updates,
      id: targetId,
    })

    if (updates.is_active === 0) {
      db.prepare('delete from relight_sessions where user_id = ?').run(targetId)
    }

    const updated = db.prepare('select * from relight_users where id = ?').get(targetId)
    res.json({ user: formatRelightUser(updated) })
  })

  router.post('/users/:id/reset-password', requireSameOrigin, requireAdmin, async (req, res, next) => {
    try {
      const targetId = req.params.id
      const target = db.prepare('select * from relight_users where id = ?').get(targetId)
      if (!target) {
        return res.status(404).json({ error: 'User Relight tidak ditemukan.' })
      }

      const newPassword = typeof req.body?.password === 'string' ? req.body.password : ''
      if (newPassword.length < 6 || newPassword.length > 200) {
        return res.status(400).json({ error: 'Kata sandi baru minimal 6 karakter.' })
      }

      const passwordHash = await hashPassword(newPassword)
      db.prepare(`update relight_users set password_hash = ?, updated_at = datetime('now') where id = ?`).run(
        passwordHash,
        targetId
      )
      db.prepare('delete from relight_sessions where user_id = ?').run(targetId)

      res.json({ success: true, message: `Kata sandi untuk @${target.username} berhasil diperbarui.` })
    } catch (error) {
      next(error)
    }
  })

  router.post('/users/:id/topup', requireSameOrigin, requireAdmin, (req, res) => {
    const targetId = req.params.id
    const target = db.prepare('select * from relight_users where id = ?').get(targetId)
    if (!target) {
      return res.status(404).json({ error: 'User Relight tidak ditemukan.' })
    }

    if (req.body?.unlimited === true) {
      db.prepare(`update relight_users set daily_limit = 9999, updated_at = datetime('now') where id = ?`).run(targetId)
    } else {
      const amount = Number(req.body?.amount)
      if (!Number.isInteger(amount) || amount < 1 || amount > 100000) {
        return res.status(400).json({ error: 'Jumlah top-up kuota harus bilangan bulat 1 s.d. 100000.' })
      }
      const currentLimit = Number.isInteger(target.daily_limit) ? target.daily_limit : getDefaultDailyLimit()
      const nextLimit = Math.min(100000, (currentLimit >= 9999 ? 0 : currentLimit) + amount)
      db.prepare(`update relight_users set daily_limit = ?, updated_at = datetime('now') where id = ?`).run(
        nextLimit,
        targetId
      )
    }

    const updated = db.prepare('select * from relight_users where id = ?').get(targetId)
    res.json({ user: formatRelightUser(updated) })
  })

  router.post('/users/:id/revoke-sessions', requireSameOrigin, requireAdmin, (req, res) => {
    const targetId = req.params.id
    const target = db.prepare('select id from relight_users where id = ?').get(targetId)
    if (!target) {
      return res.status(404).json({ error: 'User Relight tidak ditemukan.' })
    }
    const deleted = db.prepare('delete from relight_sessions where user_id = ?').run(targetId).changes
    res.json({ success: true, revokedCount: deleted })
  })

  router.delete('/users/:id/history', requireSameOrigin, requireAdmin, async (req, res, next) => {
    try {
      const targetId = req.params.id
      const target = db.prepare('select id from relight_users where id = ?').get(targetId)
      if (!target) {
        return res.status(404).json({ error: 'User Relight tidak ditemukan.' })
      }
      const rows = db
        .prepare('select before_filename, after_filename, storage_provider from relight_history where user_id = ?')
        .all(targetId)
      for (const row of rows) {
        await deleteRelightHistoryFiles(row, historyDir)
      }
      const deletedCount = db.prepare('delete from relight_history where user_id = ?').run(targetId).changes
      res.json({ success: true, deletedCount })
    } catch (error) {
      next(error)
    }
  })

  router.post('/users/:id/reset-usage', requireSameOrigin, requireAdmin, (req, res) => {
    const targetId = req.params.id
    const target = db.prepare('select * from relight_users where id = ?').get(targetId)
    if (!target) {
      return res.status(404).json({ error: 'User Relight tidak ditemukan.' })
    }
    db.prepare('delete from relight_usage_logs where user_id = ?').run(targetId)
    res.json({ user: formatRelightUser(target) })
  })

  router.delete('/users/:id', requireSameOrigin, requireAdmin, async (req, res, next) => {
    try {
      const targetId = req.params.id
      const target = db.prepare('select id from relight_users where id = ?').get(targetId)
      if (!target) {
        return res.status(404).json({ error: 'User Relight tidak ditemukan.' })
      }
      const histRows = db
        .prepare('select before_filename, after_filename, storage_provider from relight_history where user_id = ?')
        .all(targetId)
      for (const row of histRows) {
        await deleteRelightHistoryFiles(row, historyDir).catch(() => {})
      }
      db.prepare('delete from relight_users where id = ?').run(targetId)
      res.status(204).end()
    } catch (error) {
      next(error)
    }
  })

  router.post('/config', requireSameOrigin, requireAdmin, (req, res) => {
    const { defaultDailyLimit, imageModel, siteConfig } = req.body || {}
    if (defaultDailyLimit !== undefined) {
      const parsed = Number(defaultDailyLimit)
      if (!Number.isInteger(parsed) || parsed < 0 || parsed > 100000) {
        return res.status(400).json({ error: 'Kuota harian default harus bilangan bulat >= 0.' })
      }
      setSetting(RELIGHT_DEFAULT_LIMIT_KEY, String(parsed))
    }
    if (typeof imageModel === 'string') {
      setSetting(RELIGHT_IMAGE_MODEL_KEY, imageModel.trim())
    }
    let updatedSiteConfig = getRelightSiteConfig()
    if (siteConfig && typeof siteConfig === 'object' && !Array.isArray(siteConfig)) {
      try {
        updatedSiteConfig = updateRelightSiteConfig(siteConfig)
      } catch (cfgErr) {
        return res.status(400).json({ error: cfgErr.message || 'Pengaturan web tidak valid.' })
      }
    }
    res.json({
      success: true,
      config: {
        defaultDailyLimit: getDefaultDailyLimit(),
        imageModel: getStandaloneImageModel(),
        globalImageModel: getImageModelName(),
        siteConfig: updatedSiteConfig,
      },
    })
  })

  router.put('/samples/:presetId', requireSameOrigin, requireAdmin, async (req, res) => {
    const { presetId } = req.params
    if (!PRESET_IDS.has(presetId)) {
      return res.status(404).json({ error: 'Preset tidak dikenali.' })
    }

    const { beforeImage, afterImage } = req.body || {}
    if (!beforeImage && !afterImage) {
      return res.status(400).json({ error: 'Unggah minimal satu foto Before atau After.' })
    }

    const existing = db
      .prepare('select before_filename, after_filename from relight_preset_samples where preset_id = ?')
      .get(presetId)
    let beforeFilename = existing?.before_filename || ''
    let afterFilename = existing?.after_filename || ''

    try {
      if (beforeImage) {
        beforeFilename = `${presetId}-before.jpg`
        await processSampleImageToFile(beforeImage, path.join(samplesDir, beforeFilename))
      }
      if (afterImage) {
        afterFilename = `${presetId}-after.jpg`
        await processSampleImageToFile(afterImage, path.join(samplesDir, afterFilename))
      }
    } catch (err) {
      return res.status(400).json({ error: err.message || 'Gagal memproses foto contoh.' })
    }

    db.prepare(
      `insert into relight_preset_samples (preset_id, before_filename, after_filename, updated_at)
       values (?, ?, ?, datetime('now'))
       on conflict(preset_id) do update set
         before_filename = excluded.before_filename,
         after_filename = excluded.after_filename,
         updated_at = datetime('now')`
    ).run(presetId, beforeFilename, afterFilename)

    const sample = buildSampleSummaryMap(samplesDir).find((item) => item.id === presetId)
    res.json({ sample })
  })

  router.post('/samples/:presetId/generate', requireSameOrigin, requireAdmin, async (req, res) => {
    const { presetId } = req.params
    if (!PRESET_IDS.has(presetId)) {
      return res.status(404).json({ error: 'Preset tidak dikenali.' })
    }

    const config = getNineRouterConfig()
    if (!config.apiKey) {
      return res.status(503).json({ error: '9router belum dikonfigurasi. Isi API Key di tab Konfigurasi 9router AI.' })
    }

    const existing = db
      .prepare('select before_filename from relight_preset_samples where preset_id = ?')
      .get(presetId)
    const beforeFilename = `${presetId}-before.jpg`
    const beforePath = path.join(samplesDir, beforeFilename)
    const afterFilename = `${presetId}-after.jpg`
    const afterPath = path.join(samplesDir, afterFilename)

    let sceneImage = typeof req.body?.sourceImage === 'string' ? req.body.sourceImage.trim() : ''
    try {
      if (sceneImage) {
        await processSampleImageToFile(sceneImage, beforePath)
      } else if (existing?.before_filename && path.basename(existing.before_filename) === existing.before_filename) {
        const buf = await readFile(path.join(samplesDir, existing.before_filename))
        sceneImage = `data:image/jpeg;base64,${buf.toString('base64')}`
      } else {
        return res.status(400).json({ error: 'Unggah 1 foto asli terlebih dahulu untuk di-generate.' })
      }
    } catch (err) {
      return res.status(400).json({ error: err.message || 'Gagal membaca atau menyimpan foto Before.' })
    }

    try {
      const activeModel = await resolveActiveRelightImageModel(deps)
      const resolution = /^(ag|antigravity)\/gemini-.*image/i.test(activeModel) ? '2K' : undefined
      const quality = /^(cx|codex)\//i.test(activeModel) ? 'high' : undefined
      const prompt = buildRelightPrompt({ ...defaultRelightSettings, preset: presetId }, '', resolution)

      const { image, model: usedModel } = deps.callImageEdit
        ? await deps.callImageEdit({
            ...config,
            sceneImage,
            prompt,
            model: activeModel,
            resolution,
            quality,
          })
        : await callNineRouterImageEdit({
            sceneImage,
            prompt,
            model: activeModel,
            resolution,
            quality,
          })

      await saveGeneratedImageToSampleFile(image, afterPath)

      db.prepare(
        `insert into relight_preset_samples (preset_id, before_filename, after_filename, updated_at)
         values (?, ?, ?, datetime('now'))
         on conflict(preset_id) do update set
           before_filename = excluded.before_filename,
           after_filename = excluded.after_filename,
           updated_at = datetime('now')`
      ).run(presetId, beforeFilename, afterFilename)

      const sample = buildSampleSummaryMap(samplesDir).find((item) => item.id === presetId)
      res.json({ sample, model: usedModel || activeModel })
    } catch (err) {
      console.error(`Admin sample generate error (${presetId}):`, err)
      const status = Number.isInteger(err.status) && err.status >= 400 && err.status < 600 ? err.status : 500
      res.status(status).json({ error: err.message || 'Gagal men-generate hasil contoh fitur ini.' })
    }
  })

  router.delete('/samples/:presetId', requireSameOrigin, requireAdmin, async (req, res) => {
    const { presetId } = req.params
    if (!PRESET_IDS.has(presetId)) {
      return res.status(404).json({ error: 'Preset tidak dikenali.' })
    }
    const existing = db
      .prepare('select before_filename, after_filename from relight_preset_samples where preset_id = ?')
      .get(presetId)
    for (const filename of [existing?.before_filename, existing?.after_filename]) {
      if (filename && path.basename(filename) === filename) {
        await unlink(path.join(samplesDir, filename)).catch(() => {})
      }
    }
    db.prepare('delete from relight_preset_samples where preset_id = ?').run(presetId)
    res.status(204).end()
  })

  router.post('/r2/config', requireSameOrigin, requireAdmin, (req, res) => {
    try {
      const r2Storage = updateRelightR2Config(req.body || {})
      res.json({ success: true, r2Storage })
    } catch (err) {
      res.status(400).json({ error: err.message || 'Konfigurasi Cloudflare R2 tidak valid.' })
    }
  })

  router.post('/r2/test', requireSameOrigin, requireAdmin, async (req, res) => {
    try {
      const merged = mergeRelightR2Draft(req.body || {})
      const result = await testRelightR2Connection(merged)
      res.json(result)
    } catch (err) {
      const status = Number.isInteger(err.status) && err.status >= 400 && err.status < 600 ? err.status : 400
      res.status(status).json({ error: err.message || 'Uji koneksi Cloudflare R2 gagal.' })
    }
  })

  router.post('/r2/migrate', requireSameOrigin, requireAdmin, async (_req, res, next) => {
    try {
      const r2Cfg = getRelightR2Config()
      if (!isRelightR2Active(r2Cfg)) {
        return res.status(400).json({ error: 'Aktifkan dan lengkapi konfigurasi Cloudflare R2 terlebih dahulu.' })
      }
      const cutoffIso = formatSqliteUtc(Date.now() - GENERATED_RETENTION_DAYS * DAY_MS)
      const localRows = db
        .prepare(
          `select *
           from relight_history
           where created_at >= ? and storage_provider != 'r2'
           order by created_at desc`
        )
        .all(cutoffIso)

      let migrated = 0
      let failed = 0
      const updateStmt = db.prepare(
        `update relight_history
         set storage_provider = 'r2',
             before_filename = ?,
             after_filename = ?,
             after_mime = ?
         where id = ?`
      )

      for (const row of localRows) {
        try {
          let beforeKey = ''
          let afterKey = ''
          let afterMime = row.after_mime || 'image/png'

          const localBefore = row.before_filename
          if (localBefore && path.basename(localBefore) === localBefore) {
            const beforeBuf = await readFile(path.join(historyDir, localBefore))
            beforeKey = buildR2ObjectKey(r2Cfg.prefix, row.user_id, localBefore)
            await putR2Object(r2Cfg, beforeKey, beforeBuf, row.before_mime || 'image/jpeg')
          }

          const localAfter = row.after_filename
          if (localAfter && path.basename(localAfter) === localAfter) {
            let afterBuf = await readFile(path.join(historyDir, localAfter))
            if (hasUnwantedImageMetadata(afterBuf)) {
              const cleaned = await stripImageMetadataBuffer(afterBuf)
              afterBuf = cleaned.buffer
              afterMime = cleaned.mimeType
            }
            const cleanAfterFilename = `${row.id}-after.${mimeToExtension(afterMime)}`
            afterKey = buildR2ObjectKey(r2Cfg.prefix, row.user_id, cleanAfterFilename)
            await putR2Object(r2Cfg, afterKey, afterBuf, afterMime)
          }

          if (!afterKey && !beforeKey) {
            failed += 1
            continue
          }

          updateStmt.run(beforeKey, afterKey, afterMime, row.id)

          for (const filename of [localBefore, localAfter]) {
            if (filename && path.basename(filename) === filename) {
              await unlink(path.join(historyDir, filename)).catch((err) => {
                if (err?.code !== 'ENOENT') throw err
              })
            }
          }
          migrated += 1
        } catch (migErr) {
          console.warn(`Migrasi R2 gagal untuk riwayat ${row.id}:`, migErr?.message || migErr)
          failed += 1
        }
      }

      const remainingRow = db
        .prepare(
          `select count(*) as cnt
           from relight_history
           where created_at >= ? and storage_provider != 'r2'`
        )
        .get(cutoffIso)

      res.json({
        success: true,
        total: localRows.length,
        migrated,
        failed,
        remainingLocal: Number(remainingRow?.cnt || 0),
      })
    } catch (error) {
      next(error)
    }
  })

  return router
}

export const relightPublicRouter = createRelightPublicRouter()
export const relightAdminRouter = createRelightAdminRouter()
