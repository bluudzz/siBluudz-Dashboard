import dns from 'node:dns/promises'
import net from 'node:net'
import { decryptSocialToken, encryptSocialToken } from './utils/social-crypto.js'

const DEFAULT_NINEROUTER_BASE_URL = 'https://api.9router.com/v1'
const DEFAULT_ALLOWED_LOCAL_PORTS = new Set(['20128'])

function validationError(message, status = 400) {
  const err = new Error(message)
  err.status = status
  return err
}

export function hasNineRouterEncryptionKey() {
  const encoded = process.env.SOCIAL_CREDENTIALS_KEY || process.env.MAIL_CREDENTIALS_KEY
  if (!encoded) return false
  try {
    return Buffer.from(encoded, 'base64').length === 32
  } catch {
    return false
  }
}

export function encodeNineRouterApiKey(raw) {
  const value = String(raw || '').trim()
  if (!value) return ''
  if (value.startsWith('enc:')) return value
  if (hasNineRouterEncryptionKey()) {
    return `enc:${encryptSocialToken(value)}`
  }
  return value
}

export function decodeNineRouterApiKey(stored) {
  const value = String(stored || '').trim()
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

export function maskNineRouterApiKey(raw) {
  const key = String(raw || '').trim()
  if (!key) return ''
  if (key.length < 8) return '••••••••'
  return `••••••••${key.slice(-4)}`
}

function ipv4ToInt(ip) {
  const parts = ip.split('.')
  if (parts.length !== 4) return null
  let acc = 0
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null
    const num = Number(part)
    if (num < 0 || num > 255) return null
    acc = ((acc << 8) | num) >>> 0
  }
  return acc >>> 0
}

function inCidr4(ipInt, baseStr, prefixBits) {
  const baseInt = ipv4ToInt(baseStr)
  if (baseInt === null) return false
  const mask = prefixBits === 0 ? 0 : (~0 << (32 - prefixBits)) >>> 0
  return (ipInt & mask) >>> 0 === (baseInt & mask) >>> 0
}

