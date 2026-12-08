import { Input } from '@/components/ui/Input'
import { CROP_ORDER, type PetGardenConfig } from './types'

interface FarmingShopTabProps {
  draft: PetGardenConfig
  onChange: (updater: (prev: PetGardenConfig) => PetGardenConfig) => void
}

export function FarmingShopTab({ draft, onChange }: FarmingShopTabProps) {
  return (
    <div className="space-y-6">
      {/* 1. Crops / Seeds */}
      <section className="rounded-lg border border-border/80 bg-card/60 p-4 space-y-3">
        <div>
          <h2 className="text-sm font-semibold">1. Tanaman & Bibit (`CropDatabase`)</h2>
          <p className="text-xs text-muted-foreground">Harga bibit, waktu tumbuh (detik), harga jual buah dasar (Coin), dan EXP pakan Pet.</p>
        </div>

        <div className="space-y-2">
          {CROP_ORDER.map((cropId, idx) => {
            const c = draft.crops.items[cropId]
            if (!c) return null
            return (
              <div key={cropId} className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs items-end">
                <div className="col-span-2">
                  {idx === 0 && <label className="text-[11px] text-muted-foreground">Nama Buah</label>}
                  <Input
                    value={c.CropName}
                    onChange={(e) =>
                      onChange((prev) => ({
                        ...prev,
                        crops: {
                          ...prev.crops,
                          items: {
                            ...prev.crops.items,
                            [cropId]: {
                              ...prev.crops.items[cropId],
                              CropName: e.target.value,
                              SeedName: `${e.target.value} Seed`,
                            },
                          },
                        },
                      }))
                    }
                    className="h-8 text-xs"
                  />
                </div>
                <div>
                  {idx === 0 && <label className="text-[11px] text-muted-foreground">Harga Bibit</label>}
                  <Input
                    type="number"
                    value={c.SeedPrice}
                    onChange={(e) =>
                      onChange((prev) => ({
                        ...prev,
                        crops: {
                          ...prev.crops,
                          items: {
                            ...prev.crops.items,
                            [cropId]: { ...prev.crops.items[cropId], SeedPrice: Number(e.target.value) || 0 },
                          },
                        },
                      }))
                    }
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div>
                  {idx === 0 && <label className="text-[11px] text-muted-foreground">Tumbuh (d)</label>}
                  <Input
                    type="number"
                    value={c.GrowTime}
                    onChange={(e) =>
                      onChange((prev) => ({
                        ...prev,
                        crops: {
                          ...prev.crops,
                          items: {
                            ...prev.crops.items,
                            [cropId]: { ...prev.crops.items[cropId], GrowTime: Math.max(1, Number(e.target.value) || 1) },
                          },
                        },
                      }))
                    }
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div>
                  {idx === 0 && <label className="text-[11px] text-muted-foreground">Harga Jual</label>}
                  <Input
                    type="number"
                    value={c.BaseSellPrice}
                    onChange={(e) =>
                      onChange((prev) => ({
                        ...prev,
                        crops: {
                          ...prev.crops,
                          items: {
                            ...prev.crops.items,
                            [cropId]: { ...prev.crops.items[cropId], BaseSellPrice: Number(e.target.value) || 0 },
                          },
                        },
                      }))
                    }
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div>
                  {idx === 0 && <label className="text-[11px] text-muted-foreground">Feed EXP</label>}
                  <Input
                    type="number"
                    value={c.FeedExp}
                    onChange={(e) =>
                      onChange((prev) => ({
                        ...prev,
                        crops: {
                          ...prev.crops,
                          items: {
                            ...prev.crops.items,
                            [cropId]: { ...prev.crops.items[cropId], FeedExp: Number(e.target.value) || 0 },
                          },
                        },
                      }))
                    }
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>
            )
          })}
        </div>

        {/* Base Mutation Chances & Fertilizer */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-3 border-t border-border/60 text-xs">
          {draft.crops.baseMutationChances.map((mc, idx) => (
            <div key={mc.Mutation}>
              <label className="text-[11px] text-muted-foreground">Base {mc.Mutation} (0-1)</label>
              <Input
                type="number"
                step="0.005"
                value={mc.Chance}
                onChange={(e) =>
                  onChange((prev) => {
                    const arr = [...prev.crops.baseMutationChances]
                    arr[idx] = { ...arr[idx], Chance: Number(e.target.value) || 0 }
                    return { ...prev, crops: { ...prev.crops, baseMutationChances: arr } }
                  })
                }
                className="h-8 text-xs font-mono"
              />
            </div>
          ))}
          <div>
            <label className="text-[11px] text-muted-foreground">Bonus Pupuk (+Speed)</label>
            <Input
              type="number"
              step="0.05"
              value={draft.crops.fertilizerSpeedBonus}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  crops: { ...prev.crops, fertilizerSpeedBonus: Number(e.target.value) || 0 },
                }))
              }
              className="h-8 text-xs font-mono"
            />
          </div>
        </div>
      </section>

      {/* 2. Shop Rotation */}
      <section className="rounded-lg border border-border/80 bg-card/60 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">2. Rotasi Stok Toko Bibit & Telur (`ShopConfig`)</h2>
            <p className="text-xs text-muted-foreground">Interval restock global serta peluang muncul & jumlah stok per rotasi.</p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-muted-foreground">Interval Rotasi (detik):</span>
            <Input
              type="number"
              min={30}
              value={draft.shop.rotationIntervalSeconds}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  shop: { ...prev.shop, rotationIntervalSeconds: Math.max(30, Number(e.target.value) || 300) },
                }))
              }
              className="h-8 w-24 text-xs font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          <div className="space-y-2">
            <div className="font-medium text-muted-foreground">Pool Bibit di Toko</div>
            {draft.shop.seedPool.map((sp, idx) => (
              <div key={sp.Id} className="grid grid-cols-4 gap-2 items-center">
                <span className="font-medium truncate">{draft.crops.items[sp.Id]?.CropName || sp.Id}</span>
                <Input
                  type="number"
                  step="0.05"
                  value={sp.AppearChance}
                  title="Peluang Muncul (0-1)"
                  onChange={(e) =>
                    onChange((prev) => {
                      const pool = [...prev.shop.seedPool]
                      pool[idx] = { ...pool[idx], AppearChance: Number(e.target.value) || 0 }
                      return { ...prev, shop: { ...prev.shop, seedPool: pool } }
                    })
                  }
                  className="h-7 text-xs font-mono"
                />
                <Input
                  type="number"
                  value={sp.MinStock}
                  title="Min Stok"
                  onChange={(e) =>
                    onChange((prev) => {
                      const pool = [...prev.shop.seedPool]
                      pool[idx] = { ...pool[idx], MinStock: Number(e.target.value) || 0 }
                      return { ...prev, shop: { ...prev.shop, seedPool: pool } }
                    })
                  }
                  className="h-7 text-xs font-mono"
                />
                <Input
                  type="number"
                  value={sp.MaxStock}
                  title="Max Stok"
                  onChange={(e) =>
                    onChange((prev) => {
                      const pool = [...prev.shop.seedPool]
                      pool[idx] = { ...pool[idx], MaxStock: Number(e.target.value) || 0 }
                      return { ...prev, shop: { ...prev.shop, seedPool: pool } }
                    })
                  }
                  className="h-7 text-xs font-mono"
                />
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <div className="font-medium text-muted-foreground">Pool Telur di Toko</div>
            {draft.shop.eggPool.map((ep, idx) => (
              <div key={ep.Id} className="grid grid-cols-4 gap-2 items-center">
                <span className="font-medium truncate">{draft.eggs[ep.Id]?.Name || ep.Id}</span>
                <Input
                  type="number"
                  step="0.05"
                  value={ep.AppearChance}
                  title="Peluang Muncul (0-1)"
                  onChange={(e) =>
                    onChange((prev) => {
                      const pool = [...prev.shop.eggPool]
                      pool[idx] = { ...pool[idx], AppearChance: Number(e.target.value) || 0 }
                      return { ...prev, shop: { ...prev.shop, eggPool: pool } }
                    })
                  }
                  className="h-7 text-xs font-mono"
                />
                <Input
                  type="number"
                  value={ep.MinStock}
                  title="Min Stok"
                  onChange={(e) =>
                    onChange((prev) => {
                      const pool = [...prev.shop.eggPool]
                      pool[idx] = { ...pool[idx], MinStock: Number(e.target.value) || 0 }
                      return { ...prev, shop: { ...prev.shop, eggPool: pool } }
                    })
                  }
                  className="h-7 text-xs font-mono"
                />
                <Input
                  type="number"
                  value={ep.MaxStock}
                  title="Max Stok"
                  onChange={(e) =>
                    onChange((prev) => {
                      const pool = [...prev.shop.eggPool]
                      pool[idx] = { ...pool[idx], MaxStock: Number(e.target.value) || 0 }
                      return { ...prev, shop: { ...prev.shop, eggPool: pool } }
                    })
                  }
                  className="h-7 text-xs font-mono"
                />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Gears & Potions */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-lg border border-border/80 bg-card/60 p-4 space-y-3 text-xs">
          <h2 className="text-sm font-semibold">3. Alat Kebun & Sprinkler (`GearDatabase`)</h2>
          {(['watering_can', 'basic_sprinkler', 'mega_sprinkler'] as const).map((gid) => {
            const g = draft.gears[gid]
            if (!g) return null
            return (
              <div key={gid} className="rounded-md border border-border/70 bg-background/40 p-3 space-y-2">
                <div className="font-semibold">{g.Name} ({gid})</div>
                <div className="grid grid-cols-4 gap-2">
                  <div>
                    <label className="text-[10px] text-muted-foreground">Harga Coin</label>
                    <Input
                      type="number"
                      value={g.Price ?? 0}
                      onChange={(e) =>
                        onChange((prev) => ({
                          ...prev,
                          gears: { ...prev.gears, [gid]: { ...prev.gears[gid], Price: Number(e.target.value) || 0 } },
                        }))
                      }
                      className="h-7 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-muted-foreground">Isi / Uses</label>
                    <Input
                      type="number"
                      value={g.GrantUses ?? 1}
                      onChange={(e) =>
                        onChange((prev) => ({
                          ...prev,
                          gears: { ...prev.gears, [gid]: { ...prev.gears[gid], GrantUses: Number(e.target.value) || 1 } },
                        }))
                      }
                      className="h-7 text-xs font-mono"
                    />
                  </div>
                  {g.Duration !== undefined && (
                    <div>
                      <label className="text-[10px] text-muted-foreground">Durasi (d)</label>
                      <Input
                        type="number"
                        value={g.Duration}
                        onChange={(e) =>
                          onChange((prev) => ({
                            ...prev,
                            gears: { ...prev.gears, [gid]: { ...prev.gears[gid], Duration: Number(e.target.value) || 60 } },
                          }))
                        }
                        className="h-7 text-xs font-mono"
                      />
                    </div>
                  )}
                  {g.SpeedBonus !== undefined && (
                    <div>
                      <label className="text-[10px] text-muted-foreground">+Speed</label>
                      <Input
                        type="number"
                        step="0.05"
                        value={g.SpeedBonus}
                        onChange={(e) =>
                          onChange((prev) => ({
                            ...prev,
                            gears: { ...prev.gears, [gid]: { ...prev.gears[gid], SpeedBonus: Number(e.target.value) || 0 } },
                          }))
                        }
                        className="h-7 text-xs font-mono"
                      />
                    </div>
                  )}
                  {g.WateredSpeedBonus !== undefined && (
                    <div>
                      <label className="text-[10px] text-muted-foreground">+Water Speed</label>
                      <Input
                        type="number"
                        step="0.05"
                        value={g.WateredSpeedBonus}
                        onChange={(e) =>
                          onChange((prev) => ({
                            ...prev,
                            gears: {
                              ...prev.gears,
                              [gid]: { ...prev.gears[gid], WateredSpeedBonus: Number(e.target.value) || 0 },
                            },
                          }))
                        }
                        className="h-7 text-xs font-mono"
                      />
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>

        <div className="rounded-lg border border-border/80 bg-card/60 p-4 space-y-3 text-xs">
          <h2 className="text-sm font-semibold">4. Ramuan / Elixir (`PotionDatabase`)</h2>
          {(['growth_potion', 'luck_potion', 'strength_potion'] as const).map((pid) => {
            const p = draft.potions[pid]
            if (!p) return null
            return (
              <div key={pid} className="rounded-md border border-border/70 bg-background/40 p-3 space-y-2">
                <div className="font-semibold">{p.Name} ({pid})</div>
                <div className="grid grid-cols-4 gap-2">
                  <div>
                    <label className="text-[10px] text-muted-foreground">Harga Coin</label>
                    <Input
                      type="number"
                      value={p.Price}
                      onChange={(e) =>
                        onChange((prev) => ({
                          ...prev,
                          potions: { ...prev.potions, [pid]: { ...prev.potions[pid], Price: Number(e.target.value) || 0 } },
                        }))
                      }
                      className="h-7 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-muted-foreground">Durasi (d)</label>
                    <Input
                      type="number"
                      value={p.Duration}
                      onChange={(e) =>
                        onChange((prev) => ({
                          ...prev,
                          potions: { ...prev.potions, [pid]: { ...prev.potions[pid], Duration: Number(e.target.value) || 60 } },
                        }))
                      }
                      className="h-7 text-xs font-mono"
                    />
                  </div>
                  {p.GrowthSpeedBonus !== undefined && (
                    <div>
                      <label className="text-[10px] text-muted-foreground">+Growth</label>
                      <Input
                        type="number"
                        step="0.05"
                        value={p.GrowthSpeedBonus}
                        onChange={(e) =>
                          onChange((prev) => ({
                            ...prev,
                            potions: {
                              ...prev.potions,
                              [pid]: { ...prev.potions[pid], GrowthSpeedBonus: Number(e.target.value) || 0 },
                            },
                          }))
                        }
                        className="h-7 text-xs font-mono"
                      />
                    </div>
                  )}
                  {p.MutationLuckBonus !== undefined && (
                    <div>
                      <label className="text-[10px] text-muted-foreground">+Luck</label>
                      <Input
                        type="number"
                        step="0.05"
                        value={p.MutationLuckBonus}
                        onChange={(e) =>
                          onChange((prev) => ({
                            ...prev,
                            potions: {
                              ...prev.potions,
                              [pid]: { ...prev.potions[pid], MutationLuckBonus: Number(e.target.value) || 0 },
                            },
                          }))
                        }
                        className="h-7 text-xs font-mono"
                      />
                    </div>
                  )}
                  {p.BossDamageBonus !== undefined && (
                    <div>
                      <label className="text-[10px] text-muted-foreground">+Boss DMG</label>
                      <Input
                        type="number"
                        step="0.05"
                        value={p.BossDamageBonus}
                        onChange={(e) =>
                          onChange((prev) => ({
                            ...prev,
                            potions: {
                              ...prev.potions,
                              [pid]: { ...prev.potions[pid], BossDamageBonus: Number(e.target.value) || 0 },
                            },
                          }))
                        }
                        className="h-7 text-xs font-mono"
                      />
                    </div>
                  )}
                  {p.CritChanceBonus !== undefined && (
                    <div>
                      <label className="text-[10px] text-muted-foreground">+Crit %</label>
                      <Input
                        type="number"
                        value={p.CritChanceBonus}
                        onChange={(e) =>
                          onChange((prev) => ({
                            ...prev,
                            potions: {
                              ...prev.potions,
                              [pid]: { ...prev.potions[pid], CritChanceBonus: Number(e.target.value) || 0 },
                            },
                          }))
                        }
                        className="h-7 text-xs font-mono"
                      />
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}
