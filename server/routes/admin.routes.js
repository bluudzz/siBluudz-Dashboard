import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { db, getSetting, setSetting, getNineRouterConfig } from '../db.js'
import { requireSameOrigin, requireAdmin, userResponse, hashPassword, normalizeEmail, isValidEmail } from '../middleware/auth.js'
import {
  fetchNineRouterModels,
  fetchNineRouterImageModels,
  syncNineRouterCatalogIfStale,
  getCachedImageModels,
  callNineRouterChat,
  getImageModelName,
} from './ai.routes.js'
import {
  maskNineRouterApiKey,
  resolveNineRouterRequestAuth,
  sanitizeNineRouterError,
  validateNineRouterBaseUrl,
} from '../ninerouter-security.js'

const router = Router()

router.get('/users', requireAdmin, (_req, res) => {
  const users = db.prepare(`
    select u.id, u.email, u.username, u.name, u.company, u.phone, u.role, u.tier, u.ai_daily_limit, u.created_at,
           (select count(*) from invoices i where i.user_id = u.id) as invoice_count,
           (select count(*) from ai_usage_logs a where a.user_id = u.id and date(a.created_at, 'localtime') = date('now', 'localtime')) as ai_usage_today
    from users u
    order by u.created_at desc
  `).all()

  const { freeDailyLimit, proDailyLimit } = getNineRouterConfig()
  const formatted = users.map((u) => {
    const defaultLimit = u.role === 'admin' ? 9999 : (u.tier === 'pro' ? proDailyLimit : freeDailyLimit)
    return {
      id: u.id,
      email: u.email,
      username: u.username || '',
      name: u.name,
      company: u.company,
      phone: u.phone,
      role: u.role,
      tier: u.tier || (u.role === 'admin' ? 'pro' : 'free'),
      aiDailyLimit: u.ai_daily_limit != null ? u.ai_daily_limit : defaultLimit,
      aiDailyLimitCustom: u.ai_daily_limit,
      aiUsageToday: u.ai_usage_today || 0,
      invoiceCount: u.invoice_count || 0,
      createdAt: u.created_at,
    }
  })
  res.json({ users: formatted })
})

router.post('/users', requireSameOrigin, requireAdmin, async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body?.email)
    const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : ''
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 120) : ''
    const password = typeof req.body?.password === 'string' ? req.body.password : ''

    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Masukkan alamat email yang valid.' })
    }
    if (rawUsername && !/^[a-zA-Z0-9_.-]{3,30}$/.test(rawUsername)) {
      return res.status(400).json({ error: 'Username harus 3-30 karakter (huruf, angka, titik, dash, underscore).' })
    }
    if (!name) {
      return res.status(400).json({ error: 'Nama tampilan wajib diisi.' })
    }
    if (password.length < 10 || password.length > 256) {
      return res.status(400).json({ error: 'Kata sandi minimal 10 karakter.' })
    }

    const dupEmail = db.prepare('select id from users where lower(email) = ?').get(email)
    if (dupEmail) {
      return res.status(409).json({ error: 'Email tersebut sudah terdaftar.' })
    }
    if (rawUsername) {
      const dupUsername = db.prepare('select id from users where lower(username) = ?').get(rawUsername.toLowerCase())
      if (dupUsername) {
        return res.status(409).json({ error: 'Username tersebut sudah digunakan.' })
      }
    }

    const userId = randomUUID()
    const passwordHash = await hashPassword(password)
    db.prepare(
      'insert into users (id, email, username, password_hash, name, role, tier) values (?, ?, ?, ?, ?, ?, ?)'
    ).run(userId, email, rawUsername || null, passwordHash, name, 'admin', 'pro')

    const created = db.prepare('select * from users where id = ?').get(userId)
    res.status(201).json({ user: userResponse(created) })
  } catch (error) {
    next(error)
  }
})

