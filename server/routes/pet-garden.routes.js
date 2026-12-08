import { Router } from 'express'
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { db, getSetting, setSetting } from '../db.js'
import { requireAdmin, requireSameOrigin } from '../middleware/auth.js'
import {
  cloneDefaultPetGardenConfig,
  DEFAULT_PET_GARDEN_CONFIG,
  deepMergeConfig,
} from '../pet-garden-defaults.js'

const CONFIG_SETTING_KEY = 'pet_garden_live_config'
const META_SETTING_KEY = 'pet_garden_config_meta'
const API_KEY_SETTING_KEY = 'pet_garden_api_key'

const SERVER_TTL_MS = 45_000
const COMMAND_EXPIRY_MS = 15 * 60 * 1000
const DISPATCH_RETRY_MS = 35_000

db.exec(`
  create table if not exists pet_garden_commands (
    id text primary key,
    target_type text not null default 'global',
    target_player text not null default '',
    command text not null,
    payload text not null default '{}',
    status text not null default 'pending',
    dispatched_at integer,
    executed_servers text not null default '[]',
    executed_by_server text not null default '',
    result_message text not null default '',
    created_by text not null default '',
    created_at integer not null,
    executed_at integer
  );
  create index if not exists pet_garden_commands_status_idx on pet_garden_commands(status, created_at desc);
`)

// In-memory live server & online player telemetry (refreshed every ~10s by active Roblox servers)
const activeServers = new Map()

function pruneStaleServers(now = Date.now()) {
  for (const [serverId, info] of activeServers.entries()) {
    if (now - info.lastSeenAt > SERVER_TTL_MS) {
      activeServers.delete(serverId)
    }
  }
}

function getOrCreateApiKey() {
  let key = String(getSetting(API_KEY_SETTING_KEY, '') || '').trim()
  if (!key || key.length < 24) {
    key = `pgr_live_${randomBytes(24).toString('base64url')}`
    setSetting(API_KEY_SETTING_KEY, key)
  }
  return key
}

function maskApiKey(key) {
  if (!key || key.length < 14) return '••••••••'
  return `${key.slice(0, 12)}••••••••••••${key.slice(-4)}`
}

function verifyGameApiKey(req, res, next) {
  const provided = String(req.get('x-pet-garden-key') || '').trim()
  if (!provided) {
    return res.status(401).json({ error: 'Missing x-pet-garden-key header.' })
  }
  const expected = getOrCreateApiKey()
  const h1 = createHash('sha256').update(provided).digest()
  const h2 = createHash('sha256').update(expected).digest()
  if (!timingSafeEqual(h1, h2)) {
    return res.status(403).json({ error: 'Invalid x-pet-garden-key.' })
  }
  next()
}

function loadLiveConfigState() {
  let meta = { version: 1, updatedAt: new Date().toISOString(), updatedBy: 'system' }
  try {
    const rawMeta = getSetting(META_SETTING_KEY, '')
    if (rawMeta) {
      const parsedMeta = JSON.parse(rawMeta)
      if (parsedMeta && typeof parsedMeta.version === 'number') {
        meta = parsedMeta
      }
    }
  } catch {
    // fallback default meta
  }

  let merged = cloneDefaultPetGardenConfig()
  try {
    const rawCfg = getSetting(CONFIG_SETTING_KEY, '')
    if (rawCfg) {
      const saved = JSON.parse(rawCfg)
      if (saved && typeof saved === 'object') {
        merged = deepMergeConfig(merged, saved)
      }
    }
  } catch {
    // fallback default config
  }

  return { config: merged, meta }
}

function saveLiveConfigState(nextConfig, actorName = 'Admin') {
  const { meta: prevMeta } = loadLiveConfigState()
  const merged = deepMergeConfig(cloneDefaultPetGardenConfig(), nextConfig)
  const nextMeta = {
    version: (Number(prevMeta.version) || 1) + 1,
    updatedAt: new Date().toISOString(),
    updatedBy: actorName,
  }
  setSetting(CONFIG_SETTING_KEY, JSON.stringify(merged))
  setSetting(META_SETTING_KEY, JSON.stringify(nextMeta))
  return { config: merged, meta: nextMeta }
}

