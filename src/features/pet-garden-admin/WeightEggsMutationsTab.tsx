import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Plus, Trash2 } from 'lucide-react'
import { EGG_ORDER, MUTATION_ORDER, PET_SPECIES_ORDER, type PetGardenConfig } from './types'

interface WeightEggsMutationsTabProps {
  draft: PetGardenConfig
  onChange: (updater: (prev: PetGardenConfig) => PetGardenConfig) => void
}

export function WeightEggsMutationsTab({ draft, onChange }: WeightEggsMutationsTabProps) {
  const totalWeightChance = draft.weightSystem.hatchWeightRanges.reduce((acc, r) => acc + (Number(r.Chance) || 0), 0)

  return (
    <div className="space-y-6">
      {/* 1. Hatch Weight Ranges & Weight Scaling Bands */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-6 rounded-lg border border-border/80 bg-card/60 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold">1. Rentang Peluang Berat Tetas (`HatchWeightRanges`)</h2>
              <p className="text-xs text-muted-foreground">Rentang paling bawah otomatis dianggap Heavy Weight (pengumuman global).</p>
            </div>
            <span
              className={`px-2 py-0.5 rounded text-xs font-mono ${
                Math.abs(totalWeightChance - 100) < 0.01
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-amber-500/15 text-amber-300'
              }`}
            >
              Total: {totalWeightChance.toFixed(1)}%
            </span>
          </div>

          <div className="space-y-2">
            {draft.weightSystem.hatchWeightRanges.map((rng, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-end text-xs">
                <div className="col-span-4">
                  {idx === 0 && <label className="text-[11px] text-muted-foreground">Min KG</label>}
                  <Input
                    type="number"
                    step="0.01"
                    value={rng.MinWeight}
                    onChange={(e) =>
                      onChange((prev) => {
                        const list = [...prev.weightSystem.hatchWeightRanges]
                        list[idx] = { ...list[idx], MinWeight: Number(e.target.value) || 0 }
                        return { ...prev, weightSystem: { ...prev.weightSystem, hatchWeightRanges: list } }
                      })
                    }
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="col-span-4">
                  {idx === 0 && <label className="text-[11px] text-muted-foreground">Max KG</label>}
                  <Input
                    type="number"
                    step="0.01"
                    value={rng.MaxWeight}
                    onChange={(e) =>
                      onChange((prev) => {
                        const list = [...prev.weightSystem.hatchWeightRanges]
                        list[idx] = { ...list[idx], MaxWeight: Number(e.target.value) || 0 }
                        return { ...prev, weightSystem: { ...prev.weightSystem, hatchWeightRanges: list } }
                      })
                    }
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="col-span-3">
                  {idx === 0 && <label className="text-[11px] text-muted-foreground">Peluang (%)</label>}
                  <Input
                    type="number"
                    step="0.5"
                    value={rng.Chance}
                    onChange={(e) =>
                      onChange((prev) => {
                        const list = [...prev.weightSystem.hatchWeightRanges]
                        list[idx] = { ...list[idx], Chance: Number(e.target.value) || 0 }
                        return { ...prev, weightSystem: { ...prev.weightSystem, hatchWeightRanges: list } }
                      })
                    }
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="col-span-1 flex justify-end">
                  {draft.weightSystem.hatchWeightRanges.length > 1 && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      onClick={() =>
                        onChange((prev) => ({
                          ...prev,
                          weightSystem: {
                            ...prev.weightSystem,
                            hatchWeightRanges: prev.weightSystem.hatchWeightRanges.filter((_, i) => i !== idx),
                          },
                        }))
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              onChange((prev) => ({
                ...prev,
                weightSystem: {
                  ...prev.weightSystem,
                  hatchWeightRanges: [
                    ...prev.weightSystem.hatchWeightRanges,
                    { MinWeight: 10.0, MaxWeight: 50.0, Chance: 1 },
                  ],
                },
              }))
            }
          >
            <Plus className="h-3.5 w-3.5" />
            Tambah Rentang Berat
          </Button>
        </div>

        {/* Weight Scale & Stat Multiplier Bands */}
        <div className="xl:col-span-6 rounded-lg border border-border/80 bg-card/60 p-4 space-y-3">
          <div>
            <h2 className="text-sm font-semibold">2. Skala Model 3D & Multiplier Stat per Berat (`WeightBands`)</h2>
            <p className="text-xs text-muted-foreground">Menentukan seberapa besar ukuran fisik 3D Pet dan bonus stat-nya.</p>
          </div>

          <div className="space-y-2">
            {draft.weightSystem.weightBands.map((band, idx) => (
              <div key={idx} className="grid grid-cols-6 gap-1.5 text-xs">
                <div>
                  {idx === 0 && <label className="text-[10px] text-muted-foreground">Min KG</label>}
                  <Input
                    type="number"
                    step="0.1"
                    value={band.MinWeight}
                    onChange={(e) =>
                      onChange((prev) => {
                        const bands = [...prev.weightSystem.weightBands]
                        bands[idx] = { ...bands[idx], MinWeight: Number(e.target.value) || 0 }
                        return { ...prev, weightSystem: { ...prev.weightSystem, weightBands: bands } }
                      })
                    }
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div>
                  {idx === 0 && <label className="text-[10px] text-muted-foreground">Max KG</label>}
                  <Input
                    type="number"
                    step="0.1"
                    value={band.MaxWeight}
                    onChange={(e) =>
                      onChange((prev) => {
                        const bands = [...prev.weightSystem.weightBands]
                        bands[idx] = { ...bands[idx], MaxWeight: Number(e.target.value) || 0 }
                        return { ...prev, weightSystem: { ...prev.weightSystem, weightBands: bands } }
                      })
                    }
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div>
                  {idx === 0 && <label className="text-[10px] text-muted-foreground">Min Scale</label>}
                  <Input
                    type="number"
                    step="0.05"
                    value={band.MinScale}
                    onChange={(e) =>
                      onChange((prev) => {
                        const bands = [...prev.weightSystem.weightBands]
                        bands[idx] = { ...bands[idx], MinScale: Number(e.target.value) || 0.5 }
                        return { ...prev, weightSystem: { ...prev.weightSystem, weightBands: bands } }
                      })
                    }
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div>
                  {idx === 0 && <label className="text-[10px] text-muted-foreground">Max Scale</label>}
                  <Input
                    type="number"
                    step="0.05"
                    value={band.MaxScale}
                    onChange={(e) =>
                      onChange((prev) => {
                        const bands = [...prev.weightSystem.weightBands]
                        bands[idx] = { ...bands[idx], MaxScale: Number(e.target.value) || 1 }
                        return { ...prev, weightSystem: { ...prev.weightSystem, weightBands: bands } }
                      })
                    }
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div>
                  {idx === 0 && <label className="text-[10px] text-muted-foreground">Min Mult</label>}
                  <Input
                    type="number"
                    step="0.05"
                    value={band.MinStatMult}
                    onChange={(e) =>
                      onChange((prev) => {
                        const bands = [...prev.weightSystem.weightBands]
                        bands[idx] = { ...bands[idx], MinStatMult: Number(e.target.value) || 1 }
                        return { ...prev, weightSystem: { ...prev.weightSystem, weightBands: bands } }
                      })
                    }
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div>
                  {idx === 0 && <label className="text-[10px] text-muted-foreground">Max Mult</label>}
                  <Input
                    type="number"
                    step="0.05"
                    value={band.MaxStatMult}
                    onChange={(e) =>
                      onChange((prev) => {
                        const bands = [...prev.weightSystem.weightBands]
                        bands[idx] = { ...bands[idx], MaxStatMult: Number(e.target.value) || 1 }
                        return { ...prev, weightSystem: { ...prev.weightSystem, weightBands: bands } }
                      })
                    }
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-border/60 text-xs">
            <div>
              <label className="text-[11px] text-muted-foreground">Min Model Scale</label>
              <Input
                type="number"
                step="0.05"
                value={draft.weightSystem.minModelScale}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    weightSystem: { ...prev.weightSystem, minModelScale: Number(e.target.value) || 0.5 },
                  }))
                }
                className="h-8 text-xs font-mono"
              />
            </div>
            <div>
              <label className="text-[11px] text-muted-foreground">Max Clamp Scale</label>
              <Input
                type="number"
                step="0.1"
                value={draft.weightSystem.maxScale}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    weightSystem: { ...prev.weightSystem, maxScale: Number(e.target.value) || 4 },
                  }))
                }
                className="h-8 text-xs font-mono"
              />
            </div>
            <div>
              <label className="text-[11px] text-muted-foreground">Max Clamp Weight (KG)</label>
              <Input
                type="number"
                step="0.5"
                value={draft.weightSystem.maxWeightKg}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    weightSystem: { ...prev.weightSystem, maxWeightKg: Number(e.target.value) || 18 },
                  }))
                }
                className="h-8 text-xs font-mono"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 2. 5 Mutations */}
      <section className="rounded-lg border border-border/80 bg-card/60 p-4 space-y-3">
        <div>
          <h2 className="text-sm font-semibold">3. Tipe Mutasi Pet & Panen (Normal, Gold, Shocked, Rainbow, Cosmic)</h2>
          <p className="text-xs text-muted-foreground">Multiplier harga jual buah, EXP pakan, bonus stat Pet, dan peluang mutasi saat menetas.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          {MUTATION_ORDER.map((mutKey) => {
            const mut = draft.mutations[mutKey]
            if (!mut) return null
            return (
              <div key={mutKey} className="rounded-md border border-border/70 bg-background/40 p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between font-semibold">
                  <span>{mutKey}</span>
                  <label className="flex items-center gap-1 text-[11px] font-normal text-muted-foreground cursor-pointer">
                    <input
                      type="checkbox"
                      checked={mut.Announce}
                      onChange={(e) =>
                        onChange((prev) => ({
                          ...prev,
                          mutations: {
                            ...prev.mutations,
                            [mutKey]: { ...prev.mutations[mutKey], Announce: e.target.checked },
                          },
                        }))
                      }
                    />
                    Announce
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] text-muted-foreground">Jual Buah (×)</label>
                    <Input
                      type="number"
                      step="0.1"
                      value={mut.CropValueMult}
                      onChange={(e) =>
                        onChange((prev) => ({
                          ...prev,
                          mutations: {
                            ...prev.mutations,
                            [mutKey]: { ...prev.mutations[mutKey], CropValueMult: Number(e.target.value) || 1 },
                          },
                        }))
                      }
                      className="h-7 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-muted-foreground">EXP Buah (×)</label>
                    <Input
                      type="number"
                      step="0.1"
                      value={mut.CropExpMult}
                      onChange={(e) =>
                        onChange((prev) => ({
                          ...prev,
                          mutations: {
                            ...prev.mutations,
                            [mutKey]: { ...prev.mutations[mutKey], CropExpMult: Number(e.target.value) || 1 },
                          },
                        }))
                      }
                      className="h-7 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-muted-foreground">Stat Pet (×)</label>
                    <Input
                      type="number"
                      step="0.02"
                      value={mut.PetStatMult}
                      onChange={(e) =>
                        onChange((prev) => ({
                          ...prev,
                          mutations: {
                            ...prev.mutations,
                            [mutKey]: { ...prev.mutations[mutKey], PetStatMult: Number(e.target.value) || 1 },
                          },
                        }))
                      }
                      className="h-7 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-muted-foreground">Hatch Chance</label>
                    <Input
                      type="number"
                      step="0.005"
                      value={mut.TransferChance}
                      onChange={(e) =>
                        onChange((prev) => ({
                          ...prev,
                          mutations: {
                            ...prev.mutations,
                            [mutKey]: { ...prev.mutations[mutKey], TransferChance: Number(e.target.value) || 0 },
                          },
                        }))
                      }
                      className="h-7 text-xs font-mono"
                    />
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* 3. All 5 Eggs & Drop Tables */}
      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold">4. Tipe Telur (Eggs), Harga, Waktu Tetas & Isi Drop Pet</h2>
          <p className="text-xs text-muted-foreground">Ubah harga telur, durasi inkubasi, serta daftar spesies Pet & bobot persentase drop masing-masing telur.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {EGG_ORDER.map((eggId) => {
            const egg = draft.eggs[eggId]
            if (!egg) return null
            const totalW = egg.Drops.reduce((s, d) => s + Math.max(0, Number(d.Weight) || 0), 0)

            return (
              <div key={eggId} className="rounded-lg border border-border/80 bg-card/60 p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between border-b border-border/60 pb-2">
                  <span className="font-semibold text-sm">{egg.Name}</span>
                  <span className="font-mono text-[11px] text-muted-foreground">{eggId}</span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[11px] text-muted-foreground">Nama</label>
                    <Input
                      value={egg.Name}
                      onChange={(e) =>
                        onChange((prev) => ({
                          ...prev,
                          eggs: { ...prev.eggs, [eggId]: { ...prev.eggs[eggId], Name: e.target.value } },
                        }))
                      }
                      className="h-8 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-muted-foreground">Harga (Coin)</label>
                    <Input
                      type="number"
                      value={egg.Price}
                      onChange={(e) =>
                        onChange((prev) => ({
                          ...prev,
                          eggs: { ...prev.eggs, [eggId]: { ...prev.eggs[eggId], Price: Number(e.target.value) || 0 } },
                        }))
                      }
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-muted-foreground">Tetas (detik)</label>
                    <Input
                      type="number"
                      value={egg.HatchTime}
                      onChange={(e) =>
                        onChange((prev) => ({
                          ...prev,
                          eggs: {
                            ...prev.eggs,
                            [eggId]: { ...prev.eggs[eggId], HatchTime: Math.max(1, Number(e.target.value) || 1) },
                          },
                        }))
                      }
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>Isi Pet & Bobot Peluang</span>
                    <span className="font-mono">Total Weight: {totalW}</span>
                  </div>
                  {egg.Drops.map((drop, dIdx) => {
                    const pct = totalW > 0 ? ((Math.max(0, Number(drop.Weight) || 0) / totalW) * 100).toFixed(1) : '0.0'
                    return (
                      <div key={dIdx} className="flex items-center gap-1.5">
                        <select
                          value={drop.PetId}
                          onChange={(e) =>
                            onChange((prev) => {
                              const drops = [...prev.eggs[eggId].Drops]
                              drops[dIdx] = { ...drops[dIdx], PetId: e.target.value }
                              return { ...prev, eggs: { ...prev.eggs, [eggId]: { ...prev.eggs[eggId], Drops: drops } } }
                            })
                          }
                          className="h-7 flex-1 rounded border border-input bg-background px-2 text-xs"
                        >
                          {PET_SPECIES_ORDER.map((pid) => (
                            <option key={pid} value={pid}>
                              {draft.pets[pid]?.Name || pid}
                            </option>
                          ))}
                        </select>
                        <Input
                          type="number"
                          step="1"
                          value={drop.Weight}
                          onChange={(e) =>
                            onChange((prev) => {
                              const drops = [...prev.eggs[eggId].Drops]
                              drops[dIdx] = { ...drops[dIdx], Weight: Number(e.target.value) || 0 }
                              return { ...prev, eggs: { ...prev.eggs, [eggId]: { ...prev.eggs[eggId], Drops: drops } } }
                            })
                          }
                          className="h-7 w-16 text-xs font-mono"
                        />
                        <span className="w-12 text-right font-mono text-[11px] text-emerald-300">{pct}%</span>
                        {egg.Drops.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              onChange((prev) => ({
                                ...prev,
                                eggs: {
                                  ...prev.eggs,
                                  [eggId]: {
                                    ...prev.eggs[eggId],
                                    Drops: prev.eggs[eggId].Drops.filter((_, i) => i !== dIdx),
                                  },
                                },
                              }))
                            }
                            className="text-muted-foreground hover:text-destructive p-1 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    )
                  })}
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 text-xs w-full border border-dashed border-border/70 mt-1"
                    onClick={() =>
                      onChange((prev) => ({
                        ...prev,
                        eggs: {
                          ...prev.eggs,
                          [eggId]: {
                            ...prev.eggs[eggId],
                            Drops: [...prev.eggs[eggId].Drops, { PetId: 'sprout_bunny', Weight: 5 }],
                          },
                        },
                      }))
                    }
                  >
                    <Plus className="h-3 w-3" />
                    Tambah Isi Pet
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}
