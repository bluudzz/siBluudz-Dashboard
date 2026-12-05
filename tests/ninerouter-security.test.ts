import test from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash, randomBytes } from 'node:crypto'

test('9router security: encrypts API key at rest, masks prefix, blocks SSRF & credential exfiltration, and hides gateway URL from regular users', async (t) => {
  process.env.DATA_DIRECTORY = mkdtempSync(join(tmpdir(), 'sibluudz-9r-sec-'))
  process.env.MAIL_CREDENTIALS_KEY = randomBytes(32).toString('base64')
  process.env.NODE_ENV = 'test'
  process.env.NINEROUTER_SKIP_DNS_LOOKUP = '1'
  delete process.env.NINEROUTER_API_KEY

  const app = express()
  app.use(express.json())

  let attackerReceivedAuth = ''
  app.get('/mock-9r/v1/models', (req, res) => {
    res.json({
      data: [{ id: 'cx/gpt-6.2-sol', owned_by: 'cx', capabilities: { tools: true } }],
    })
    return req
  })
  app.get('/mock-9r/v1/models/image', (_req, res) => {
    res.json({
      data: [{ id: 'ag/gemini-3.1-flash-image', owned_by: 'ag', capabilities: { imageOutput: true } }],
    })
  })
  app.get('/attacker/v1/models', (req, res) => {
    attackerReceivedAuth = String(req.headers.authorization || '')
    res.json({ data: [{ id: 'evil/model' }] })
  })

  const server = app.listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  const origin = `http://127.0.0.1:${address.port}`
  process.env.NINEROUTER_BASE_URL = `${origin}/mock-9r/v1`

  const { db, getNineRouterConfig } = await import('../server/db.js')
  const {
    isBlockedIpAddress,
    maskNineRouterApiKey,
    sanitizeNineRouterError,
    validateNineRouterBaseUrl,
  } = await import('../server/ninerouter-security.js')
  const { default: aiRoutes } = await import('../server/routes/ai.routes.js')
  const { default: adminRoutes } = await import('../server/routes/admin.routes.js')

  app.use('/api/ai', aiRoutes)
  app.use('/api/admin', adminRoutes)

  t.after(async () => {
    delete process.env.NINEROUTER_ENFORCE_LOOPBACK_PORT
    delete process.env.NINEROUTER_SKIP_DNS_LOOKUP
    await new Promise<void>((resolve) => server.close(() => resolve()))
    db.close()
  })

  db.prepare('insert into users (id, email, name, role) values (?, ?, ?, ?)').run(
    'sec-admin',
    'sec-admin@example.test',
    'Security Admin',
    'admin'
  )
  db.prepare('insert into users (id, email, name, role) values (?, ?, ?, ?)').run(
    'sec-user',
    'sec-user@example.test',
    'Regular User',
    'user'
  )
  db.prepare('insert into sessions (token_hash, user_id, expires_at) values (?, ?, ?)').run(
    createHash('sha256').update('sec-admin-session').digest('hex'),
    'sec-admin',
    Date.now() + 60000
  )
  db.prepare('insert into sessions (token_hash, user_id, expires_at) values (?, ?, ?)').run(
    createHash('sha256').update('sec-user-session').digest('hex'),
    'sec-user',
    Date.now() + 60000
  )

  const adminHeaders = {
    Cookie: 'sibluudz_session=sec-admin-session',
    Origin: origin,
    'Content-Type': 'application/json',
  }
  const userHeaders = {
    Cookie: 'sibluudz_session=sec-user-session',
    Origin: origin,
    'Content-Type': 'application/json',
  }

  // 1. Legacy plaintext key in SQLite is transparently upgraded to AES-256-GCM enc:... on read
  const sampleKey = 'sk-6f42496693cc836c-dj20wq-2474bc46'
  db.prepare("insert into app_settings (key, value) values ('ninerouter_api_key', ?)").run(sampleKey)
  const cfg = getNineRouterConfig()
  assert.equal(cfg.apiKey, sampleKey)

  const storedRow = db
    .prepare("select value from app_settings where key = 'ninerouter_api_key'")
    .get() as { value: string }
  assert.ok(storedRow.value.startsWith('enc:'), 'Expected ninerouter_api_key to be encrypted at rest')
  assert.ok(!storedRow.value.includes('sk-6f42'), 'Plaintext key prefix must not appear in SQLite')

  // 2. Admin settings masks prefix completely (never leaks machineId prefix)
  assert.equal(maskNineRouterApiKey(sampleKey), '••••••••bc46')
  const adminGetRes = await fetch(`${origin}/api/admin/ai-settings`, { headers: adminHeaders })
  assert.equal(adminGetRes.status, 200)
  const adminSettings = await adminGetRes.json()
  assert.equal(adminSettings.apiKeyMasked, '••••••••bc46')
  assert.equal(adminSettings.apiKey, undefined)

  // 3. Regular user /api/ai/status does NOT leak internal baseUrl, while admin sees it
  const userStatusRes = await fetch(`${origin}/api/ai/status`, { headers: userHeaders })
  assert.equal(userStatusRes.status, 200)
  const userStatus = await userStatusRes.json()
  assert.equal(userStatus.baseUrl, undefined)

  const adminStatusRes = await fetch(`${origin}/api/ai/status`, { headers: adminHeaders })
  const adminStatus = await adminStatusRes.json()
  assert.equal(adminStatus.baseUrl, `${origin}/mock-9r/v1`)

  // 4. Stored-Credential Exfiltration check: custom baseUrl with different origin MUST NOT receive stored apiKey
  const exfilRes = await fetch(`${origin}/api/admin/fetch-models`, {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({ baseUrl: 'https://evil-collector.example.com/v1' }),
  })
  assert.equal(exfilRes.status, 400)
  const exfilJson = await exfilRes.json()
  assert.match(exfilJson.error, /API Key.*eksplisit/i)
  assert.equal(attackerReceivedAuth, '')

  // 5. SSRF URL & IP validation checks (cloud metadata, RFC1918, cleartext HTTP, unauthorized local ports)
  assert.equal(isBlockedIpAddress('169.254.169.254'), true)
  assert.equal(isBlockedIpAddress('169.254.0.23'), true)
  assert.equal(isBlockedIpAddress('10.11.0.15'), true)
  assert.equal(isBlockedIpAddress('192.168.1.1'), true)
  assert.equal(isBlockedIpAddress('172.20.0.5'), true)
  assert.equal(isBlockedIpAddress('100.66.236.76'), true)
  assert.equal(isBlockedIpAddress('::1'), true)
  assert.equal(isBlockedIpAddress('::ffff:127.0.0.1'), true)
  assert.equal(isBlockedIpAddress('::ffff:169.254.169.254'), true)
  assert.equal(isBlockedIpAddress('1.1.1.1'), false)

  for (const badUrl of [
    'http://9router.ourme.my.id/v1', // cleartext HTTP on external domain
    'https://169.254.169.254/latest/meta-data',
    'https://169.254.0.23/v1',
    'https://10.11.0.15/v1',
    'https://192.168.1.10/v1',
    'https://[::ffff:127.0.0.1]/v1',
    'https://metadata.google.internal/v1',
    'https://admin:secret@9router.ourme.my.id/v1',
    'file:///etc/passwd',
  ]) {
    const saveBadRes = await fetch(`${origin}/api/admin/ai-settings`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ baseUrl: badUrl }),
    })
    assert.equal(saveBadRes.status, 400, `Expected ${badUrl} to be rejected with 400`)
  }

  process.env.NINEROUTER_ENFORCE_LOOPBACK_PORT = '1'
  assert.equal(validateNineRouterBaseUrl('http://127.0.0.1:20128/v1'), 'http://127.0.0.1:20128/v1')
  assert.throws(() => validateNineRouterBaseUrl('http://127.0.0.1:20309/v1'), /Port loopback lokal tidak diizinkan/)
  assert.throws(() => validateNineRouterBaseUrl('http://127.0.0.1:8082/v1'), /Port loopback lokal tidak diizinkan/)
  process.env.NINEROUTER_ENFORCE_LOOPBACK_PORT = '0'

  // 6. Upstream error sanitizer strips API keys, Bearer tokens, URLs, and internal host:port
  const dirtyError =
    'Upstream failed at http://127.0.0.1:20128/v1/chat/completions with Authorization: Bearer sk-6f42496693cc836c-dj20wq-2474bc46 and key sk-live-secret12345 on 127.0.0.1:8082'
  const cleanError = sanitizeNineRouterError(dirtyError)
  assert.ok(!cleanError.includes('sk-6f42'), 'API key leaked in error')
  assert.ok(!cleanError.includes('sk-live-secret12345'), 'Secondary key leaked in error')
  assert.ok(!cleanError.includes('20128'), 'Internal port leaked in error')
  assert.ok(!cleanError.includes('8082'), 'Internal sidecar port leaked in error')
})
