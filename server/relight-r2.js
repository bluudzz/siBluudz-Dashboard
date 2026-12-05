import { createHash, createHmac } from 'node:crypto'
import path from 'node:path'
import { getSetting, setSetting } from './db.js'
import { decryptSocialToken, encryptSocialToken } from './utils/social-crypto.js'

const RELIGHT_R2_CONFIG_KEY = 'relight_r2_config'
const DEFAULT_R2_PREFIX = 'relight-history'
const R2_REGION = 'auto'
const R2_SERVICE = 's3'
const UNSIGNED_PAYLOAD = 'UNSIGNED-PAYLOAD'

function hasCredentialEncryptionKey() {
  const encoded = process.env.SOCIAL_CREDENTIALS_KEY || process.env.MAIL_CREDENTIALS_KEY
  if (!encoded) return false
  try {
    return Buffer.from(encoded, 'base64').length === 32
  } catch {
    return false
  }
}

function encodeSecret(raw) {
  const value = String(raw || '')
  if (!value) return ''
  if (hasCredentialEncryptionKey()) {
    return `enc:${encryptSocialToken(value)}`
  }
  return value
}

function decodeSecret(stored) {
  const value = String(stored || '')
  if (!value) return ''
  if (value.startsWith('enc:')) {
    try {
      return decryptSocialToken(value.slice(4))
    } catch {
      return ''
    }
  }
  return value
}

export function normalizePrefix(raw) {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/[^a-zA-Z0-9/_-]+/g, '-')
    .replace(/\/+/g, '/')
    .replace(/^\/+|\/+$/g, '')
  return cleaned || DEFAULT_R2_PREFIX
}

export function normalizePublicBaseUrl(raw) {
  const trimmed = String(raw ?? '').trim().replace(/\/+$/, '')
  if (!trimmed) return ''
  let parsed
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new Error('URL Public R2 / Custom Domain tidak valid.')
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('URL Public R2 harus diawali http:// atau https://.')
  }
  return trimmed
}

export function normalizeEndpoint(raw, accountId) {
  const trimmed = String(raw ?? '').trim().replace(/\/+$/, '')
  if (trimmed) {
    let parsed
    try {
      parsed = new URL(trimmed)
    } catch {
      throw new Error('Endpoint S3 / R2 tidak valid.')
    }
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      throw new Error('Endpoint S3 / R2 harus diawali http:// atau https://.')
    }
    return trimmed
  }
  const cleanAccount = String(accountId ?? '').trim()
  return cleanAccount ? `https://${cleanAccount}.r2.cloudflarestorage.com` : ''
}

export function inferRegionFromEndpoint(endpoint) {
  const value = String(endpoint || '').trim()
  if (!value) return ''
  const b2Match = value.match(/^https?:\/\/s3\.([a-z0-9-]+)\.backblazeb2\.com(?:\/|$|:)/i)
  if (b2Match) return b2Match[1].toLowerCase()
  const awsMatch = value.match(/^https?:\/\/s3(?:\.dualstack)?\.([a-z0-9-]+)\.amazonaws\.com(?:\/|$|:)/i)
  if (awsMatch) return awsMatch[1].toLowerCase()
  return ''
}

export function resolveEffectiveRegion(provider, endpoint, rawRegion) {
  const trimmed = String(rawRegion ?? '').trim()
  if (trimmed && trimmed.toLowerCase() !== 'auto') {
    return trimmed
  }
  const inferred = inferRegionFromEndpoint(endpoint)
  if (inferred) return inferred
  return provider === 'r2' ? R2_REGION : 'auto'
}

function normalizeProvider(rawProvider, endpoint, accountId) {
  const p = String(rawProvider ?? '').trim().toLowerCase()
  if (p === 'b2' || p === 'r2' || p === 's3') return p
  if (/backblazeb2\.com/i.test(String(endpoint || ''))) return 'b2'
  if (endpoint && !accountId) return 's3'
  return 'r2'
}

function providerLabel(provider) {
  if (provider === 'b2') return 'Backblaze B2'
  if (provider === 's3') return 'S3 Storage'
  return 'Cloudflare R2'
}

