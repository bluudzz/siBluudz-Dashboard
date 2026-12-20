import test from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash, randomBytes } from 'node:crypto'

function extractCookieValue(res: Response, name: string) {
  const cookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : []
  for (const raw of cookies) {
    const first = raw.split(';')[0]
    const eq = first.indexOf('=')
    if (eq > 0 && first.slice(0, eq) === name) {
      return first.slice(eq + 1)
    }
  }
  return ''
}

test('admin-only auth disables public registration, enforces rasterized single-use CAPTCHA, blocks non-admins, and locks brute-force', async (t) => {
  const tempRoot = mkdtempSync(join(tmpdir(), 'sibluudz-auth-sec-'))
  process.env.DATA_DIRECTORY = tempRoot
  process.env.MAIL_CREDENTIALS_KEY = randomBytes(32).toString('base64')
  process.env.NODE_ENV = 'test'

  const { db } = await import('../server/db.js')
  const { hashPassword } = await import('../server/middleware/auth.js')
  const {
    _peekCaptchaCodeForTest,
    blockExploitProbesMiddleware,
    securityHeadersMiddleware,
  } = await import('../server/security.js')
  const { default: authRoutes } = await import('../server/routes/auth.routes.js')
  const { default: adminRoutes } = await import('../server/routes/admin.routes.js')

  const app = express()
  app.disable('x-powered-by')
  app.use(securityHeadersMiddleware)
  app.use(blockExploitProbesMiddleware)
  app.use(express.json())
  app.use('/api', authRoutes)
  app.use('/api/admin', adminRoutes)
  app.get('/health', (_req, res) => res.json({ ok: true }))
  app.get('/invoice-app/index.html', (_req, res) => res.type('html').send('<!doctype html><html></html>'))

  const server = app.listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  const addr = server.address()
  assert.ok(addr && typeof addr !== 'string')
  const origin = `http://127.0.0.1:${addr.port}`

  t.after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()))
    db.close()
  })

  const adminPassHash = await hashPassword('AdminStrongPass!23')
  const userPassHash = await hashPassword('UserStrongPass!234')

  db.prepare('insert into users (id, email, username, password_hash, name, role, tier) values (?,?,?,?,?,?,?)').run(
    'admin-1',
    'admin@sibluudz.local',
    'bluudz',
    adminPassHash,
    'Main Admin',
    'admin',
    'pro'
  )
  db.prepare('insert into users (id, email, password_hash, name, role, tier) values (?,?,?,?,?,?)').run(
    'intruder-1',
    'temp@euploading.com',
    userPassHash,
    'Temp User',
    'user',
    'free'
  )

  // 1. Security headers & exploit probe blocking
  const healthRes = await fetch(`${origin}/health`)
  assert.equal(healthRes.headers.get('x-frame-options'), 'DENY')
  assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff')
  assert.equal(healthRes.headers.get('x-powered-by'), null)
  assert.match(healthRes.headers.get('content-security-policy') || '', /frame-ancestors 'none'/)
  assert.match(healthRes.headers.get('content-security-policy') || '', /frame-src 'self'/)
  assert.doesNotMatch(healthRes.headers.get('content-security-policy') || '', /unpkg\.com|cdnjs\.cloudflare\.com/)

  // Invoice editor route allows same-origin framing + CDN libraries required for icons & PDF export
  const invoiceFrameRes = await fetch(`${origin}/invoice-app/index.html`)
  assert.equal(invoiceFrameRes.headers.get('x-frame-options'), 'SAMEORIGIN')
  const invoiceCsp = invoiceFrameRes.headers.get('content-security-policy') || ''
  assert.match(invoiceCsp, /frame-ancestors 'self'/)
  assert.match(invoiceCsp, /script-src[^;]*https:\/\/unpkg\.com/)
  assert.match(invoiceCsp, /script-src[^;]*https:\/\/cdnjs\.cloudflare\.com/)

  for (const probePath of ['/.env', '/.git/config', '/wp-login.php', '/phpmyadmin/']) {
    const probeRes = await fetch(`${origin}${probePath}`)
    assert.equal(probeRes.status, 404)
  }

  // 2. Public registration is completely closed (403)
  const regRes = await fetch(`${origin}/api/auth/register`, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Stranger',
      email: 'stranger@temp.test',
      password: 'StrangerPassword123!',
    }),
  })
  assert.equal(regRes.status, 403)
  const strangerRow = db.prepare('select id from users where email = ?').get('stranger@temp.test')
  assert.equal(strangerRow, undefined)

  // 3. CAPTCHA endpoint returns rasterized PNG bitmap (never leaks plaintext code in payload)
  const cap1Res = await fetch(`${origin}/api/auth/captcha`)
  assert.equal(cap1Res.status, 200)
  const cap1 = await cap1Res.json()
  assert.ok(cap1.challengeId)
  assert.match(cap1.imageDataUrl, /^data:image\/png;base64,/)
  const code1 = _peekCaptchaCodeForTest(cap1.challengeId)
  assert.equal(code1.length, 5)
  assert.equal(JSON.stringify(cap1).includes(code1), false)

  // 4. Login without CAPTCHA or wrong CAPTCHA is rejected (400)
  const noCapLogin = await fetch(`${origin}/api/auth/login`, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'bluudz', password: 'AdminStrongPass!23' }),
  })
  assert.equal(noCapLogin.status, 400)

  // 5. Non-admin account CANNOT log in even with valid password + valid CAPTCHA
  const capForNonAdmin = await (await fetch(`${origin}/api/auth/captcha`)).json()
  const codeNonAdmin = _peekCaptchaCodeForTest(capForNonAdmin.challengeId)
  const nonAdminLogin = await fetch(`${origin}/api/auth/login`, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identifier: 'temp@euploading.com',
      password: 'UserStrongPass!234',
      captchaId: capForNonAdmin.challengeId,
      captchaAnswer: codeNonAdmin,
    }),
  })
  assert.equal(nonAdminLogin.status, 401)

  // 6. Stale non-admin session is immediately revoked on /api/auth/status
  db.prepare('insert into sessions (token_hash, user_id, expires_at) values (?,?,?)').run(
    createHash('sha256').update('stale-user-tok').digest('hex'),
    'intruder-1',
    Date.now() + 60_000
  )
  const staleStatus = await fetch(`${origin}/api/auth/status`, {
    headers: { Cookie: 'sibluudz_session=stale-user-tok' },
  })
  assert.equal((await staleStatus.json()).authenticated, false)
  const remainingStale = db.prepare('select count(*) as cnt from sessions where user_id = ?').get('intruder-1') as {
    cnt: number
  }
  assert.equal(remainingStale.cnt, 0)

  // 7. Valid Admin login with valid CAPTCHA succeeds, and replaying the same CAPTCHA fails
  const capAdmin = await (await fetch(`${origin}/api/auth/captcha`)).json()
  const codeAdmin = _peekCaptchaCodeForTest(capAdmin.challengeId)
  const adminLogin = await fetch(`${origin}/api/auth/login`, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identifier: 'bluudz',
      password: 'AdminStrongPass!23',
      captchaId: capAdmin.challengeId,
      captchaAnswer: codeAdmin,
    }),
  })
  assert.equal(adminLogin.status, 200)
  const adminCookie = extractCookieValue(adminLogin, 'sibluudz_session')
  assert.ok(adminCookie)

  const replayLogin = await fetch(`${origin}/api/auth/login`, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identifier: 'bluudz',
      password: 'AdminStrongPass!23',
      captchaId: capAdmin.challengeId,
      captchaAnswer: codeAdmin,
    }),
  })
  assert.equal(replayLogin.status, 400)

  // 8. Admin can purge all non-admin accounts in one call
  const purgeRes = await fetch(`${origin}/api/admin/users/purge-non-admin`, {
    method: 'POST',
    headers: { Cookie: `sibluudz_session=${adminCookie}`, Origin: origin },
  })
  assert.equal(purgeRes.status, 200)
  assert.equal((await purgeRes.json()).deletedCount, 1)
  const nonAdminsLeft = db.prepare("select count(*) as cnt from users where role != 'admin'").get() as { cnt: number }
  assert.equal(nonAdminsLeft.cnt, 0)

  // 9. Honeypot field triggers 403 and repeated failures trigger 429 lockout
  const honeypotRes = await fetch(`${origin}/api/auth/login`, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identifier: 'bluudz',
      password: 'wrong',
      website: 'https://bot.example',
    }),
  })
  assert.equal(honeypotRes.status, 403)

  // 2 prior IP strikes already recorded (nonAdminLogin + honeypotRes), so 3 more reach the 5-strike threshold
  for (let i = 0; i < 3; i += 1) {
    const cap = await (await fetch(`${origin}/api/auth/captcha`)).json()
    const code = _peekCaptchaCodeForTest(cap.challengeId)
    const bad = await fetch(`${origin}/api/auth/login`, {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: 'bluudz',
        password: 'WrongPassword999!',
        captchaId: cap.challengeId,
        captchaAnswer: code,
      }),
    })
    assert.equal(bad.status, 401)
  }

  const lockedCap = await (await fetch(`${origin}/api/auth/captcha`)).json()
  const lockedCode = _peekCaptchaCodeForTest(lockedCap.challengeId)
  const lockedRes = await fetch(`${origin}/api/auth/login`, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identifier: 'bluudz',
      password: 'AdminStrongPass!23',
      captchaId: lockedCap.challengeId,
      captchaAnswer: lockedCode,
    }),
  })
  assert.equal(lockedRes.status, 429)
  assert.ok(Number(lockedRes.headers.get('retry-after') || '0') > 0)
})
