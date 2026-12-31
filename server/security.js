import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import sharp from 'sharp'

const CAPTCHA_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
const CAPTCHA_LENGTH = 5
const CAPTCHA_TTL_MS = 3 * 60 * 1000
const CAPTCHA_MAX_STORE = 4000
const CAPTCHA_ISSUE_WINDOW_MS = 10 * 60 * 1000
const CAPTCHA_MAX_ISSUES_PER_IP = 35
const MIN_HUMAN_SOLVE_MS = process.env.NODE_ENV === 'test' ? 0 : 350

const LOGIN_FAIL_WINDOW_MS = 15 * 60 * 1000
const LOGIN_MAX_FAILS = 5
const LOGIN_LOCKOUT_MS = 15 * 60 * 1000
const MAX_TRACKED_KEYS = 8000

const captchaChallenges = new Map()
const captchaIssueLog = new Map()
const loginFailures = new Map()

const BLOCKED_PROBE_PATTERNS = [
  /^\/\.env(\..+)?$/i,
  /^\/\.git(\/|$)/i,
  /^\/\.svn(\/|$)/i,
  /^\/\.aws(\/|$)/i,
  /^\/wp-(admin|login|content|includes)(\/|\.php|$)/i,
  /^\/xmlrpc\.php$/i,
  /^\/phpmyadmin(\/|$)/i,
  /^\/vendor\/phpunit(\/|$)/i,
  /^\/actuator(\/|$)/i,
  /^\/cgi-bin(\/|$)/i,
  /\.php$/i,
  /\.asp(x)?$/i,
]

function pruneMapByLimit(map, limit) {
  if (map.size <= limit) return
  const excess = map.size - limit
  let removed = 0
  for (const key of map.keys()) {
    map.delete(key)
    removed += 1
    if (removed >= excess) break
  }
}

function pruneExpiredChallenges(now = Date.now()) {
  for (const [id, entry] of captchaChallenges.entries()) {
    if (entry.expiresAt <= now) {
      captchaChallenges.delete(id)
    }
  }
  pruneMapByLimit(captchaChallenges, CAPTCHA_MAX_STORE)
}

function generateCaptchaCode(length = CAPTCHA_LENGTH) {
  let out = ''
  for (let i = 0; i < length; i += 1) {
    out += CAPTCHA_ALPHABET[randomInt(0, CAPTCHA_ALPHABET.length)]
  }
  return out
}