function pruneOldCommands(now = Date.now()) {
  db.prepare(`
    update pet_garden_commands
    set status = 'expired', result_message = 'Expired (tidak ada server/player target aktif dalam 15 menit)'
    where status in ('pending', 'dispatched') and created_at < ?
  `).run(now - COMMAND_EXPIRY_MS)

  db.prepare(`
    delete from pet_garden_commands
    where id not in (
      select id from pet_garden_commands order by created_at desc limit 150
    )
  `).run()
}

function serializeCommandRow(row) {
  let payload = {}
  let executedServers = []
  try {
    payload = JSON.parse(row.payload || '{}')
  } catch {}
  try {
    executedServers = JSON.parse(row.executed_servers || '[]')
  } catch {}
  return {
    id: row.id,
    targetType: row.target_type,
    targetPlayer: row.target_player,
    command: row.command,
    payload,
    status: row.status,
    executedServers,
    executedByServer: row.executed_by_server,
    resultMessage: row.result_message,
    createdBy: row.created_by,
    createdAt: row.created_at,
    executedAt: row.executed_at,
  }
}

function getAggregatedServersAndPlayers() {
  pruneStaleServers()
  const servers = Array.from(activeServers.values()).sort((a, b) => b.lastSeenAt - a.lastSeenAt)
  const onlinePlayers = []
  for (const srv of servers) {
    for (const p of srv.players || []) {
      onlinePlayers.push({
        ...p,
        serverId: srv.serverId,
        isStudio: srv.isStudio,
      })
    }
  }
  return { servers, onlinePlayers }
}

function getPublicEndpointBase(req) {
  if (process.env.APP_ORIGIN && process.env.NODE_ENV === 'production') {
    return String(process.env.APP_ORIGIN).replace(/\/+$/, '')
  }
  const proto = req.get('x-forwarded-proto') || req.protocol || 'https'
  const host = req.get('host') || 'sibluudz.my.id'
  return `${proto}://${host}`
}

// ============================================================================
// 1. ADMIN WEB ROUTER (/api/admin/pet-garden/*)
// ============================================================================
export const petGardenAdminRouter = Router()
petGardenAdminRouter.use(requireAdmin)

petGardenAdminRouter.get('/overview', (req, res) => {
  pruneOldCommands()
  const { config, meta } = loadLiveConfigState()
  const apiKey = getOrCreateApiKey()
  const { servers, onlinePlayers } = getAggregatedServersAndPlayers()
  const rows = db.prepare('select * from pet_garden_commands order by created_at desc limit 60').all()

  res.json({
    ok: true,
    configVersion: meta.version,
    updatedAt: meta.updatedAt,
    updatedBy: meta.updatedBy,
    apiKeyMasked: maskApiKey(apiKey),
    apiKeyFull: apiKey,
    endpointUrl: `${getPublicEndpointBase(req)}/api/pet-garden/game`,
    config,
    defaults: DEFAULT_PET_GARDEN_CONFIG,
    servers,
    onlinePlayers,
    commands: rows.map(serializeCommandRow),
  })
})

petGardenAdminRouter.put('/config', requireSameOrigin, (req, res) => {
  const body = req.body || {}
  const actor = req.user?.username || req.user?.name || req.user?.email || 'Admin'
  const { config: current } = loadLiveConfigState()

  let nextDraft = current
  if (typeof body.section === 'string' && body.section in DEFAULT_PET_GARDEN_CONFIG && body.data !== undefined) {
    nextDraft = {
      ...current,
      [body.section]: deepMergeConfig(cloneDefaultPetGardenConfig()[body.section], body.data),
    }
  } else if (body.config && typeof body.config === 'object') {
    nextDraft = deepMergeConfig(cloneDefaultPetGardenConfig(), body.config)
  } else {
    return res.status(400).json({ error: 'Format payload konfigurasi tidak valid.' })
  }

  const saved = saveLiveConfigState(nextDraft, actor)
  res.json({
    ok: true,
    configVersion: saved.meta.version,
    updatedAt: saved.meta.updatedAt,
    updatedBy: saved.meta.updatedBy,
    config: saved.config,
  })
})

