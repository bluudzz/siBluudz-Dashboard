export type PetGardenTabId = 'live' | 'pets' | 'weights_eggs' | 'farming_shop' | 'combat_world'

export interface PetSpec {
  Id: string
  Name: string
  Rarity: string
  MoveStyle: string
  DefaultRole: string
  ReleaseCoins: number
  BaseStats: {
    ATK: number
    DEF: number
    STT: number
    INT: number
    AGT: number
  }
  Skill: {
    Name: string
    Type: string
    BaseCooldown: number
    ReduceSeconds?: number
    SpeedBoost?: number
    Duration?: number
    MutationChance?: number
    MutationTarget?: string
    DamageMultiplier?: number
    Description: string
  }
}

export interface CombatRoleSpec {
  Id: string
  Name: string
  ShortName: string
  AttackRange: number
  BaseInterval: number
  DamageMult: number
  OwnerDamageReduction?: number
  MaxOwnerReduction?: number
  TauntRadius?: number
  SplashRadius?: number
  HealInterval?: number
  BaseHeal?: number
  HealNatFactor?: number
  Description: string
}

export interface PetSkillSpec {
  Id: string
  PetId: string
  Name: string
  ShortTag: string
  Kind: string
  ManaCost: number
  Cooldown: number
  AtkMult?: number
  IntMult?: number
  IsAoE?: boolean
  HealOwnerBase?: number
  HealOwnerIntMult?: number
  RestoreOwnerMana?: number
  HealSelfPct?: number
  OwnerCritChanceAdd?: number
  OwnerCritDamageAdd?: number
  OwnerLifestealAdd?: number
  OwnerRegenAdd?: number
  BuffDuration?: number
  GardenReduceSec?: number
  GardenSpeedBoost?: number
  MutationChance?: number
  MutationTarget?: string
  Description: string
}

export interface HatchWeightRange {
  MinWeight: number
  MaxWeight: number
  Chance: number
}

export interface WeightBandSpec {
  MinWeight: number
  MaxWeight: number
  MinScale: number
  MaxScale: number
  MinStatMult: number
  MaxStatMult: number
}

export interface MutationSpec {
  Name: string
  CropValueMult: number
  CropExpMult: number
  PetStatMult: number
  TransferChance: number
  Announce: boolean
}

export interface EggDropEntry {
  PetId: string
  Weight: number
}

export interface EggSpec {
  Id: string
  Name: string
  Price: number
  HatchTime: number
  Drops: EggDropEntry[]
}

export interface CropSpec {
  Id: string
  CropName: string
  SeedName: string
  SeedPrice: number
  GrowTime: number
  BaseSellPrice: number
  FeedExp: number
}

export interface ShopPoolEntry {
  Id: string
  AppearChance: number
  MinStock: number
  MaxStock: number
}

export interface GearSpec {
  Id: string
  Name: string
  Type: string
  Price?: number
  GrantUses?: number
  Duration?: number
  SpeedBonus?: number
  LuckBonus?: number
  InstantReduceRatio?: number
  MinReduceSeconds?: number
  WateredSpeedBonus?: number
  Description: string
}

export interface PotionSpec {
  Id: string
  Name: string
  ShortName: string
  Price: number
  Duration: number
  GrowthSpeedBonus?: number
  MutationLuckBonus?: number
  BossDamageBonus?: number
  CritChanceBonus?: number
  CritDamageBonus?: number
  Description: string
}

export interface WeaponSpec {
  Id: string
  Name: string
  Category: 'Melee' | 'Ranged'
  Damage: number
  Cooldown: number
  Range: number
  LifestealPct: number
  ManaGainOnHit?: number
  ManaCost?: number
  ProjectileSpeed?: number
  HealOnHit?: number
  HPRegenAmount?: number
  Price: number
  RequiredBossKills: number
}

export interface WeatherTypeSpec {
  Id: string
  Name: string
  Weight: number
  GrowthBonus: number
  Brightness: number
  Announce: boolean
}