// OS-independent geometric stroke glyphs (10x14 grid) so sharp/librsvg never depends on host fonts
const GLYPH_PATHS = {
  '2': 'M1,4 C1,1 9,1 9,4.5 C9,8 1,9.5 1,13 L9,13',
  '3': 'M1.5,2.5 C3,1 8.5,1 8.5,4.2 C8.5,6.5 5.5,7 4,7 C6,7 9,7.8 9,10.5 C9,13.2 3,13.5 1.2,11.5',
  '4': 'M7.5,13 L7.5,1 L1,9.5 L9.5,9.5',
  '5': 'M8.5,1.5 L2,1.5 L1.5,6.5 C3.5,5.2 9,5.5 9,9.5 C9,13 3,13.5 1.2,11.5',
  '6': 'M8,2 C4,1 1.2,4.5 1.2,8.5 C1.2,12 4,13.2 6.5,13 C9,12.8 9.2,9.5 7,8 C5,6.8 2,7.5 1.4,9',
  '7': 'M1,1.5 L9,1.5 L3.5,13',
  '8': 'M5,6.8 C2,6.2 1.8,1.5 5,1.5 C8.2,1.5 8,6.2 5,6.8 C1.2,7.5 1.2,13 5,13 C8.8,13 8.8,7.5 5,6.8',
  '9': 'M2,12 C6,13 8.8,9.5 8.8,5.5 C8.8,2 6,1 3.5,1.2 C1,1.5 0.8,4.8 3,6.2 C5,7.4 8,6.8 8.6,5.2',
  A: 'M1,13 L5,1 L9,13 M2.4,9 L7.6,9',
  B: 'M1.5,1.5 L1.5,13 M1.5,1.5 L6.2,1.5 C8.8,1.5 8.8,6.8 6,6.8 L1.5,6.8 M6,6.8 C9.2,6.8 9.2,13 6.2,13 L1.5,13',
  C: 'M8.8,3.2 C6.8,0.8 1.5,1.2 1.5,7.2 C1.5,13.2 6.8,13.5 8.8,11',
  D: 'M1.5,1.5 L1.5,13 M1.5,1.5 L5.2,1.5 C9.5,1.5 9.5,13 5.2,13 L1.5,13',
  E: 'M8.5,1.5 L1.5,1.5 L1.5,13 L8.5,13 M1.5,7 L7,7',
  F: 'M8.5,1.5 L1.5,1.5 L1.5,13 M1.5,7 L7,7',
  G: 'M8.5,3 C6.5,0.8 1.4,1.5 1.4,7.2 C1.4,13 7.2,13.5 8.8,10.8 L8.8,7.5 L5.2,7.5',
  H: 'M1.5,1.5 L1.5,13 M8.5,1.5 L8.5,13 M1.5,7 L8.5,7',
  J: 'M7.8,1.5 L7.8,9.8 C7.8,13.2 2,13.2 1.5,9.8',
  K: 'M1.5,1.5 L1.5,13 M8.5,1.5 L2,7.5 L8.8,13',
  L: 'M1.8,1.5 L1.8,13 L8.8,13',
  M: 'M1,13 L1,1.5 L5,8 L9,1.5 L9,13',
  N: 'M1.5,13 L1.5,1.5 L8.5,13 L8.5,1.5',
  P: 'M1.5,13 L1.5,1.5 L6.2,1.5 C9.2,1.5 9.2,7.2 6.2,7.2 L1.5,7.2',
  Q: 'M5,1.5 C1.2,1.5 1.2,12.5 5,12.5 C8.8,12.5 8.8,1.5 5,1.5 M6,9.8 L9.2,13.2',
  R: 'M1.5,13 L1.5,1.5 L6.2,1.5 C9,1.5 9,7 6,7 L1.5,7 M5.5,7 L8.8,13',
  S: 'M8.5,3 C6.8,0.8 1.5,1 1.8,4.2 C2,7 8.5,7 8.5,10.2 C8.5,13.2 2.8,13.4 1.2,11',
  T: 'M1,1.5 L9,1.5 M5,1.5 L5,13',
  U: 'M1.5,1.5 L1.5,9.5 C1.5,13.2 8.5,13.2 8.5,9.5 L8.5,1.5',
  V: 'M1,1.5 L5,13 L9,1.5',
  W: 'M0.8,1.5 L2.8,13 L5,5.5 L7.2,13 L9.2,1.5',
  X: 'M1.2,1.5 L8.8,13 M8.8,1.5 L1.2,13',
  Y: 'M1,1.5 L5,7.2 L9,1.5 M5,7.2 L5,13',
  Z: 'M1.2,1.5 L8.8,1.5 L1.2,13 L8.8,13',
}

function renderCaptchaSvg(code) {
  const width = 220
  const height = 64
  const glyphColors = ['#f8fafc', '#38bdf8', '#a5f3fc', '#e2e8f0', '#7dd3fc']
  const strokeColors = ['#1e293b', '#334155', '#0369a1', '#475569']

  let noiseLines = ''
  for (let i = 0; i < 7; i += 1) {
    const x1 = randomInt(4, 45)
    const y1 = randomInt(8, height - 8)
    const cx = randomInt(70, 150)
    const cy = randomInt(4, height - 4)
    const x2 = randomInt(width - 45, width - 4)
    const y2 = randomInt(8, height - 8)
    const color = strokeColors[randomInt(0, strokeColors.length)]
    const strokeW = (1.1 + randomInt(0, 12) / 10).toFixed(1)
    noiseLines += `<path d="M${x1},${y1} Q${cx},${cy} ${x2},${y2}" fill="none" stroke="${color}" stroke-width="${strokeW}" opacity="0.78"/>`
  }

  let noiseDots = ''
  for (let i = 0; i < 32; i += 1) {
    const cx = randomInt(6, width - 6)
    const cy = randomInt(6, height - 6)
    const r = (0.9 + randomInt(0, 12) / 10).toFixed(1)
    const color = strokeColors[randomInt(0, strokeColors.length)]
    noiseDots += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}" opacity="0.68"/>`
  }

  let glyphs = ''
  const step = 38
  const startX = 20
  for (let i = 0; i < code.length; i += 1) {
    const d = GLYPH_PATHS[code[i]] || GLYPH_PATHS.A
    const x = startX + i * step + randomInt(-3, 4)
    const y = 16 + randomInt(-4, 5)
    const rotate = randomInt(-15, 16)
    const scale = (2.05 + randomInt(0, 30) / 100).toFixed(2)
    const color = glyphColors[i % glyphColors.length]
    glyphs += `<g transform="translate(${x} ${y}) rotate(${rotate} 10 15) scale(${scale})"><path d="${d}" fill="none" stroke="${color}" stroke-width="2.15" stroke-linecap="round" stroke-linejoin="round"/></g>`
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`
    + `<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#090d16"/><stop offset="100%" stop-color="#111827"/></linearGradient></defs>`
    + `<rect width="${width}" height="${height}" rx="10" fill="url(#bg)" stroke="#1e293b" stroke-width="1.5"/>`
    + noiseDots
    + noiseLines
    + glyphs
    + `</svg>`
}

