export interface HubStats {
  totalKeys: number
  activeKeys: number
  expiredKeys: number
  bannedKeys: number
  freeKeys: number
  vipKeys: number
  lifetimeKeys?: number
  timedKeys?: number
  hwidBoundKeys?: number
  hwidUnlockedKeys?: number
  totalHwidResets?: number
  everUsedKeys?: number
  freeClaimedCount: number
  onlineAccounts: number
  onlineUniqueKeys?: number
}

export interface HubActivePlayer {
  key: string
  userId: string
  username: string
  avatarUrl?: string | null
  shekels: number
  harvestCount: number
  lastPing?: string | null
  tier: string
  discordId?: string | null
  discordDisplayName?: string | null
  discordUsername?: string | null
  discordAvatarUrl?: string | null
}

export interface HubFileMeta {
  size: number
  updatedAt: string
}

export interface HubGameStatus {
  id: string
  name: string
  status: 'online' | 'offline' | 'updating' | 'auto'
  version?: string
  note?: string
  autoHealth?: boolean
}

export interface HubSettings {
  freeKeyDurationHours: number
  freeKeyTier: string
  webSessionHours: number
  freeKeySingleClaim: boolean
  maintenanceMode: boolean
  maintenanceMessage: string
}

export interface HubGuildConfig {
  channels?: Record<string, string>
  roles?: Record<string, string>
  automod?: {
    antiInvite?: boolean
    antiSpam?: boolean
  }
  statusMessageId?: string
  updatedAt?: string
}

export interface HubInstance {
  instanceId?: string
  key: string
  userId: string
  username: string
  avatarUrl?: string | null
  shekels?: number
  harvestCount?: number
  lastPing?: string
  isOnline: boolean
  licenseTier?: string | null
  licenseDiscordId?: string | null
  licenseStatus?: string
  config?: Record<string, unknown>
}

export interface HubHwidResetEntry {
  previousHwid?: string | null
  hadHwid?: boolean
  resetAt: string
  resetBy: string
  actorId?: string | null
  actorName?: string | null
  robloxUsername?: string | null
  robloxUserId?: string | number | null
  note?: string
}

export interface HubKnownHwid {
  hwid: string
  firstSeenAt?: string | null
  lastSeenAt?: string | null
  robloxUsername?: string | null
  robloxUserId?: string | number | null
}

export interface HubLicense {
  key: string
  discordId: string
  discordDisplayName?: string | null
  discordUsername?: string | null
  discordAvatarUrl?: string | null
  tier: string
  status: 'active' | 'expired' | 'banned'
  effectiveStatus: 'active' | 'expired' | 'banned'
  isFree?: boolean
  isExpired?: boolean
  freeQuotaReset?: boolean
  hwid?: string | null
  lastHwid?: string | null
  hwidResetCount?: number
  hwidResetHistory?: HubHwidResetEntry[]
  knownHwids?: HubKnownHwid[]
  robloxUserId?: string | number | null
  robloxUsername?: string | null
  robloxDisplayName?: string | null
  robloxAvatarUrl?: string | null
  note?: string
  expiresAt?: string | null
  createdAt?: string
  onlineCount?: number
  isOnline?: boolean
  telemetry?: {
    isOnline: boolean
    shekels?: number
    harvestCount?: number
    lastPing?: string | null
  }
  instances?: HubInstance[]
}

export interface HubOverview {
  ok: boolean
  serverUrl: string
  scriptReady: boolean
  loaderReady: boolean
  scriptMeta: HubFileMeta | null
  loaderMeta: HubFileMeta | null
  stats: HubStats
  games: HubGameStatus[]
  hubSettings: HubSettings
  guilds: Record<string, HubGuildConfig>
  activePlayers?: HubActivePlayer[]
  recentLicenses?: HubLicense[]
  discordTokenConfigured: boolean
}

export interface HubLicensesResponse {
  licenses: HubLicense[]
  freeClaimedUsers: Record<
    string,
    {
      key: string
      claimedAt: string
      expiresAt: string | null
      discordDisplayName?: string | null
      discordUsername?: string | null
      discordAvatarUrl?: string | null
    }
  >
  stats: HubStats
  serverUrl: string
}

export interface HubFleetResponse {
  instances: HubInstance[]
  licenses: Array<{
    key: string
    tier: string
    effectiveStatus: string
    robloxUsername?: string | null
    robloxUserId?: string | number | null
    discordId: string
    discordDisplayName?: string | null
    discordUsername?: string | null
    discordAvatarUrl?: string | null
    isOnline?: boolean
  }>
  stats: HubStats
}

export interface HubDiscordResponse {
  guilds: Record<string, HubGuildConfig>
  discordTokenConfigured: boolean
}

const API_BASE = '/api/admin/sibluudz-hub'

