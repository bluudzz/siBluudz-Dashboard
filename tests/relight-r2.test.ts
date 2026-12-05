import test from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { createHash, randomBytes } from 'node:crypto'
import { existsSync, mkdtempSync, readdirSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'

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

function sha256Hex(buf: Buffer) {
  return createHash('sha256').update(buf).digest('hex')
}

test('Cloudflare R2 storage uploads, presigns, serves CDN URLs, migrates local history, and cleans expired objects', async (t) => {
  const tempRoot = mkdtempSync(join(tmpdir(), 'sibluudz-relight-r2-'))
  process.env.DATA_DIRECTORY = tempRoot
  process.env.MAIL_CREDENTIALS_KEY = randomBytes(32).toString('base64')
  process.env.NODE_ENV = 'test'

  // Start mock S3 / R2 HTTP server
  const objects = new Map<string, { body: Buffer; contentType: string; cacheControl: string }>()
  const r2Requests: Array<{ method: string; path: string; auth?: string; presigned: boolean }> = []
  const expectedAccessKey = 'r2_test_access_key'
  const expectedSecretKey = 'r2_test_secret_key_value_123456'
  const expectedBucket = 'relight-test-bucket'
  let expectedRegion = 'auto'

  const r2App = express()
  r2App.use('/cdn', (req, res) => {
    const key = decodeURIComponent(req.path.replace(/^\/+/, ''))
    const obj = objects.get(key)
    if (!obj) return res.status(404).end()
    res.setHeader('Content-Type', obj.contentType)
    res.end(obj.body)
  })

  r2App.use(async (req, res) => {
    const chunks: Buffer[] = []
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
    }
    const body = Buffer.concat(chunks)

    const authHeader = String(req.headers.authorization || '')
    const amzDate = String(req.headers['x-amz-date'] || '')
    const amzSha = String(req.headers['x-amz-content-sha256'] || '')
    const presignedAlgo = String(req.query['X-Amz-Algorithm'] || '')
    const presignedCred = String(req.query['X-Amz-Credential'] || '')
    const presignedSig = String(req.query['X-Amz-Signature'] || '')
    const isPresigned = req.method === 'GET' && Boolean(presignedAlgo && presignedSig)

    r2Requests.push({
      method: req.method,
      path: req.path,
      auth: authHeader || undefined,
      presigned: isPresigned,
    })

    if (isPresigned) {
      if (
        presignedAlgo !== 'AWS4-HMAC-SHA256' ||
        !presignedCred.startsWith(`${expectedAccessKey}/`) ||
        !presignedCred.includes(`/${expectedRegion}/s3/aws4_request`)
      ) {
        return res.status(403).end()
      }
    } else {
      if (
        !authHeader.startsWith(`AWS4-HMAC-SHA256 Credential=${expectedAccessKey}/`) ||
        !authHeader.includes(`/${expectedRegion}/s3/aws4_request`) ||
        !amzDate ||
        !amzSha
      ) {
        return res.status(403).end()
      }
      if (req.method === 'PUT' && amzSha !== sha256Hex(body)) {
        return res.status(400).send('ChecksumMismatch')
      }
    }

    const parts = req.path.replace(/^\/+/, '').split('/')
    const bucket = parts[0]
    const key = parts.slice(1).map((seg) => decodeURIComponent(seg)).join('/')
    if (bucket !== expectedBucket) {
      return res.status(404).end()
    }

    if (!key) {
      if (req.method === 'HEAD' || req.method === 'GET') {
        return res.status(200).end()
      }
      return res.status(400).end()
    }

    if (req.method === 'PUT') {
      objects.set(key, {
        body,
        contentType: String(req.headers['content-type'] || 'application/octet-stream'),
        cacheControl: String(req.headers['cache-control'] || ''),
      })
      return res.status(200).end()
    }

    if (req.method === 'GET' || req.method === 'HEAD') {
      const obj = objects.get(key)
      if (!obj) return res.status(404).end()
      res.setHeader('Content-Type', obj.contentType)
      return req.method === 'HEAD' ? res.status(200).end() : res.status(200).end(obj.body)
    }

    if (req.method === 'DELETE') {
      objects.delete(key)
      return res.status(204).end()
    }

    return res.status(405).end()
  })

  const r2Server = r2App.listen(0, '127.0.0.1')
  await new Promise((resolve) => r2Server.once('listening', resolve))
  const r2Addr = r2Server.address()
  assert.ok(r2Addr && typeof r2Addr !== 'string')
  const r2Endpoint = `http://127.0.0.1:${r2Addr.port}`
  const r2PublicCdn = `${r2Endpoint}/cdn`

  const { db, setSetting } = await import('../server/db.js')
  const { createRelightAdminRouter, createRelightPublicRouter } = await import('../server/routes/relight.routes.js')
  const { cleanupExpiredGeneratedFiles } = await import('../server/generated-cleanup.js')
  const { hasUnwantedImageMetadata } = await import('../server/image-metadata.js')

  const cleanSourceBuf = await sharp({
    create: { width: 16, height: 16, channels: 3, background: { r: 100, g: 120, b: 140 } },
  })
    .png()
    .toBuffer()
  const dirtyAfterBuf = await sharp({
    create: { width: 16, height: 16, channels: 3, background: { r: 180, g: 190, b: 200 } },
  })
    .withMetadata({
      exif: { IFD0: { Software: 'Google AI', ImageDescription: 'Made with Google AI' } },
    })
    .png()
    .toBuffer()
  assert.equal(hasUnwantedImageMetadata(dirtyAfterBuf), true)

  const cleanSourceUri = `data:image/png;base64,${cleanSourceBuf.toString('base64')}`
  const dirtyAfterUri = `data:image/png;base64,${dirtyAfterBuf.toString('base64')}`

  const samplesDir = join(tempRoot, 'relight-samples')
  const historyDir = join(tempRoot, 'relight-history')
  const app = express()
  app.use(express.json({ limit: '16mb' }))
  app.use(
    '/api/relight',
    createRelightPublicRouter({
      samplesDir,
      historyDir,
      callImageEdit: async () => ({
        image: dirtyAfterUri,
        model: 'ag/gemini-3.1-flash-image',
        output: {
          width: 16,
          height: 16,
          bytes: dirtyAfterBuf.length,
          format: 'png',
          requestedResolution: '2K',
          resolutionMatched: true,
        },
      }),
    })
  )
  app.use(
    '/api/admin/relight',
    createRelightAdminRouter({
      samplesDir,
      historyDir,
    })
  )

  const server = app.listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  const addr = server.address()
  assert.ok(addr && typeof addr !== 'string')
  const origin = `http://127.0.0.1:${addr.port}`

  t.after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()))
    await new Promise<void>((resolve) => r2Server.close(() => resolve()))
    db.close()
  })

  // Seed admin user & Relight client user
  db.prepare('insert into users (id, email, name, role) values (?,?,?,?)').run(
    'main-admin',
    'admin@sibluudz.local',
    'Admin',
    'admin'
  )
  db.prepare('insert into sessions (token_hash, user_id, expires_at) values (?,?,?)').run(
    createHash('sha256').update('main-admin-tok').digest('hex'),
    'main-admin',
    Date.now() + 60_000
  )
  setSetting('ninerouter_api_key', 'test-9router-key')

  const createRes = await fetch(`${origin}/api/admin/relight/users`, {
    method: 'POST',
    headers: {
      Cookie: 'sibluudz_session=main-admin-tok',
      Origin: origin,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: 'R2 Client',
      username: 'r2_client',
      password: 'secret123',
      dailyLimit: 20,
    }),
  })
  assert.equal(createRes.status, 201)
  const { user: relightUser } = await createRes.json()

  // Seed one pre-existing dirty local history entry on VPS disk before turning R2 on
  await mkdir(historyDir, { recursive: true })
  await writeFile(join(historyDir, 'local-item-before.png'), cleanSourceBuf)
  await writeFile(join(historyDir, 'local-item-after.png'), dirtyAfterBuf)
  db.prepare(
    `insert into relight_history (
       id, user_id, preset, settings_json, before_filename, before_mime,
       after_filename, after_mime, width, height, storage_provider
     ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    'local-item-1',
    relightUser.id,
    'strobist',
    JSON.stringify({ preset: 'strobist', intensity: 'medium' }),
    'local-item-before.png',
    'image/png',
    'local-item-after.png',
    'image/png',
    16,
    16,
    'local'
  )

  // Reject incomplete enablement & bad secret test
  const badSave = await fetch(`${origin}/api/admin/relight/r2/config`, {
    method: 'POST',
    headers: {
      Cookie: 'sibluudz_session=main-admin-tok',
      Origin: origin,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ enabled: true, bucketName: expectedBucket }),
  })
  assert.equal(badSave.status, 400)

  const badTest = await fetch(`${origin}/api/admin/relight/r2/test`, {
    method: 'POST',
    headers: {
      Cookie: 'sibluudz_session=main-admin-tok',
      Origin: origin,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      accountId: 'acc1234',
      endpoint: r2Endpoint,
      bucketName: expectedBucket,
      accessKeyId: 'wrong_key',
      secretAccessKey: 'wrong_secret',
    }),
  })
  assert.equal(badTest.status, 403)

  // Save valid R2 config (private presigned mode first)
  const testRes = await fetch(`${origin}/api/admin/relight/r2/test`, {
    method: 'POST',
    headers: {
      Cookie: 'sibluudz_session=main-admin-tok',
      Origin: origin,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      enabled: true,
      accountId: 'acc1234',
      endpoint: r2Endpoint,
      bucketName: expectedBucket,
      accessKeyId: expectedAccessKey,
      secretAccessKey: expectedSecretKey,
      prefix: 'studio-archive',
    }),
  })
  assert.equal(testRes.status, 200)
  assert.equal((await testRes.json()).ok, true)

  const saveRes = await fetch(`${origin}/api/admin/relight/r2/config`, {
    method: 'POST',
    headers: {
      Cookie: 'sibluudz_session=main-admin-tok',
      Origin: origin,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      enabled: true,
      accountId: 'acc1234',
      endpoint: r2Endpoint,
      bucketName: expectedBucket,
      accessKeyId: expectedAccessKey,
      secretAccessKey: expectedSecretKey,
      prefix: 'studio-archive',
    }),
  })
  assert.equal(saveRes.status, 200)
  const saveJson = await saveRes.json()
  assert.equal(saveJson.r2Storage.active, true)
  assert.equal(saveJson.r2Storage.hasSecretAccessKey, true)
  assert.equal('secretAccessKey' in saveJson.r2Storage, false)

  // Overview exposes public R2 config (without secret) & local/r2 counts
  const ovRes = await fetch(`${origin}/api/admin/relight/overview`, {
    headers: { Cookie: 'sibluudz_session=main-admin-tok' },
  })
  const ovJson = await ovRes.json()
  assert.equal(ovJson.stats.localHistoryCount, 1)
  assert.equal(ovJson.stats.r2HistoryCount, 0)
  assert.equal(ovJson.config.r2Storage.deliveryMode, 'presigned')

  // Login as Relight user and process a photo -> must upload directly to R2 without creating VPS files
  const loginRes = await fetch(`${origin}/api/relight/auth/login`, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'r2_client', password: 'secret123' }),
  })
  assert.equal(loginRes.status, 200)
  const relightToken = extractCookieValue(loginRes, 'relight_session')

  const filesBeforeProc = readdirSync(historyDir)
  const procRes = await fetch(`${origin}/api/relight/process`, {
    method: 'POST',
    headers: {
      Cookie: `relight_session=${relightToken}`,
      Origin: origin,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      sourceImage: cleanSourceUri,
      sourceName: 'sunset.png',
      settings: { preset: 'slow_shutter', intensity: 'strong' },
      resolution: '2K',
    }),
  })
  assert.equal(procRes.status, 200)
  const procJson = await procRes.json()
  const filesAfterProc = readdirSync(historyDir)
  assert.deepEqual(filesAfterProc, filesBeforeProc)
  assert.equal(procJson.historyItem.storageProvider, 'r2')
  assert.match(procJson.historyItem.afterUrl, new RegExp(`^${r2Endpoint}/${expectedBucket}/studio-archive/${relightUser.id}/`))
  assert.match(procJson.historyItem.afterUrl, /X-Amz-Algorithm=AWS4-HMAC-SHA256/)
  assert.match(procJson.historyItem.afterUrl, /X-Amz-Signature=[0-9a-f]{64}/)

  // Direct fetch of presigned R2 URL succeeds without hitting /api/relight/history/:id/image/after and contains zero AI metadata
  const directR2Res = await fetch(procJson.historyItem.afterUrl)
  assert.equal(directR2Res.status, 200)
  const directR2Buf = Buffer.from(await directR2Res.arrayBuffer())
  assert.equal(hasUnwantedImageMetadata(directR2Buf), false)

  // Backend fallback proxy still works cleanly
  const proxyRes = await fetch(`${origin}${procJson.historyItem.afterFallbackUrl}`, {
    headers: { Cookie: `relight_session=${relightToken}` },
  })
  assert.equal(proxyRes.status, 200)
  assert.deepEqual(Buffer.from(await proxyRes.arrayBuffer()), directR2Buf)

  // Migrate local history item -> uploads stripped copy to R2, updates DB, removes local files from disk
  const migrateRes = await fetch(`${origin}/api/admin/relight/r2/migrate`, {
    method: 'POST',
    headers: { Cookie: 'sibluudz_session=main-admin-tok', Origin: origin },
  })
  assert.equal(migrateRes.status, 200)
  const migrateJson = await migrateRes.json()
  assert.equal(migrateJson.total, 1)
  assert.equal(migrateJson.migrated, 1)
  assert.equal(migrateJson.failed, 0)
  assert.equal(migrateJson.remainingLocal, 0)
  assert.equal(existsSync(join(historyDir, 'local-item-before.png')), false)
  assert.equal(existsSync(join(historyDir, 'local-item-after.png')), false)

  const migratedKey = `studio-archive/${relightUser.id}/local-item-1-after.png`
  const migratedObj = objects.get(migratedKey)
  assert.ok(migratedObj)
  assert.equal(hasUnwantedImageMetadata(migratedObj.body), false)

  // Switch to Public CDN URL mode without re-sending secret -> preserves stored secret and serves /cdn URLs
  const cdnSaveRes = await fetch(`${origin}/api/admin/relight/r2/config`, {
    method: 'POST',
    headers: {
      Cookie: 'sibluudz_session=main-admin-tok',
      Origin: origin,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      enabled: true,
      publicBaseUrl: r2PublicCdn,
    }),
  })
  assert.equal(cdnSaveRes.status, 200)
  assert.equal((await cdnSaveRes.json()).r2Storage.deliveryMode, 'public')

  const cdnHistRes = await fetch(`${origin}/api/relight/history`, {
    headers: { Cookie: `relight_session=${relightToken}` },
  })
  const cdnHistJson = await cdnHistRes.json()
  assert.equal(cdnHistJson.items.length, 2)
  assert.equal(
    cdnHistJson.items[0].afterUrl.startsWith(`${r2PublicCdn}/studio-archive/${relightUser.id}/`),
    true
  )
  const cdnDirectRes = await fetch(cdnHistJson.items[0].afterUrl)
  assert.equal(cdnDirectRes.status, 200)

  // Backblaze B2 region inference + 15-minute presigned URL stability + custom region signing
  const { buildR2ReadUrl, getRelightR2Config, inferRegionFromEndpoint } = await import('../server/relight-r2.js')
  assert.equal(inferRegionFromEndpoint('https://s3.us-west-004.backblazeb2.com'), 'us-west-004')

  expectedRegion = 'us-west-004'
  const b2TestRes = await fetch(`${origin}/api/admin/relight/r2/test`, {
    method: 'POST',
    headers: {
      Cookie: 'sibluudz_session=main-admin-tok',
      Origin: origin,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      provider: 'b2',
      enabled: true,
      endpoint: r2Endpoint,
      region: 'us-west-004',
      bucketName: expectedBucket,
      accessKeyId: expectedAccessKey,
      secretAccessKey: expectedSecretKey,
      publicBaseUrl: '',
      prefix: 'studio-archive',
    }),
  })
  assert.equal(b2TestRes.status, 200)
  assert.equal((await b2TestRes.json()).provider, 'b2')

  const b2SaveRes = await fetch(`${origin}/api/admin/relight/r2/config`, {
    method: 'POST',
    headers: {
      Cookie: 'sibluudz_session=main-admin-tok',
      Origin: origin,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      provider: 'b2',
      enabled: true,
      accountId: '',
      endpoint: r2Endpoint,
      region: 'us-west-004',
      bucketName: expectedBucket,
      publicBaseUrl: '',
    }),
  })
  assert.equal(b2SaveRes.status, 200)
  const b2SaveJson = await b2SaveRes.json()
  assert.equal(b2SaveJson.r2Storage.provider, 'b2')
  assert.equal(b2SaveJson.r2Storage.region, 'us-west-004')
  assert.equal(b2SaveJson.r2Storage.deliveryMode, 'presigned')

  const b2HistRes = await fetch(`${origin}/api/relight/history`, {
    headers: { Cookie: `relight_session=${relightToken}` },
  })
  const b2HistJson = await b2HistRes.json()
  assert.match(b2HistJson.items[0].afterUrl, /us-west-004%2Fs3%2Faws4_request/)
  const b2FetchRes = await fetch(b2HistJson.items[0].afterUrl)
  assert.equal(b2FetchRes.status, 200)

  const liveCfg = getRelightR2Config()
  const t1 = new Date('2026-12-05T10:02:00.000Z')
  const t2 = new Date('2026-12-05T10:11:30.000Z')
  assert.equal(
    buildR2ReadUrl(liveCfg, migratedKey, { now: t1 }),
    buildR2ReadUrl(liveCfg, migratedKey, { now: t2 })
  )

  // Manual delete removes R2/B2 objects from mock bucket
  const createdId = procJson.historyItem.id as string
  const objCountBeforeDel = objects.size
  const delRes = await fetch(`${origin}/api/relight/history/${createdId}`, {
    method: 'DELETE',
    headers: { Cookie: `relight_session=${relightToken}`, Origin: origin },
  })
  assert.equal(delRes.status, 204)
  assert.equal(objects.size, objCountBeforeDel - 2)

  // Cleanup removes expired (>14 days) R2/B2 objects cleanly
  db.prepare(`update relight_history set created_at = datetime('now', '-15 days') where id = ?`).run(
    'local-item-1'
  )
  const cleanupResult = await cleanupExpiredGeneratedFiles({
    dbInstance: db,
    relightHistoryDir: historyDir,
  })
  assert.equal(cleanupResult.deletedRelightHistoryRows, 1)
  assert.equal(cleanupResult.deletedRelightHistoryFiles, 2)
  assert.equal(objects.has(migratedKey), false)
})