export function getClientIp(req) {
  return String(req.ip || req.socket?.remoteAddress || 'unknown').slice(0, 120)
}

export async function issueCaptchaChallenge(req) {
  const now = Date.now()
  pruneExpiredChallenges(now)

  const ip = getClientIp(req)
  const recentIssues = (captchaIssueLog.get(ip) || []).filter((ts) => now - ts < CAPTCHA_ISSUE_WINDOW_MS)
  if (recentIssues.length >= CAPTCHA_MAX_ISSUES_PER_IP) {
    const err = new Error('Terlalu banyak permintaan CAPTCHA. Silakan tunggu beberapa menit.')
    err.status = 429
    throw err
  }
  recentIssues.push(now)
  captchaIssueLog.set(ip, recentIssues)
  pruneMapByLimit(captchaIssueLog, MAX_TRACKED_KEYS)

  const challengeId = randomBytes(18).toString('base64url')
  const code = generateCaptchaCode()
  const svg = renderCaptchaSvg(code)
  const pngBuffer = await sharp(Buffer.from(svg, 'utf8')).png({ compressionLevel: 8 }).toBuffer()

  captchaChallenges.set(challengeId, {
    code,
    ip,
    issuedAt: now,
    expiresAt: now + CAPTCHA_TTL_MS,
  })

  return {
    challengeId,
    imageDataUrl: `data:image/png;base64,${pngBuffer.toString('base64')}`,
    expiresInSeconds: Math.floor(CAPTCHA_TTL_MS / 1000),
  }
}

export function _peekCaptchaCodeForTest(challengeId) {
  if (process.env.NODE_ENV !== 'test') {
    throw new Error('Test helper unavailable outside test environment.')
  }
  return captchaChallenges.get(challengeId)?.code || ''
}

export function verifyCaptchaChallenge(req, challengeId, rawAnswer) {
  const now = Date.now()
  pruneExpiredChallenges(now)

  if (typeof challengeId !== 'string' || !challengeId.trim()) {
    return { ok: false, error: 'Verifikasi CAPTCHA wajib diisi.' }
  }
  const entry = captchaChallenges.get(challengeId.trim())
  // Always consume challenge immediately on first verification attempt (anti-replay)
  captchaChallenges.delete(challengeId.trim())

  if (!entry || entry.expiresAt <= now) {
    return { ok: false, error: 'Kode CAPTCHA sudah kedaluwarsa. Muat ulang kode baru.' }
  }

  const ip = getClientIp(req)
  if (entry.ip !== ip) {
    return { ok: false, error: 'Sesi CAPTCHA tidak cocok. Silakan muat ulang CAPTCHA.' }
  }

  if (MIN_HUMAN_SOLVE_MS > 0 && now - entry.issuedAt < MIN_HUMAN_SOLVE_MS) {
    return { ok: false, error: 'Verifikasi terlalu cepat. Silakan coba kembali.' }
  }

  const cleaned = typeof rawAnswer === 'string'
    ? rawAnswer.trim().toUpperCase().replace(/\s+/g, '')
    : ''
  if (cleaned.length !== entry.code.length) {
    return { ok: false, error: 'Kode CAPTCHA salah. Silakan masukkan kode baru.' }
  }

  const expectedBuf = Buffer.from(entry.code, 'utf8')
  const actualBuf = Buffer.from(cleaned, 'utf8')
  const matched = expectedBuf.length === actualBuf.length && timingSafeEqual(expectedBuf, actualBuf)
  if (!matched) {
    return { ok: false, error: 'Kode CAPTCHA salah. Silakan masukkan kode baru.' }
  }

  return { ok: true }
}