async function hubFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers || {}),
    },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data?.error || data?.message || `Permintaan gagal (${res.status})`)
  }
  return data as T
}

export const hubApi = {
  getOverview: () => hubFetch<HubOverview>('/overview'),
  getLicenses: () => hubFetch<HubLicensesResponse>('/licenses'),
  createLicenses: (payload: {
    tier: string
    durationHours: number | null
    count: number
    discordId?: string
    isFree?: boolean
    note?: string
  }) =>
    hubFetch<{ success: boolean; keys: HubLicense[]; loaderSnippets: string[] }>('/licenses', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  resetHwid: (key: string) =>
    hubFetch<{ success: boolean; license: HubLicense }>(`/licenses/${encodeURIComponent(key)}/reset-hwid`, {
      method: 'POST',
      body: JSON.stringify({}),
    }),
  banLicense: (key: string) =>
    hubFetch<{ success: boolean; license: HubLicense }>(`/licenses/${encodeURIComponent(key)}/ban`, {
      method: 'POST',
      body: JSON.stringify({}),
    }),
  unbanLicense: (key: string) =>
    hubFetch<{ success: boolean; license: HubLicense }>(`/licenses/${encodeURIComponent(key)}/unban`, {
      method: 'POST',
      body: JSON.stringify({}),
    }),
  extendLicense: (key: string, payload: { addHours?: number | null; setLifetime?: boolean; tier?: string; note?: string }) =>
    hubFetch<{ success: boolean; license: HubLicense }>(`/licenses/${encodeURIComponent(key)}/extend`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteLicense: (key: string) =>
    hubFetch<{ success: boolean }>(`/licenses/${encodeURIComponent(key)}`, {
      method: 'DELETE',
    }),
  resetFreeClaim: (discordId: string) =>
    hubFetch<{ success: boolean; reset: boolean }>(`/free-claims/${encodeURIComponent(discordId)}`, {
      method: 'DELETE',
    }),
  getGames: () => hubFetch<{ games: HubGameStatus[] }>('/games'),
  saveGame: (payload: { name: string; status: HubGameStatus['status']; version?: string; note?: string }) =>
    hubFetch<{ success: boolean; games: HubGameStatus[]; discordSync?: { syncedGuilds: number; skipped?: boolean; errors?: string[] } }>('/games', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteGame: (id: string) =>
    hubFetch<{ success: boolean; games: HubGameStatus[]; discordSync?: { syncedGuilds: number; skipped?: boolean } }>(`/games/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  syncDiscordStatus: () =>
    hubFetch<{ success: boolean; discordSync: { syncedGuilds: number; skipped?: boolean; errors?: string[] } }>('/games/sync-discord', {
      method: 'POST',
      body: JSON.stringify({}),
    }),
  getFleet: () => hubFetch<HubFleetResponse>('/fleet'),
  globalFleetAction: (action: 'emergency_stop' | 'all_harvest' | 'all_sell' | 'all_eclipse' | 'all_mail', value?: boolean) =>
    hubFetch<{ success: boolean; updatedCount: number; message: string }>('/fleet/global', {
      method: 'POST',
      body: JSON.stringify({ action, value }),
    }),
  getKeyConfig: (key: string, userId?: string) =>
    hubFetch<{ key: string; license: HubLicense; config: Record<string, unknown>; instances: HubInstance[] }>(
      `/configs/${encodeURIComponent(key)}${userId ? `?userId=${encodeURIComponent(userId)}` : ''}`
    ),
  saveKeyConfig: (key: string, payload: { userId?: string; applyToAll?: boolean; config: Record<string, unknown> }) =>
    hubFetch<{ success: boolean; config: Record<string, unknown> }>(`/configs/${encodeURIComponent(key)}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getDiscord: () => hubFetch<HubDiscordResponse>('/discord'),
  saveAutomod: (payload: { guildId?: string; antiInvite: boolean; antiSpam: boolean }) =>
    hubFetch<{ success: boolean; guildId: string; guild: HubGuildConfig }>('/discord/automod', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  sendAnnouncement: (payload: {
    guildId?: string
    channelId?: string
    title: string
    message: string
    color?: string
    pingEveryone?: boolean
  }) =>
    hubFetch<{ success: boolean; channelId: string; messageId: string | null; skipped?: boolean; note?: string }>('/discord/announce', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getSettings: () => hubFetch<{ settings: HubSettings }>('/settings'),
  saveSettings: (payload: Partial<HubSettings>) =>
    hubFetch<{ success: boolean; settings: HubSettings }>('/settings', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
}

export function formatBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function formatWibDate(iso?: string | null): string {
  if (!iso) return 'Lifetime'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '-'
  return (
    date.toLocaleString('id-ID', {
      timeZone: 'Asia/Jakarta',
      dateStyle: 'medium',
      timeStyle: 'short',
    }) + ' WIB'
  )
}