petGardenAdminRouter.post('/config/reset', requireSameOrigin, (req, res) => {
  const section = String(req.body?.section || 'ALL').trim()
  const actor = req.user?.username || req.user?.name || req.user?.email || 'Admin'
  const defaults = cloneDefaultPetGardenConfig()

  let nextConfig = defaults
  if (section !== 'ALL') {
    if (!(section in defaults)) {
      return res.status(400).json({ error: `Section "${section}" tidak dikenal.` })
    }
    const { config: current } = loadLiveConfigState()
    nextConfig = {
      ...current,
      [section]: defaults[section],
    }
  }

  const saved = saveLiveConfigState(nextConfig, actor)
  res.json({
    ok: true,
    configVersion: saved.meta.version,
    updatedAt: saved.meta.updatedAt,
    updatedBy: saved.meta.updatedBy,
    config: saved.config,
  })
})

petGardenAdminRouter.post('/commands', requireSameOrigin, (req, res) => {
  const body = req.body || {}
  const command = String(body.command || '').trim()
  if (!command || command.length > 64) {
    return res.status(400).json({ error: 'Nama command wajib diisi.' })
  }
  const targetType = body.targetType === 'player' ? 'player' : 'global'
  const targetPlayer = String(body.targetPlayer || '').trim().slice(0, 64)
  if (targetType === 'player' && !targetPlayer) {
    return res.status(400).json({ error: 'Pilih atau ketik Username / UserId player tujuan.' })
  }

  const payload = body.payload && typeof body.payload === 'object' ? body.payload : {}
  const id = randomUUID()
  const now = Date.now()
  const actor = req.user?.username || req.user?.name || req.user?.email || 'Admin'

  db.prepare(`
    insert into pet_garden_commands (id, target_type, target_player, command, payload, status, created_by, created_at)
    values (?, ?, ?, ?, ?, 'pending', ?, ?)
  `).run(id, targetType, targetPlayer, command, JSON.stringify(payload), actor, now)

  pruneOldCommands(now)
  const row = db.prepare('select * from pet_garden_commands where id = ?').get(id)
  res.json({ ok: true, command: serializeCommandRow(row) })
})

petGardenAdminRouter.delete('/commands', requireSameOrigin, (_req, res) => {
  db.prepare('delete from pet_garden_commands').run()
  res.json({ ok: true })
})

petGardenAdminRouter.post('/rotate-key', requireSameOrigin, (_req, res) => {
  const nextKey = `pgr_live_${randomBytes(24).toString('base64url')}`
  setSetting(API_KEY_SETTING_KEY, nextKey)
  res.json({
    ok: true,
    apiKeyMasked: maskApiKey(nextKey),
    apiKeyFull: nextKey,
  })
})

// ============================================================================
// 2. ROBLOX GAME SERVER ROUTER (/api/pet-garden/game/*)
// ============================================================================
export const petGardenGameRouter = Router()

petGardenGameRouter.get('/ping', (_req, res) => {
  const { meta } = loadLiveConfigState()
  res.json({ ok: true, service: 'pet-garden-realms', configVersion: meta.version })
})

petGardenGameRouter.use(verifyGameApiKey)

petGardenGameRouter.get('/config', (req, res) => {
  const { config, meta } = loadLiveConfigState()
  const sinceVersion = Number(req.query.sinceVersion || 0)
  if (sinceVersion > 0 && sinceVersion === meta.version) {
    return res.json({ ok: true, unchanged: true, configVersion: meta.version })
  }
  return res.json({
    ok: true,
    unchanged: false,
    configVersion: meta.version,
    updatedAt: meta.updatedAt,
    config,
  })
})