function readStoredConfigJson() {
  try {
    const raw = getSetting(RELIGHT_R2_CONFIG_KEY, '')
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

export function getRelightR2Config() {
  const stored = readStoredConfigJson()
  const envEnabled =
    process.env.R2_ENABLED === 'true' ||
    process.env.R2_ENABLED === '1' ||
    process.env.S3_ENABLED === 'true' ||
    process.env.S3_ENABLED === '1'
  const enabled =
    typeof stored.enabled === 'boolean' ? stored.enabled : envEnabled

  const accountId = String(stored.accountId ?? process.env.R2_ACCOUNT_ID ?? '').trim()
  const bucketName = String(stored.bucketName ?? process.env.R2_BUCKET_NAME ?? process.env.S3_BUCKET_NAME ?? '').trim()
  const accessKeyId = String(stored.accessKeyId ?? process.env.R2_ACCESS_KEY_ID ?? process.env.S3_ACCESS_KEY_ID ?? '').trim()
  const secretAccessKey =
    decodeSecret(stored.secretAccessKey) ||
    String(process.env.R2_SECRET_ACCESS_KEY ?? process.env.S3_SECRET_ACCESS_KEY ?? '').trim()
  const publicBaseUrlRaw = String(stored.publicBaseUrl ?? process.env.R2_PUBLIC_URL ?? process.env.S3_PUBLIC_URL ?? '').trim()
  const endpointRaw = String(stored.endpoint ?? process.env.R2_ENDPOINT ?? process.env.S3_ENDPOINT ?? '').trim()
  const regionRaw = String(stored.region ?? process.env.R2_REGION ?? process.env.S3_REGION ?? '').trim()
  const prefixRaw = stored.prefix ?? process.env.R2_PREFIX ?? process.env.S3_PREFIX ?? DEFAULT_R2_PREFIX

  let publicBaseUrl = ''
  try {
    publicBaseUrl = normalizePublicBaseUrl(publicBaseUrlRaw)
  } catch {
    publicBaseUrl = ''
  }

  let endpoint = ''
  try {
    endpoint = normalizeEndpoint(endpointRaw, accountId)
  } catch {
    endpoint = accountId ? `https://${accountId}.r2.cloudflarestorage.com` : ''
  }

  const provider = normalizeProvider(
    stored.provider ?? process.env.S3_PROVIDER ?? process.env.R2_PROVIDER,
    endpoint,
    accountId
  )
  const region = resolveEffectiveRegion(provider, endpoint, regionRaw)

  return {
    provider,
    enabled,
    accountId,
    bucketName,
    accessKeyId,
    secretAccessKey,
    publicBaseUrl,
    prefix: normalizePrefix(prefixRaw),
    endpoint,
    region,
  }
}

export function isRelightR2Configured(cfg = getRelightR2Config()) {
  return Boolean(
    cfg &&
      cfg.bucketName &&
      cfg.accessKeyId &&
      cfg.secretAccessKey &&
      (cfg.endpoint || (cfg.provider === 'r2' && cfg.accountId))
  )
}

export function isRelightR2Active(cfg = getRelightR2Config()) {
  return Boolean(cfg?.enabled && isRelightR2Configured(cfg))
}

export function getPublicRelightR2Config(cfg = getRelightR2Config()) {
  const configured = isRelightR2Configured(cfg)
  const active = Boolean(cfg.enabled && configured)
  const hasSecretAccessKey = Boolean(cfg.secretAccessKey)
  const tail = cfg.secretAccessKey ? cfg.secretAccessKey.slice(-4) : ''
  return {
    provider: cfg.provider || 'r2',
    enabled: Boolean(cfg.enabled),
    configured,
    active,
    accountId: cfg.accountId,
    bucketName: cfg.bucketName,
    accessKeyId: cfg.accessKeyId,
    hasSecretAccessKey,
    secretAccessKeyMask: hasSecretAccessKey ? `••••${tail}` : '',
    publicBaseUrl: cfg.publicBaseUrl,
    prefix: cfg.prefix,
    endpoint: cfg.endpoint,
    region: cfg.region || R2_REGION,
    deliveryMode: cfg.publicBaseUrl ? 'public' : 'presigned',
  }
}

export function mergeRelightR2Draft(patch = {}, current = getRelightR2Config()) {
  const accountId =
    patch.accountId !== undefined
      ? String(patch.accountId || '').trim()
      : current.accountId
  const bucketName =
    patch.bucketName !== undefined
      ? String(patch.bucketName || '').trim()
      : current.bucketName
  const accessKeyId =
    patch.accessKeyId !== undefined
      ? String(patch.accessKeyId || '').trim()
      : current.accessKeyId
  const publicBaseUrl =
    patch.publicBaseUrl !== undefined
      ? normalizePublicBaseUrl(patch.publicBaseUrl)
      : current.publicBaseUrl
  const prefix =
    patch.prefix !== undefined ? normalizePrefix(patch.prefix) : current.prefix
  const enabled =
    typeof patch.enabled === 'boolean' ? patch.enabled : current.enabled

  let rawEndpoint = ''
  if (patch.endpoint !== undefined) {
    rawEndpoint = String(patch.endpoint || '').trim()
  } else {
    const stored = readStoredConfigJson()
    rawEndpoint = String(stored.endpoint ?? process.env.R2_ENDPOINT ?? process.env.S3_ENDPOINT ?? '').trim()
  }

  const provider = normalizeProvider(
    patch.provider !== undefined ? patch.provider : current.provider,
    rawEndpoint,
    accountId
  )
  const endpoint =
    provider === 'r2'
      ? normalizeEndpoint(rawEndpoint, accountId)
      : normalizeEndpoint(rawEndpoint, '')

  const rawRegion =
    patch.region !== undefined ? String(patch.region || '').trim() : current.region
  if (rawRegion && !/^[a-z0-9-]+$/i.test(rawRegion)) {
    throw new Error('Format Region S3 tidak valid (contoh: us-west-004 atau auto).')
  }
  const region = resolveEffectiveRegion(provider, endpoint, rawRegion)

  let secretAccessKey = current.secretAccessKey
  if (patch.clearSecret === true) {
    secretAccessKey = ''
  } else if (typeof patch.secretAccessKey === 'string' && patch.secretAccessKey.trim()) {
    secretAccessKey = patch.secretAccessKey.trim()
  }

  if (provider === 'r2' && accountId && !/^[a-zA-Z0-9_-]{4,64}$/.test(accountId) && !rawEndpoint) {
    throw new Error('Format Cloudflare Account ID tidak valid.')
  }
  if (bucketName && !/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucketName)) {
    throw new Error('Nama Bucket harus huruf kecil, angka, titik, atau tanda hubung (3-63 karakter).')
  }

  return {
    provider,
    enabled,
    accountId,
    bucketName,
    accessKeyId,
    secretAccessKey,
    publicBaseUrl,
    prefix,
    endpoint,
    region,
    rawEndpoint: rawEndpoint ? endpoint : '',
  }
}

export function updateRelightR2Config(patch = {}) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    throw new Error('Konfigurasi storage cloud tidak valid.')
  }
  const next = mergeRelightR2Draft(patch)
  if (next.enabled && !isRelightR2Configured(next)) {
    throw new Error(
      next.provider === 'r2'
        ? 'Lengkapi Account ID, Nama Bucket, Access Key ID, dan Secret Access Key sebelum mengaktifkan Cloudflare R2.'
        : `Lengkapi Endpoint S3, Nama Bucket, Key ID, dan Application / Secret Key sebelum mengaktifkan ${providerLabel(next.provider)}.`
    )
  }

  const stored = {
    provider: next.provider,
    enabled: next.enabled,
    accountId: next.accountId,
    bucketName: next.bucketName,
    accessKeyId: next.accessKeyId,
    secretAccessKey: encodeSecret(next.secretAccessKey),
    publicBaseUrl: next.publicBaseUrl,
    prefix: next.prefix,
    region: next.region,
    ...(next.rawEndpoint ? { endpoint: next.rawEndpoint } : {}),
  }
  setSetting(RELIGHT_R2_CONFIG_KEY, JSON.stringify(stored))
  return getPublicRelightR2Config(next)
}