export function checkLoginLockout(req, identifier = '') {
  const now = Date.now()
  const ip = getClientIp(req)
  const normId = String(identifier || '').trim().toLowerCase().slice(0, 120)
  const keys = normId ? [`ip:${ip}`, `acct:${ip}:${normId}`] : [`ip:${ip}`]

  for (const key of keys) {
    const state = loginFailures.get(key)
    if (!state) continue
    if (state.lockedUntil && state.lockedUntil > now) {
      const retryAfterSec = Math.max(1, Math.ceil((state.lockedUntil - now) / 1000))
      return { locked: true, retryAfterSec }
    }
    const recent = state.attempts.filter((ts) => now - ts < LOGIN_FAIL_WINDOW_MS)
    if (recent.length === 0 && (!state.lockedUntil || state.lockedUntil <= now)) {
      loginFailures.delete(key)
    } else {
      state.attempts = recent
      state.lockedUntil = 0
    }
  }
  return { locked: false, retryAfterSec: 0 }
}

export function recordLoginFailure(req, identifier = '') {
  const now = Date.now()
  const ip = getClientIp(req)
  const normId = String(identifier || '').trim().toLowerCase().slice(0, 120)
  const keys = normId ? [`ip:${ip}`, `acct:${ip}:${normId}`] : [`ip:${ip}`]

  for (const key of keys) {
    const existing = loginFailures.get(key) || { attempts: [], lockedUntil: 0 }
    const attempts = existing.attempts.filter((ts) => now - ts < LOGIN_FAIL_WINDOW_MS)
    attempts.push(now)
    const lockedUntil = attempts.length >= LOGIN_MAX_FAILS ? now + LOGIN_LOCKOUT_MS : existing.lockedUntil
    loginFailures.set(key, { attempts, lockedUntil })
  }
  pruneMapByLimit(loginFailures, MAX_TRACKED_KEYS)
}

export function clearLoginFailures(req, identifier = '') {
  const ip = getClientIp(req)
  const normId = String(identifier || '').trim().toLowerCase().slice(0, 120)
  if (normId) {
    loginFailures.delete(`acct:${ip}:${normId}`)
  }
}

export function securityHeadersMiddleware(req, res, next) {
  const isInvoiceEditor = req.path === '/invoice-app/index.html' || req.path === '/invoice-app/'
  const isLinkTree = req.path === '/linktree/' || req.path === '/linktree/index.html'
  // Link tree loads FontAwesome (stylesheet + webfonts) from cdnjs
  const linkTreeCdn = isLinkTree ? ' https://cdnjs.cloudflare.com' : ''
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', isInvoiceEditor ? 'SAMEORIGIN' : 'DENY')
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()')
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none')
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups')

  const isHttps = req.secure || req.get('x-forwarded-proto') === 'https' || process.env.NODE_ENV === 'production'
  if (isHttps) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
  }

  const scriptSrc = isInvoiceEditor
    ? "script-src 'self' 'unsafe-inline' https://unpkg.com https://cdnjs.cloudflare.com"
    : "script-src 'self' 'unsafe-inline'"

  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      scriptSrc,
      `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com${linkTreeCdn}`,
      `font-src 'self' data: https://fonts.gstatic.com${linkTreeCdn}`,
      "img-src 'self' data: blob: https:",
      "media-src 'self' data: blob: https:",
      "connect-src 'self' https: ws: wss:",
      "frame-src 'self'",
      isInvoiceEditor ? "frame-ancestors 'self'" : "frame-ancestors 'none'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self' https://accounts.google.com",
    ].join('; ')
  )

  next()
}

export function blockExploitProbesMiddleware(req, res, next) {
  const reqPath = req.path || ''
  for (const pattern of BLOCKED_PROBE_PATTERNS) {
    if (pattern.test(reqPath)) {
      return res.status(404).type('text/plain').send('Not Found')
    }
  }
  next()
}