function extractMappedIpv4(ipv6) {
  const lower = ipv6.toLowerCase()
  if (!lower.startsWith('::ffff:')) return null
  const tail = lower.slice(7)
  if (net.isIPv4(tail)) return tail
  const hexMatch = tail.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/)
  if (!hexMatch) return null
  const hi = Number.parseInt(hexMatch[1], 16)
  const lo = Number.parseInt(hexMatch[2], 16)
  return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`
}

export function isBlockedIpAddress(rawIp) {
  const cleaned = String(rawIp || '').trim().replace(/^\[|\]$/g, '').split('%')[0]
  const version = net.isIP(cleaned)
  if (version === 4) {
    const ipInt = ipv4ToInt(cleaned)
    if (ipInt === null) return true
    return (
      inCidr4(ipInt, '0.0.0.0', 8) ||
      inCidr4(ipInt, '10.0.0.0', 8) ||
      inCidr4(ipInt, '100.64.0.0', 10) ||
      inCidr4(ipInt, '127.0.0.0', 8) ||
      inCidr4(ipInt, '169.254.0.0', 16) ||
      inCidr4(ipInt, '172.16.0.0', 12) ||
      inCidr4(ipInt, '192.0.0.0', 24) ||
      inCidr4(ipInt, '192.0.2.0', 24) ||
      inCidr4(ipInt, '192.168.0.0', 16) ||
      inCidr4(ipInt, '198.18.0.0', 15) ||
      inCidr4(ipInt, '198.51.100.0', 24) ||
      inCidr4(ipInt, '203.0.113.0', 24) ||
      inCidr4(ipInt, '224.0.0.0', 4) ||
      inCidr4(ipInt, '240.0.0.0', 4)
    )
  }
  if (version === 6) {
    const lower = cleaned.toLowerCase()
    if (lower === '::' || lower === '::1') return true
    const mappedV4 = extractMappedIpv4(lower)
    if (mappedV4) return isBlockedIpAddress(mappedV4)
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true // fc00::/7 ULA
    if (/^fe[89ab]/i.test(lower)) return true // fe80::/10 link-local
    if (lower.startsWith('ff')) return true // multicast
    if (lower.startsWith('2001:db8:')) return true // documentation
    return false
  }
  return true
}

function getAllowedLoopbackPorts() {
  const allowed = new Set(DEFAULT_ALLOWED_LOCAL_PORTS)
  const extra = String(process.env.NINEROUTER_ALLOWED_LOCAL_PORTS || '')
    .split(',')
    .map((p) => p.trim())
    .filter((p) => /^\d{1,5}$/.test(p))
  for (const port of extra) allowed.add(port)

  const envUrl = String(process.env.NINEROUTER_BASE_URL || '').trim()
  if (envUrl) {
    try {
      const parsed = new URL(envUrl)
      if ((parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost') && parsed.port) {
        allowed.add(parsed.port)
      }
    } catch {}
  }
  return allowed
}

function isLoopbackHost(hostname) {
  return hostname === '127.0.0.1' || hostname === 'localhost'
}

export function validateNineRouterBaseUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim().replace(/\/+$/, '')
  if (!trimmed || trimmed.length > 512) {
    throw validationError('URL endpoint 9router tidak valid.')
  }

  let parsed
  try {
    parsed = new URL(trimmed)
  } catch {
    throw validationError('Format URL endpoint 9router tidak valid.')
  }

  if (!['https:', 'http:'].includes(parsed.protocol)) {
    throw validationError('URL endpoint 9router hanya mendukung protokol HTTP/HTTPS.')
  }

  if (parsed.username || parsed.password) {
    throw validationError('URL endpoint 9router tidak boleh menyertakan kredensial di dalam URL.')
  }

  if (parsed.search || parsed.hash) {
    throw validationError('URL endpoint 9router tidak boleh menyertakan query string atau fragment.')
  }

  const rawHost = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (!rawHost) {
    throw validationError('Hostname endpoint 9router tidak valid.')
  }

  if (isLoopbackHost(rawHost)) {
    const effectivePort = parsed.port || (parsed.protocol === 'https:' ? '443' : '80')
    const inTestRunner =
      (process.env.NODE_ENV === 'test' || Boolean(process.env.NODE_TEST_CONTEXT)) &&
      process.env.NINEROUTER_ENFORCE_LOOPBACK_PORT !== '1'
    const allowedPorts = getAllowedLoopbackPorts()
    if (!inTestRunner && !allowedPorts.has(effectivePort)) {
      throw validationError('Port loopback lokal tidak diizinkan untuk koneksi 9router.')
    }
    return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '')
  }

  if (parsed.protocol !== 'https:') {
    throw validationError('Endpoint 9router eksternal wajib menggunakan HTTPS.')
  }

  if (
    rawHost === 'metadata.google.internal' ||
    rawHost === 'metadata' ||
    rawHost.endsWith('.localhost') ||
    rawHost.endsWith('.local') ||
    rawHost.endsWith('.internal') ||
    /^\d+$/.test(rawHost) ||
    /^0x[0-9a-f]+$/i.test(rawHost)
  ) {
    throw validationError('Hostname internal atau metadata cloud tidak diizinkan.')
  }

  if (net.isIP(rawHost) && isBlockedIpAddress(rawHost)) {
    throw validationError('Alamat IP privat, loopback, atau metadata tidak diizinkan.')
  }

  return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '')
}

export async function assertSafeNineRouterEndpoint(endpointUrl) {
  const normalized = validateNineRouterBaseUrl(endpointUrl)
  const parsed = new URL(normalized)
  const rawHost = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '')

  if (isLoopbackHost(rawHost) || net.isIP(rawHost)) {
    return normalized
  }

  if (
    (process.env.NODE_ENV === 'test' || Boolean(process.env.NODE_TEST_CONTEXT)) &&
    process.env.NINEROUTER_SKIP_DNS_LOOKUP === '1'
  ) {
    return normalized
  }

  let records
  try {
    records = await dns.lookup(rawHost, { all: true, verbatim: true })
  } catch {
    throw validationError('Gagal memverifikasi DNS endpoint 9router.', 502)
  }

  if (!Array.isArray(records) || records.length === 0) {
    throw validationError('DNS endpoint 9router tidak ditemukan.', 502)
  }

  for (const record of records) {
    if (!record?.address || isBlockedIpAddress(record.address)) {
      throw validationError('DNS endpoint 9router mengarah ke jaringan internal yang diblokir.', 400)
    }
  }

  return normalized
}

export function resolveNineRouterRequestAuth({
  customBaseUrl,
  customApiKey,
  storedBaseUrl,
  storedApiKey,
}) {
  const effectiveStoredUrl = validateNineRouterBaseUrl(storedBaseUrl || DEFAULT_NINEROUTER_BASE_URL)
  const trimmedCustomUrl = typeof customBaseUrl === 'string' ? customBaseUrl.trim() : ''
  const trimmedCustomKey = typeof customApiKey === 'string' ? customApiKey.trim() : ''

  if (!trimmedCustomUrl) {
    return {
      baseUrl: effectiveStoredUrl,
      apiKey: trimmedCustomKey || String(storedApiKey || '').trim(),
      isDefaultTarget: !trimmedCustomKey || trimmedCustomKey === String(storedApiKey || '').trim(),
    }
  }

  const validatedCustomUrl = validateNineRouterBaseUrl(trimmedCustomUrl)
  const customOrigin = new URL(validatedCustomUrl).origin.toLowerCase()
  const storedOrigin = new URL(effectiveStoredUrl).origin.toLowerCase()

  if (customOrigin !== storedOrigin && !trimmedCustomKey) {
    throw validationError(
      'Masukkan API Key 9router secara eksplisit saat menguji atau memanggil URL endpoint yang berbeda.'
    )
  }

  const effectiveKey = trimmedCustomKey || String(storedApiKey || '').trim()
  return {
    baseUrl: validatedCustomUrl,
    apiKey: effectiveKey,
    isDefaultTarget:
      validatedCustomUrl === effectiveStoredUrl &&
      (!trimmedCustomKey || trimmedCustomKey === String(storedApiKey || '').trim()),
  }
}

export function sanitizeNineRouterError(rawMessage, fallback = 'Gagal menghubungi layanan AI.') {
  const text = String(rawMessage || '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]{6,}/gi, 'Bearer [REDACTED]')
    .replace(/\bsk-[A-Za-z0-9_-]{6,}\b/g, '[REDACTED_KEY]')
    .replace(
      /\b(api[_-]?key|x-api-key|x-goog-api-key|token|secret|password)\s*([:=])\s*[^\s"',;]+/gi,
      '$1$2[REDACTED]'
    )
    .replace(/https?:\/\/[^\s"',;<>)]+/gi, '[REDACTED_URL]')
    .replace(
      /\b(?:127\.0\.0\.1|localhost|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|169\.254\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})(?::\d{1,5})?\b/gi,
      '[INTERNAL_HOST]'
    )
    .replace(/\s+/g, ' ')
    .trim()

  return text ? text.slice(0, 320) : fallback
}