petGardenGameRouter.post('/sync', (req, res) => {
  const now = Date.now()
  const body = req.body || {}
  const serverId = String(body.serverId || 'studio-server').trim().slice(0, 80)
  const placeId = Number(body.placeId || 0)
  const isStudio = Boolean(body.isStudio)
  const uptimeSec = Math.max(0, Math.floor(Number(body.uptimeSec) || 0))
  const currentWeather = String(body.currentWeather || 'Clear').slice(0, 40)
  const bossHp = Math.max(0, Math.floor(Number(body.bossHp) || 0))
  const bossMaxHp = Math.max(0, Math.floor(Number(body.bossMaxHp) || 0))
  const clientConfigVersion = Number(body.configVersion || 0)

  const rawPlayers = Array.isArray(body.players) ? body.players.slice(0, 60) : []
  const players = rawPlayers
    .filter((p) => p && (p.userId || p.name))
    .map((p) => ({
      userId: Number(p.userId) || 0,
      name: String(p.name || '').slice(0, 40),
      displayName: String(p.displayName || p.name || '').slice(0, 40),
      coins: Math.floor(Number(p.coins) || 0),
      fertilizer: Math.floor(Number(p.fertilizer) || 0),
      bossKills: Math.floor(Number(p.bossKills) || 0),
      petCount: Math.floor(Number(p.petCount) || 0),
      maxEquipSlots: Math.floor(Number(p.maxEquipSlots) || 1),
      maxGardenSlots: Math.floor(Number(p.maxGardenSlots) || 2),
      equippedMelee: String(p.equippedMelee || ''),
      equippedRanged: String(p.equippedRanged || ''),
    }))

  activeServers.set(serverId, {
    serverId,
    placeId,
    isStudio,
    uptimeSec,
    currentWeather,
    bossHp,
    bossMaxHp,
    configVersion: clientConfigVersion,
    playerCount: players.length,
    players,
    lastSeenAt: now,
  })
  pruneStaleServers(now)

  // 1. Process command acknowledgments from this Roblox server
  const acks = Array.isArray(body.acks) ? body.acks.slice(0, 40) : []
  for (const ack of acks) {
    if (!ack || typeof ack.id !== 'string') continue
    const row = db.prepare('select * from pet_garden_commands where id = ?').get(ack.id)
    if (!row) continue
    const ok = ack.ok !== false
    const msg = String(ack.message || (ok ? 'Sukses dijalankan' : 'Gagal dijalankan')).slice(0, 240)

    if (row.target_type === 'global') {
      let execList = []
      try {
        execList = JSON.parse(row.executed_servers || '[]')
      } catch {}
      if (!execList.includes(serverId)) execList.push(serverId)
      db.prepare(`
        update pet_garden_commands
        set status = ?, executed_servers = ?, executed_by_server = ?, result_message = ?, executed_at = ?
        where id = ?
      `).run(ok ? 'executed' : 'failed', JSON.stringify(execList), serverId, msg, now, row.id)
    } else {
      db.prepare(`
        update pet_garden_commands
        set status = ?, executed_by_server = ?, result_message = ?, executed_at = ?
        where id = ?
      `).run(ok ? 'executed' : 'failed', serverId, msg, now, row.id)
    }
  }

  pruneOldCommands(now)

  // 2. Collect commands to dispatch to this server
  const dispatchCommands = []
  const candidateRows = db.prepare(`
    select * from pet_garden_commands
    where (
      (target_type = 'player' and (status = 'pending' or (status = 'dispatched' and dispatched_at < ?)))
      or
      (target_type = 'global' and created_at > ?)
    )
    order by created_at asc
    limit 30
  `).all(now - DISPATCH_RETRY_MS, now - 90_000)

  for (const row of candidateRows) {
    let payload = {}
    try {
      payload = JSON.parse(row.payload || '{}')
    } catch {}

    if (row.target_type === 'global') {
      let execList = []
      try {
        execList = JSON.parse(row.executed_servers || '[]')
      } catch {}
      if (execList.includes(serverId)) continue
      execList.push(serverId)
      db.prepare(`
        update pet_garden_commands
        set executed_servers = ?, dispatched_at = coalesce(dispatched_at, ?)
        where id = ?
      `).run(JSON.stringify(execList), now, row.id)

      dispatchCommands.push({
        id: row.id,
        targetType: 'global',
        targetPlayer: '',
        command: row.command,
        payload,
      })
    } else {
      const needle = String(row.target_player || '').trim().toLowerCase()
      const matchedPlayer = players.find(
        (p) =>
          String(p.userId) === needle ||
          p.name.toLowerCase() === needle ||
          p.displayName.toLowerCase() === needle
      )
      if (!matchedPlayer) continue

      db.prepare(`
        update pet_garden_commands
        set status = 'dispatched', dispatched_at = ?
        where id = ?
      `).run(now, row.id)

      dispatchCommands.push({
        id: row.id,
        targetType: 'player',
        targetPlayer: String(matchedPlayer.userId),
        command: row.command,
        payload,
      })
    }
  }

  // 3. Check if server needs updated live config
  const { config, meta } = loadLiveConfigState()
  const configUpdated = clientConfigVersion !== meta.version

  res.json({
    ok: true,
    configVersion: meta.version,
    configUpdated,
    ...(configUpdated ? { config } : {}),
    commands: dispatchCommands,
  })
})