router.post('/users/purge-non-admin', requireSameOrigin, requireAdmin, (_req, res) => {
  const nonAdmins = db.prepare("select id from users where role != 'admin'").all()
  const ids = nonAdmins.map((u) => u.id)
  if (ids.length === 0) {
    return res.json({ deletedCount: 0 })
  }

  const purgeTx = db.transaction((targetIds) => {
    const delSessions = db.prepare('delete from sessions where user_id = ?')
    const delInvoices = db.prepare('delete from invoices where user_id = ?')
    const delAiLogs = db.prepare('delete from ai_usage_logs where user_id = ?')
    const delAiHist = db.prepare('delete from ai_history where user_id = ?')
    const delUser = db.prepare('delete from users where id = ?')
    for (const id of targetIds) {
      delSessions.run(id)
      delInvoices.run(id)
      delAiLogs.run(id)
      delAiHist.run(id)
      delUser.run(id)
    }
  })
  purgeTx(ids)

  res.json({ deletedCount: ids.length })
})

router.patch('/users/:id', requireSameOrigin, requireAdmin, (req, res) => {
  const targetId = req.params.id
  const targetUser = db.prepare('select * from users where id = ?').get(targetId)
  if (!targetUser) return res.status(404).json({ error: 'Pengguna tidak ditemukan.' })

  const { role, tier, aiDailyLimit, name, company, username } = req.body || {}
  const updates = {}

  if (typeof username === 'string') {
    const rawUsername = username.trim()
    if (rawUsername === '') {
      updates.username = null
    } else {
      if (!/^[a-zA-Z0-9_.-]{3,30}$/.test(rawUsername)) {
        return res.status(400).json({ error: 'Username harus 3-30 karakter (hanya huruf, angka, titik, dash, underscore).' })
      }
      const existing = db.prepare('select id from users where lower(username) = ? and id != ?').get(rawUsername.toLowerCase(), targetId)
      if (existing) {
        return res.status(409).json({ error: 'Username tersebut sudah digunakan oleh akun lain.' })
      }
      updates.username = rawUsername
    }
  }

  if (typeof role === 'string' && ['admin', 'user'].includes(role)) {
    if (targetUser.role === 'admin' && role !== 'admin') {
      const adminCount = db.prepare("select count(*) as count from users where role = 'admin'").get().count
      if (adminCount <= 1) {
        return res.status(400).json({ error: 'Tidak dapat mendowngrade: Minimal harus ada 1 administrator di sistem.' })
      }
    }
    updates.role = role
  }

  if (typeof tier === 'string' && ['free', 'pro'].includes(tier)) {
    updates.tier = tier
  }

  if (aiDailyLimit === null || aiDailyLimit === '') {
    updates.ai_daily_limit = null
  } else if (Number.isInteger(Number(aiDailyLimit)) && Number(aiDailyLimit) >= 0) {
    updates.ai_daily_limit = Number(aiDailyLimit)
  }

  if (typeof name === 'string') updates.name = name.trim().slice(0, 120)
  if (typeof company === 'string') updates.company = company.trim().slice(0, 120)

  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ error: 'Tidak ada data perubahan yang valid.' })
  }

  const assignments = Object.keys(updates).map((f) => `${f} = @${f}`).join(', ')
  db.prepare(`update users set ${assignments}, updated_at = datetime('now') where id = @id`)
    .run({ ...updates, id: targetId })

  if (updates.role && updates.role !== 'admin') {
    db.prepare('delete from sessions where user_id = ?').run(targetId)
  }

  const updatedUser = db.prepare('select * from users where id = ?').get(targetId)
  res.json({ user: userResponse(updatedUser) })
})

