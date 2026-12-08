import { Input } from '@/components/ui/Input'
import { WEAPON_ORDER, type PetGardenConfig, type WeaponSpec } from './types'

interface CombatBossUpgradesTabProps {
  draft: PetGardenConfig
  onChange: (updater: (prev: PetGardenConfig) => PetGardenConfig) => void
}

export function CombatBossUpgradesTab({ draft, onChange }: CombatBossUpgradesTabProps) {
  const updateWeapon = (wId: string, patch: Partial<WeaponSpec>) => {
    onChange((prev) => ({
      ...prev,
      weapons: {
        ...prev.weapons,
        items: {
          ...prev.weapons.items,
          [wId]: { ...prev.weapons.items[wId], ...patch },
        },
      },
    }))
  }

  return (
    <div className="space-y-6">
      {/* 1. 8 Weapons */}
      <section className="rounded-lg border border-border/80 bg-card/60 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">1. Senjata Melee & Ranged (`WeaponDatabase` — 8 Senjata)</h2>
            <p className="text-xs text-muted-foreground">Damage, cooldown, jarak serang, lifesteal, harga Coin, & syarat Boss Kills.</p>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="text-muted-foreground">Trigger Melee (m):</span>
              <Input
                type="number"
                value={draft.weapons.meleeTriggerRadius}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    weapons: { ...prev.weapons, meleeTriggerRadius: Number(e.target.value) || 8 },
                  }))
                }
                className="h-7 w-16 text-xs font-mono"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-muted-foreground">Trigger Ranged (m):</span>
              <Input
                type="number"
                value={draft.weapons.rangedTriggerRadius}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    weapons: { ...prev.weapons, rangedTriggerRadius: Number(e.target.value) || 48 },
                  }))
                }
                className="h-7 w-16 text-xs font-mono"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
          {WEAPON_ORDER.map((wId) => {
            const w = draft.weapons.items[wId]
            if (!w) return null
            return (
              <div key={wId} className="rounded-md border border-border/70 bg-background/40 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{w.Name}</span>
                  <span className="px-2 py-0.5 rounded bg-secondary text-[10px] font-mono">{w.Category}</span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  <div>
                    <label className="text-[10px] text-muted-foreground">DMG</label>
                    <Input
                      type="number"
                      value={w.Damage}
                      onChange={(e) => updateWeapon(wId, { Damage: Number(e.target.value) || 1 })}
                      className="h-7 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-muted-foreground">CD (d)</label>
                    <Input
                      type="number"
                      step="0.02"
                      value={w.Cooldown}
                      onChange={(e) => updateWeapon(wId, { Cooldown: Number(e.target.value) || 0.2 })}
                      className="h-7 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-muted-foreground">Range</label>
                    <Input
                      type="number"
                      value={w.Range}
                      onChange={(e) => updateWeapon(wId, { Range: Number(e.target.value) || 5 })}
                      className="h-7 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-muted-foreground">Lifesteal %</label>
                    <Input
                      type="number"
                      value={w.LifestealPct}
                      onChange={(e) => updateWeapon(wId, { LifestealPct: Number(e.target.value) || 0 })}
                      className="h-7 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-muted-foreground">Harga Coin</label>
                    <Input
                      type="number"
                      value={w.Price}
                      onChange={(e) => updateWeapon(wId, { Price: Number(e.target.value) || 0 })}
                      className="h-7 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-muted-foreground">Min Kill</label>
                    <Input
                      type="number"
                      value={w.RequiredBossKills}
                      onChange={(e) => updateWeapon(wId, { RequiredBossKills: Number(e.target.value) || 0 })}
                      className="h-7 text-xs font-mono"
                    />
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* 2. Boss & Minion Config */}
      <section className="rounded-lg border border-border/80 bg-card/60 p-4 space-y-4 text-xs">
        <div>
          <h2 className="text-sm font-semibold">2. Boss Pelatihan, Minion & Hadiah Co-op (`BossConfig`)</h2>
          <p className="text-xs text-muted-foreground">Pengaturan HP Golem, skill Boss, Tunas Latihan, serta hadiah Coin / EXP / Boss Egg.</p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
          <div className="col-span-2">
            <label className="text-[11px] text-muted-foreground">Nama Boss</label>
            <Input
              value={draft.boss.Name}
              onChange={(e) => onChange((prev) => ({ ...prev, boss: { ...prev.boss, Name: e.target.value } }))}
              className="h-8 text-xs"
            />
          </div>
          <div>
            <label className="text-[11px] text-muted-foreground">Max HP</label>
            <Input
              type="number"
              value={draft.boss.MaxHP}
              onChange={(e) => onChange((prev) => ({ ...prev, boss: { ...prev.boss, MaxHP: Number(e.target.value) || 100 } }))}
              className="h-8 text-xs font-mono"
            />
          </div>
          <div>
            <label className="text-[11px] text-muted-foreground">Respawn (d)</label>
            <Input
              type="number"
              value={draft.boss.RespawnTime}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, boss: { ...prev.boss, RespawnTime: Number(e.target.value) || 5 } }))
              }
              className="h-8 text-xs font-mono"
            />
          </div>
          <div>
            <label className="text-[11px] text-muted-foreground">Melee DMG</label>
            <Input
              type="number"
              value={draft.boss.MeleeDamage}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, boss: { ...prev.boss, MeleeDamage: Number(e.target.value) || 1 } }))
              }
              className="h-8 text-xs font-mono"
            />
          </div>
          <div>
            <label className="text-[11px] text-muted-foreground">Skill Tiap (d)</label>
            <Input
              type="number"
              step="0.5"
              value={draft.boss.SkillInterval}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, boss: { ...prev.boss, SkillInterval: Number(e.target.value) || 4 } }))
              }
              className="h-8 text-xs font-mono"
            />
          </div>
        </div>

        {/* Minion + Rewards */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-border/60">
          <div className="space-y-2">
            <div className="font-semibold">Tunas Latihan (Minion)</div>
            <div className="grid grid-cols-4 gap-2">
              <div>
                <label className="text-[10px] text-muted-foreground">Max HP</label>
                <Input
                  type="number"
                  value={draft.boss.Minion.MaxHP}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      boss: { ...prev.boss, Minion: { ...prev.boss.Minion, MaxHP: Number(e.target.value) || 20 } },
                    }))
                  }
                  className="h-7 text-xs font-mono"
                />
              </div>
              <div>
                <label className="text-[10px] text-muted-foreground">DMG</label>
                <Input
                  type="number"
                  value={draft.boss.Minion.MeleeDamage}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      boss: { ...prev.boss, Minion: { ...prev.boss.Minion, MeleeDamage: Number(e.target.value) || 1 } },
                    }))
                  }
                  className="h-7 text-xs font-mono"
                />
              </div>
              <div>
                <label className="text-[10px] text-muted-foreground">Coin Drop</label>
                <Input
                  type="number"
                  value={draft.boss.Minion.CoinDrop}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      boss: { ...prev.boss, Minion: { ...prev.boss.Minion, CoinDrop: Number(e.target.value) || 0 } },
                    }))
                  }
                  className="h-7 text-xs font-mono"
                />
              </div>
              <div>
                <label className="text-[10px] text-muted-foreground">Pet EXP</label>
                <Input
                  type="number"
                  value={draft.boss.Minion.PetExpDrop}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      boss: { ...prev.boss, Minion: { ...prev.boss.Minion, PetExpDrop: Number(e.target.value) || 0 } },
                    }))
                  }
                  className="h-7 text-xs font-mono"
                />
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="font-semibold">Hadiah Co-op Boss & Portal</div>
            <div className="grid grid-cols-5 gap-2">
              <div>
                <label className="text-[10px] text-muted-foreground">Min Coin</label>
                <Input
                  type="number"
                  value={draft.boss.Rewards.MinCoins}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      boss: { ...prev.boss, Rewards: { ...prev.boss.Rewards, MinCoins: Number(e.target.value) || 0 } },
                    }))
                  }
                  className="h-7 text-xs font-mono"
                />
              </div>
              <div>
                <label className="text-[10px] text-muted-foreground">Max Coin</label>
                <Input
                  type="number"
                  value={draft.boss.Rewards.MaxCoins}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      boss: { ...prev.boss, Rewards: { ...prev.boss.Rewards, MaxCoins: Number(e.target.value) || 0 } },
                    }))
                  }
                  className="h-7 text-xs font-mono"
                />
              </div>
              <div>
                <label className="text-[10px] text-muted-foreground">Base Egg (0-1)</label>
                <Input
                  type="number"
                  step="0.05"
                  value={draft.boss.Rewards.BaseEggDropChance}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      boss: {
                        ...prev.boss,
                        Rewards: { ...prev.boss.Rewards, BaseEggDropChance: Number(e.target.value) || 0 },
                      },
                    }))
                  }
                  className="h-7 text-xs font-mono"
                />
              </div>
              <div>
                <label className="text-[10px] text-muted-foreground">Max Egg (0-1)</label>
                <Input
                  type="number"
                  step="0.05"
                  value={draft.boss.Rewards.MaxEggDropChance}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      boss: {
                        ...prev.boss,
                        Rewards: { ...prev.boss.Rewards, MaxEggDropChance: Number(e.target.value) || 0 },
                      },
                    }))
                  }
                  className="h-7 text-xs font-mono"
                />
              </div>
              <div>
                <label className="text-[10px] text-muted-foreground">Portal Kill</label>
                <Input
                  type="number"
                  value={draft.boss.VolcanicRealmRequiredKills}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      boss: { ...prev.boss, VolcanicRealmRequiredKills: Number(e.target.value) || 15 },
                    }))
                  }
                  className="h-7 text-xs font-mono"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Upgrades & Weather */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
        <div className="rounded-lg border border-border/80 bg-card/60 p-4 space-y-3">
          <h2 className="text-sm font-semibold">3. Kapasitas & Harga Upgrade Slot Pet (`UpgradeConfig`)</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div>
              <label className="text-[10px] text-muted-foreground">Equip Slot 2 (Coin)</label>
              <Input
                type="number"
                value={draft.upgrades.petEquipSlots.Tier2.CostCoins}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    upgrades: {
                      ...prev.upgrades,
                      petEquipSlots: {
                        ...prev.upgrades.petEquipSlots,
                        Tier2: { ...prev.upgrades.petEquipSlots.Tier2, CostCoins: Number(e.target.value) || 0 },
                      },
                    },
                  }))
                }
                className="h-8 text-xs font-mono"
              />
            </div>
            <div>
              <label className="text-[10px] text-muted-foreground">Equip Slot 2 (Kill)</label>
              <Input
                type="number"
                value={draft.upgrades.petEquipSlots.Tier2.RequiredBossKills}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    upgrades: {
                      ...prev.upgrades,
                      petEquipSlots: {
                        ...prev.upgrades.petEquipSlots,
                        Tier2: { ...prev.upgrades.petEquipSlots.Tier2, RequiredBossKills: Number(e.target.value) || 0 },
                      },
                    },
                  }))
                }
                className="h-8 text-xs font-mono"
              />
            </div>
            <div>
              <label className="text-[10px] text-muted-foreground">Equip Slot 3 (Coin)</label>
              <Input
                type="number"
                value={draft.upgrades.petEquipSlots.Tier3.CostCoins}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    upgrades: {
                      ...prev.upgrades,
                      petEquipSlots: {
                        ...prev.upgrades.petEquipSlots,
                        Tier3: { ...prev.upgrades.petEquipSlots.Tier3, CostCoins: Number(e.target.value) || 0 },
                      },
                    },
                  }))
                }
                className="h-8 text-xs font-mono"
              />
            </div>
            <div>
              <label className="text-[10px] text-muted-foreground">Equip Slot 3 (Kill)</label>
              <Input
                type="number"
                value={draft.upgrades.petEquipSlots.Tier3.RequiredBossKills}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    upgrades: {
                      ...prev.upgrades,
                      petEquipSlots: {
                        ...prev.upgrades.petEquipSlots,
                        Tier3: { ...prev.upgrades.petEquipSlots.Tier3, RequiredBossKills: Number(e.target.value) || 0 },
                      },
                    },
                  }))
                }
                className="h-8 text-xs font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-border/60">
            {(
              [
                ['Tier3CostCoins', 'Kebun Slot 3'],
                ['Tier4CostCoins', 'Kebun Slot 4'],
                ['Tier5CostCoins', 'Kebun Slot 5'],
                ['Tier6CostCoins', 'Kebun Slot 6'],
              ] as const
            ).map(([field, label]) => (
              <div key={field}>
                <label className="text-[10px] text-muted-foreground">{label} (Coin)</label>
                <Input
                  type="number"
                  value={draft.upgrades.gardenPetSlots[field]}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      upgrades: {
                        ...prev.upgrades,
                        gardenPetSlots: {
                          ...prev.upgrades.gardenPetSlots,
                          [field]: Number(e.target.value) || 0,
                        },
                      },
                    }))
                  }
                  className="h-8 text-xs font-mono"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Weather */}
        <div className="rounded-lg border border-border/80 bg-card/60 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">4. Siklus Cuaca Server (`WeatherService`)</h2>
            <div className="flex items-center gap-1.5">
              <span className="text-muted-foreground">Durasi (d):</span>
              <Input
                type="number"
                value={draft.weather.durationSeconds}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    weather: { ...prev.weather, durationSeconds: Math.max(20, Number(e.target.value) || 90) },
                  }))
                }
                className="h-7 w-16 text-xs font-mono"
              />
            </div>
          </div>

          <div className="space-y-2">
            {draft.weather.types.map((w, idx) => (
              <div key={w.Id} className="grid grid-cols-12 gap-2 items-center">
                <span className="col-span-5 font-medium truncate">{w.Name}</span>
                <div className="col-span-3">
                  <Input
                    type="number"
                    value={w.Weight}
                    title="Bobot Peluang"
                    onChange={(e) =>
                      onChange((prev) => {
                        const types = [...prev.weather.types]
                        types[idx] = { ...types[idx], Weight: Number(e.target.value) || 0 }
                        return { ...prev, weather: { ...prev.weather, types } }
                      })
                    }
                    className="h-7 text-xs font-mono"
                  />
                </div>
                <div className="col-span-4">
                  <Input
                    type="number"
                    step="0.05"
                    value={w.GrowthBonus}
                    title="Bonus Tumbuh (0-2)"
                    onChange={(e) =>
                      onChange((prev) => {
                        const types = [...prev.weather.types]
                        types[idx] = { ...types[idx], GrowthBonus: Number(e.target.value) || 0 }
                        return { ...prev, weather: { ...prev.weather, types } }
                      })
                    }
                    className="h-7 text-xs font-mono"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}