export interface PetGardenConfig {
  pets: Record<string, PetSpec>
  combatRoles: Record<string, CombatRoleSpec>
  petSkills: Record<string, PetSkillSpec>
  weightSystem: {
    hatchWeightRanges: HatchWeightRange[]
    weightBands: WeightBandSpec[]
    minModelScale: number
    maxScale: number
    maxWeightKg: number
  }
  mutations: Record<string, MutationSpec>
  eggs: Record<string, EggSpec>
  crops: {
    items: Record<string, CropSpec>
    baseMutationChances: Array<{ Mutation: string; Chance: number }>
    fertilizerSpeedBonus: number
  }
  shop: {
    rotationIntervalSeconds: number
    seedPool: ShopPoolEntry[]
    eggPool: ShopPoolEntry[]
  }
  gears: Record<string, GearSpec>
  potions: Record<string, PotionSpec>
  weapons: {
    meleeTriggerRadius: number
    rangedTriggerRadius: number
    items: Record<string, WeaponSpec>
  }
  boss: {
    Name: string
    ZoneDisplayName: string
    MaxHP: number
    RespawnTime: number
    MoveSpeed: number
    MeleeRange: number
    MeleeDamage: number
    MeleeCooldown: number
    SkillInterval: number
    AttackDamage: number
    AttackRadius: number
    TelegraphDuration: number
    PlayerMaxAttackRange: number
    PetEngageRadius: number
    VolcanicRealmRequiredKills: number
    Skills: {
      RootSlam: { Name: string; Damage: number; Radius: number; Telegraph: number }
      SummonMinions: { Name: string; Telegraph: number }
      ThornLine: { Name: string; Damage: number; Length: number; Width: number; Telegraph: number }
    }
    Minion: {
      Name: string
      MaxHP: number
      MoveSpeed: number
      MeleeRange: number
      MeleeDamage: number
      MeleeCooldown: number
      MaxActive: number
      SpawnPerCast: number
      CoinDrop: number
      PetExpDrop: number
    }
    Rewards: {
      MinDamageShare: number
      MinCoins: number
      MaxCoins: number
      MinPetExp: number
      MaxPetExp: number
      BonusSeedId: string
      BonusSeedCount: number
      BossEggId: string
      BaseEggDropChance: number
      MaxEggDropChance: number
    }
  }
  upgrades: {
    hotbarMaxSlots: number
    petEquipSlots: {
      BaseSlots: number
      MaxSlots: number
      Tier2: { TargetSlots: number; RequiredBossKills: number; CostCoins: number }
      Tier3: { TargetSlots: number; RequiredBossKills: number; CostCoins: number }
    }
    gardenPetSlots: {
      BaseSlots: number
      MaxSlots: number
      Tier3CostCoins: number
      Tier4CostCoins: number
      Tier5CostCoins: number
      Tier6CostCoins: number
    }
  }
  weather: {
    durationSeconds: number
    types: WeatherTypeSpec[]
  }
}

export interface PetGardenOnlinePlayer {
  userId: number
  name: string
  displayName: string
  coins: number
  fertilizer: number
  bossKills: number
  petCount: number
  maxEquipSlots: number
  maxGardenSlots: number
  equippedMelee: string
  equippedRanged: string
  serverId?: string
  isStudio?: boolean
}

export interface PetGardenServerInfo {
  serverId: string
  placeId: number
  isStudio: boolean
  uptimeSec: number
  currentWeather: string
  bossHp: number
  bossMaxHp: number
  configVersion: number
  playerCount: number
  players: PetGardenOnlinePlayer[]
  lastSeenAt: number
}

export interface PetGardenCommandRecord {
  id: string
  targetType: 'global' | 'player'
  targetPlayer: string
  command: string
  payload: Record<string, unknown>
  status: string
  executedServers: string[]
  executedByServer: string
  resultMessage: string
  createdBy: string
  createdAt: number
  executedAt: number | null
}

export interface PetGardenOverviewResponse {
  ok: boolean
  configVersion: number
  updatedAt: string
  updatedBy: string
  apiKeyMasked: string
  apiKeyFull: string
  endpointUrl: string
  config: PetGardenConfig
  defaults: PetGardenConfig
  servers: PetGardenServerInfo[]
  onlinePlayers: PetGardenOnlinePlayer[]
  commands: PetGardenCommandRecord[]
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'same-origin',
    cache: 'no-store',
    ...init,
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers || {}),
    },
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data) {
    throw new Error(data?.error || `Request gagal (${res.status})`)
  }
  return data as T
}

export const petGardenApi = {
  getOverview: () => requestJson<PetGardenOverviewResponse>('/api/admin/pet-garden/overview'),
  saveConfig: (config: PetGardenConfig) =>
    requestJson<{ ok: boolean; configVersion: number; updatedAt: string; config: PetGardenConfig }>(
      '/api/admin/pet-garden/config',
      { method: 'PUT', body: JSON.stringify({ config }) }
    ),
  resetConfig: (section = 'ALL') =>
    requestJson<{ ok: boolean; configVersion: number; updatedAt: string; config: PetGardenConfig }>(
      '/api/admin/pet-garden/config/reset',
      { method: 'POST', body: JSON.stringify({ section }) }
    ),
  sendCommand: (params: {
    targetType: 'global' | 'player'
    targetPlayer?: string
    command: string
    payload?: Record<string, unknown>
  }) =>
    requestJson<{ ok: boolean; command: PetGardenCommandRecord }>('/api/admin/pet-garden/commands', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  clearCommands: () => requestJson<{ ok: boolean }>('/api/admin/pet-garden/commands', { method: 'DELETE' }),
  rotateKey: () =>
    requestJson<{ ok: boolean; apiKeyMasked: string; apiKeyFull: string }>('/api/admin/pet-garden/rotate-key', {
      method: 'POST',
    }),
}

export const PET_SPECIES_ORDER = [
  'sprout_bunny',
  'puddle_turtle',
  'honey_bee',
  'ember_fox',
  'storm_griffin',
  'cosmic_dragon',
] as const

export const MUTATION_ORDER = ['Normal', 'Gold', 'Shocked', 'Rainbow', 'Cosmic'] as const
export const EGG_ORDER = ['sprout_egg', 'garden_egg', 'crystal_egg', 'mythic_egg', 'forest_boss_egg'] as const
export const CROP_ORDER = ['berry_seed', 'carrot_seed', 'melon_seed', 'starfruit_seed', 'dragon_pepper'] as const
export const WEAPON_ORDER = [
  'wooden_stick',
  'iron_trowel',
  'vine_cleaver',
  'astral_scythe',
  'acorn_slingshot',
  'thorn_crossbow',
  'sunbeam_staff',
  'astral_starbow',
] as const