router.delete('/users/:id', requireSameOrigin, requireAdmin, (req, res) => {
  const targetId = req.params.id
  if (targetId === req.user.id) {
    return res.status(400).json({ error: 'Anda tidak dapat menghapus akun Anda sendiri.' })
  }
  const targetUser = db.prepare('select * from users where id = ?').get(targetId)
  if (!targetUser) return res.status(404).json({ error: 'Pengguna tidak ditemukan.' })

  const transaction = db.transaction(() => {
    db.prepare('delete from sessions where user_id = ?').run(targetId)
    db.prepare('delete from invoices where user_id = ?').run(targetId)
    db.prepare('delete from ai_usage_logs where user_id = ?').run(targetId)
    db.prepare('delete from ai_history where user_id = ?').run(targetId)
    db.prepare('delete from users where id = ?').run(targetId)
  })
  transaction()

  res.status(204).end()
})

router.post('/users/:id/reset-password', requireSameOrigin, requireAdmin, async (req, res, next) => {
  try {
    const targetId = req.params.id
    const newPassword = req.body?.password
    if (typeof newPassword !== 'string' || newPassword.length < 8) {
      return res.status(400).json({ error: 'Kata sandi baru minimal 8 karakter.' })
    }
    const targetUser = db.prepare('select * from users where id = ?').get(targetId)
    if (!targetUser) return res.status(404).json({ error: 'Pengguna tidak ditemukan.' })

    const passwordHash = await hashPassword(newPassword)
    db.prepare(`update users set password_hash = ?, updated_at = datetime('now') where id = ?`)
      .run(passwordHash, targetId)

    db.prepare('delete from sessions where user_id = ?').run(targetId)

    res.json({ success: true, message: `Kata sandi untuk ${targetUser.email} berhasil diperbarui.` })
  } catch (error) {
    next(error)
  }
})

router.get('/ai-settings', requireAdmin, async (req, res) => {
  await syncNineRouterCatalogIfStale({ force: req.query?.refresh === '1' || req.query?.refresh === 'true' })
  const { baseUrl, apiKey, model, freeDailyLimit, proDailyLimit } = getNineRouterConfig()
  let availableModels = []
  try {
    availableModels = JSON.parse(getSetting('ninerouter_available_models', '[]'))
  } catch {}

  res.json({
    baseUrl,
    model,
    imageModel: getImageModelName(),
    freeDailyLimit,
    proDailyLimit,
    hasApiKey: Boolean(apiKey),
    apiKeyMasked: maskNineRouterApiKey(apiKey),
    availableModels,
    availableImageModels: getCachedImageModels(),
    syncedAt: getSetting('ninerouter_models_synced_at', ''),
  })
})

router.post('/ai-settings', requireSameOrigin, requireAdmin, (req, res) => {
  try {
    const { baseUrl, apiKey, model, imageModel, freeDailyLimit, proDailyLimit, availableModels } = req.body || {}

    if (typeof baseUrl === 'string' && baseUrl.trim()) {
      const normalizedBaseUrl = validateNineRouterBaseUrl(baseUrl.trim())
      setSetting('ninerouter_base_url', normalizedBaseUrl)
    }
    if (typeof apiKey === 'string' && apiKey.trim()) {
      setSetting('ninerouter_api_key', apiKey.trim())
    }
    if (typeof model === 'string' && model.trim()) {
      setSetting('ninerouter_model', model.trim())
    }
    if (typeof imageModel === 'string') {
      setSetting('ninerouter_image_model', imageModel.trim())
    }
    if (Number.isInteger(Number(freeDailyLimit)) && Number(freeDailyLimit) >= 0) {
      setSetting('free_ai_daily_limit', String(freeDailyLimit))
    }
    if (Number.isInteger(Number(proDailyLimit)) && Number(proDailyLimit) >= 0) {
      setSetting('pro_ai_daily_limit', String(proDailyLimit))
    }
    if (Array.isArray(availableModels) && availableModels.length > 0) {
      setSetting('ninerouter_available_models', JSON.stringify(availableModels))
    }

    const updated = getNineRouterConfig()
    let savedModels = []
    try {
      savedModels = JSON.parse(getSetting('ninerouter_available_models', '[]'))
    } catch {}

    res.json({
      success: true,
      message: 'Pengaturan 9router berhasil disimpan.',
      config: {
        baseUrl: updated.baseUrl,
        model: updated.model,
        imageModel: getImageModelName(),
        freeDailyLimit: updated.freeDailyLimit,
        proDailyLimit: updated.proDailyLimit,
        hasApiKey: Boolean(updated.apiKey),
        apiKeyMasked: maskNineRouterApiKey(updated.apiKey),
        availableModels: savedModels,
      },
    })
  } catch (error) {
    const status = Number.isInteger(error?.status) && error.status >= 400 && error.status < 600 ? error.status : 500
    res.status(status).json({
      success: false,
      error: sanitizeNineRouterError(error?.message, 'Gagal menyimpan pengaturan 9router.'),
    })
  }
})