export function encodeRfc3986(str) {
  return encodeURIComponent(String(str)).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`
  )
}

export function encodeR2Path(key) {
  return String(key || '')
    .split('/')
    .filter((segment) => segment.length > 0)
    .map((segment) => encodeRfc3986(segment))
    .join('/')
}

export function buildR2ObjectKey(prefix, userId, filename) {
  const safePrefix = normalizePrefix(prefix)
  const safeUser =
    String(userId || 'anon')
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 64) || 'anon'
  const safeFile = path.basename(String(filename || 'file.png')).replace(/[^a-zA-Z0-9._-]/g, '_')
  return `${safePrefix}/${safeUser}/${safeFile}`
}

function sha256Hex(data) {
  return createHash('sha256').update(data).digest('hex')
}

function hmacSha256(key, data) {
  return createHmac('sha256', key).update(data).digest()
}

function deriveSigningKey(secretAccessKey, dateStamp, region = R2_REGION, service = R2_SERVICE) {
  const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp)
  const kRegion = hmacSha256(kDate, region)
  const kService = hmacSha256(kRegion, service)
  return hmacSha256(kService, 'aws4_request')
}

function formatAmzDates(date = new Date()) {
  const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, '')
  return {
    amzDate: iso,
    dateStamp: iso.slice(0, 8),
  }
}

function buildObjectUrl(cfg, key, queryParams = {}) {
  const endpoint = normalizeEndpoint(cfg.endpoint, cfg.accountId)
  if (!endpoint || !cfg.bucketName) {
    throw new Error('Konfigurasi endpoint atau bucket Cloudflare R2 belum lengkap.')
  }
  const encodedBucket = encodeRfc3986(cfg.bucketName)
  const encodedKey = key ? `/${encodeR2Path(key)}` : ''
  const url = new URL(`${endpoint}/${encodedBucket}${encodedKey}`)
  const entries = Object.entries(queryParams).filter(
    ([, val]) => val !== undefined && val !== null && val !== ''
  )
  entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  for (const [k, v] of entries) {
    url.searchParams.append(k, String(v))
  }
  return { url, sortedEntries: entries }
}

function buildCanonicalQueryString(entries) {
  return entries
    .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
    .join('&')
}

export function signR2Headers({
  method,
  url,
  queryEntries = [],
  headers = {},
  payloadHash = UNSIGNED_PAYLOAD,
  accessKeyId,
  secretAccessKey,
  region = R2_REGION,
  date = new Date(),
}) {
  const { amzDate, dateStamp } = formatAmzDates(date)
  const effectiveRegion = String(region || R2_REGION).trim() || R2_REGION
  const credentialScope = `${dateStamp}/${effectiveRegion}/${R2_SERVICE}/aws4_request`

  const normalizedHeaders = new Map()
  normalizedHeaders.set('host', url.host.toLowerCase())
  normalizedHeaders.set('x-amz-content-sha256', payloadHash)
  normalizedHeaders.set('x-amz-date', amzDate)

  for (const [k, v] of Object.entries(headers)) {
    if (v !== undefined && v !== null && String(v) !== '') {
      normalizedHeaders.set(k.toLowerCase(), String(v).trim().replace(/\s+/g, ' '))
    }
  }

  const sortedHeaderKeys = Array.from(normalizedHeaders.keys()).sort()
  const canonicalHeaders = sortedHeaderKeys
    .map((k) => `${k}:${normalizedHeaders.get(k)}\n`)
    .join('')
  const signedHeaders = sortedHeaderKeys.join(';')

  const canonicalQuery = buildCanonicalQueryString(queryEntries)
  const canonicalRequest = [
    method.toUpperCase(),
    url.pathname || '/',
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n')

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n')

  const signingKey = deriveSigningKey(secretAccessKey, dateStamp, effectiveRegion)
  const signature = createHmac('sha256', signingKey).update(stringToSign).digest('hex')

  const out = {
    'x-amz-date': amzDate,
    'x-amz-content-sha256': payloadHash,
    Authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  }
  for (const [k, v] of Object.entries(headers)) {
    if (v !== undefined && v !== null && String(v) !== '') {
      out[k] = String(v)
    }
  }
  return out
}

export function buildR2ReadUrl(
  cfg,
  key,
  { expiresInSeconds = 7200, bucketWindowMs = 15 * 60_000, now = new Date() } = {}
) {
  if (!key) return ''
  if (cfg.publicBaseUrl) {
    return `${cfg.publicBaseUrl}/${encodeR2Path(key)}`
  }
  if (!isRelightR2Configured(cfg)) {
    return ''
  }

  const ttl = Math.max(60, Math.min(604800, Math.round(Number(expiresInSeconds) || 7200)))
  const effectiveDate =
    bucketWindowMs > 0
      ? new Date(Math.floor(now.getTime() / bucketWindowMs) * bucketWindowMs)
      : now
  const { amzDate, dateStamp } = formatAmzDates(effectiveDate)
  const effectiveRegion = resolveEffectiveRegion(cfg.provider, cfg.endpoint, cfg.region)
  const credentialScope = `${dateStamp}/${effectiveRegion}/${R2_SERVICE}/aws4_request`
  const { url: baseUrl } = buildObjectUrl(cfg, key)

  const queryEntries = [
    ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
    ['X-Amz-Credential', `${cfg.accessKeyId}/${credentialScope}`],
    ['X-Amz-Date', amzDate],
    ['X-Amz-Expires', String(ttl)],
    ['X-Amz-SignedHeaders', 'host'],
  ].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))

  const canonicalQuery = buildCanonicalQueryString(queryEntries)
  const canonicalHeaders = `host:${baseUrl.host.toLowerCase()}\n`
  const canonicalRequest = [
    'GET',
    baseUrl.pathname || '/',
    canonicalQuery,
    canonicalHeaders,
    'host',
    UNSIGNED_PAYLOAD,
  ].join('\n')

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n')

  const signingKey = deriveSigningKey(cfg.secretAccessKey, dateStamp, effectiveRegion)
  const signature = createHmac('sha256', signingKey).update(stringToSign).digest('hex')

  return `${baseUrl.origin}${baseUrl.pathname}?${canonicalQuery}&X-Amz-Signature=${signature}`
}

async function sendSignedR2Request(cfg, { method, key = '', queryParams = {}, headers = {}, body, timeoutMs = 45_000 }) {
  if (!isRelightR2Configured(cfg)) {
    throw new Error('Konfigurasi storage cloud belum lengkap.')
  }
  const { url, sortedEntries } = buildObjectUrl(cfg, key, queryParams)
  const payloadHash = body ? sha256Hex(body) : UNSIGNED_PAYLOAD
  const effectiveRegion = resolveEffectiveRegion(cfg.provider, cfg.endpoint, cfg.region)
  const signedHeaders = signR2Headers({
    method,
    url,
    queryEntries: sortedEntries,
    headers,
    payloadHash,
    accessKeyId: cfg.accessKeyId,
    secretAccessKey: cfg.secretAccessKey,
    region: effectiveRegion,
  })
  return fetch(url, {
    method,
    headers: signedHeaders,
    ...(body ? { body } : {}),
    signal: AbortSignal.timeout(timeoutMs),
  })
}

export async function putR2Object(
  cfg,
  key,
  buffer,
  contentType = 'image/png',
  { cacheControl = 'public, max-age=1209600, immutable' } = {}
) {
  const res = await sendSignedR2Request(cfg, {
    method: 'PUT',
    key,
    headers: {
      'Content-Type': contentType,
      'Cache-Control': cacheControl,
    },
    body: buffer,
    timeoutMs: 60_000,
  })
  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    const err = new Error(`Upload Cloudflare R2 gagal (${res.status})${errText ? `: ${errText.slice(0, 200)}` : ''}`)
    err.status = res.status
    throw err
  }
  return { key }
}

export async function getR2Object(cfg, key) {
  const res = await sendSignedR2Request(cfg, {
    method: 'GET',
    key,
    timeoutMs: 45_000,
  })
  if (!res.ok) {
    const err = new Error(`Gagal mengambil objek dari Cloudflare R2 (${res.status}).`)
    err.status = res.status
    throw err
  }
  const buffer = Buffer.from(await res.arrayBuffer())
  return {
    buffer,
    contentType: res.headers.get('content-type') || 'application/octet-stream',
  }
}

export async function deleteR2Object(cfg, key) {
  if (!key) return
  const res = await sendSignedR2Request(cfg, {
    method: 'DELETE',
    key,
    timeoutMs: 20_000,
  })
  if (!res.ok && res.status !== 404) {
    const err = new Error(`Gagal menghapus objek di Cloudflare R2 (${res.status}).`)
    err.status = res.status
    throw err
  }
}

export async function testRelightR2Connection(cfg) {
  const label = providerLabel(cfg?.provider || 'r2')
  if (!isRelightR2Configured(cfg)) {
    throw new Error(
      cfg?.provider === 'r2'
        ? 'Lengkapi Account ID, Nama Bucket, Access Key ID, dan Secret Access Key terlebih dahulu.'
        : `Lengkapi Endpoint S3, Nama Bucket, Key ID, dan Application / Secret Key terlebih dahulu.`
    )
  }

  let res = await sendSignedR2Request(cfg, {
    method: 'HEAD',
    key: '',
    timeoutMs: 15_000,
  })

  if (res.status === 405 || res.status === 403) {
    res = await sendSignedR2Request(cfg, {
      method: 'GET',
      key: '',
      queryParams: { 'list-type': '2', 'max-keys': '1' },
      timeoutMs: 15_000,
    })
  }

  if (res.ok) {
    return {
      ok: true,
      status: res.status,
      provider: cfg.provider || 'r2',
      deliveryMode: cfg.publicBaseUrl ? 'public' : 'presigned',
      message: cfg.publicBaseUrl
        ? `Terhubung ke bucket "${cfg.bucketName}" di ${label} (akses Public URL aktif).`
        : `Terhubung ke bucket "${cfg.bucketName}" di ${label} (akses Presigned URL privat aktif).`,
    }
  }

  if (res.status === 401 || res.status === 403) {
    const err = new Error(`Autentikasi ${label} ditolak (403). Periksa Key ID, Secret/Application Key, Region, dan izin bucket.`)
    err.status = 403
    throw err
  }
  if (res.status === 404) {
    const err = new Error(`Bucket "${cfg.bucketName}" tidak ditemukan di ${label} (404).`)
    err.status = 404
    throw err
  }
  const err = new Error(`Koneksi ${label} gagal dengan status ${res.status}.`)
  err.status = 502
  throw err
}