router.post('/fetch-models', requireSameOrigin, requireAdmin, async (req, res) => {
  try {
    const config = getNineRouterConfig()
    const { baseUrl, apiKey } = resolveNineRouterRequestAuth({
      customBaseUrl: req.body?.baseUrl,
      customApiKey: req.body?.apiKey,
      storedBaseUrl: config.baseUrl,
      storedApiKey: config.apiKey,
    })

    if (!apiKey) {
      return res.status(400).json({ success: false, error: 'API Key 9router belum disetel.' })
    }

    const models = await fetchNineRouterModels(baseUrl, apiKey)
    const imageModels = await fetchNineRouterImageModels(baseUrl, apiKey).catch(() => getCachedImageModels())
    const updated = getNineRouterConfig()
    res.json({
      success: true,
      message: `Berhasil mendeteksi ${models.length} model teks dan ${imageModels.length} model gambar.`,
      models,
      imageModels,
      count: models.length,
      imageCount: imageModels.length,
      defaultModel: updated.model,
      defaultImageModel: getImageModelName(),
      syncedAt: getSetting('ninerouter_models_synced_at', ''),
    })
  } catch (error) {
    const status = Number.isInteger(error?.status) && error.status >= 400 && error.status < 600 ? error.status : 500
    res.status(status).json({
      success: false,
      error: sanitizeNineRouterError(error?.message, 'Gagal mengambil daftar model dari 9router.'),
    })
  }
})

router.post('/test-9router', requireSameOrigin, requireAdmin, async (req, res) => {
  try {
    const config = getNineRouterConfig()
    const { baseUrl, apiKey } = resolveNineRouterRequestAuth({
      customBaseUrl: req.body?.baseUrl,
      customApiKey: req.body?.apiKey,
      storedBaseUrl: config.baseUrl,
      storedApiKey: config.apiKey,
    })
    let model = req.body?.model?.trim() || config.model

    if (!apiKey) {
      return res.status(400).json({ success: false, error: 'API Key 9router belum disetel.' })
    }

    const response = await callNineRouterChat({
      messages: [{ role: 'user', content: 'Katakan "OK" jika endpoint terhubung.' }],
      maxTokens: 10,
      baseUrl,
      apiKey,
      model,
    })
    const reply = response?.choices?.[0]?.message?.content || 'OK'

    let detectedModels = []
    let detectedImageModels = []
    try {
      detectedModels = await fetchNineRouterModels(baseUrl, apiKey)
      detectedImageModels = await fetchNineRouterImageModels(baseUrl, apiKey).catch(() => getCachedImageModels())
    } catch (modelErr) {
      console.warn('Auto-fetch models during test:', sanitizeNineRouterError(modelErr?.message))
    }

    res.json({
      success: true,
      message: 'Koneksi ke 9router berhasil!',
      reply,
      model: response?.model || model,
      availableModels: detectedModels,
      availableImageModels: detectedImageModels,
      syncedAt: getSetting('ninerouter_models_synced_at', ''),
    })
  } catch (error) {
    const status = Number.isInteger(error?.status) && error.status >= 400 && error.status < 600 ? error.status : 500
    res.status(status).json({
      success: false,
      error: sanitizeNineRouterError(error?.message, 'Gagal menghubungi 9router.'),
    })
  }
})

export default router
