import * as React from 'react'
import { Input } from '@/components/ui/Input'
import { PET_SPECIES_ORDER, type CombatRoleSpec, type PetGardenConfig, type PetSkillSpec, type PetSpec } from './types'

interface PetsAndSkillsTabProps {
  draft: PetGardenConfig
  onChange: (updater: (prev: PetGardenConfig) => PetGardenConfig) => void
}

const RARITIES = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Mythic']
const MOVE_STYLES = ['Hop', 'Walk', 'Fly']
const ROLES = ['Fighter', 'Mage', 'Archer']
const SKILL_KINDS = ['Combat', 'Magic', 'Support', 'Garden']

export function PetsAndSkillsTab({ draft, onChange }: PetsAndSkillsTabProps) {
  const [skillFilterPet, setSkillFilterPet] = React.useState<string>('ALL')

  const updatePet = (petId: string, patch: Partial<PetSpec>) => {
    onChange((prev) => ({
      ...prev,
      pets: {
        ...prev.pets,
        [petId]: { ...prev.pets[petId], ...patch },
      },
    }))
  }

  const updatePetStat = (petId: string, statKey: keyof PetSpec['BaseStats'], val: number) => {
    onChange((prev) => ({
      ...prev,
      pets: {
        ...prev.pets,
        [petId]: {
          ...prev.pets[petId],
          BaseStats: { ...prev.pets[petId].BaseStats, [statKey]: val },
        },
      },
    }))
  }

  const updatePetPassive = (petId: string, patch: Partial<PetSpec['Skill']>) => {
    onChange((prev) => ({
      ...prev,
      pets: {
        ...prev.pets,
        [petId]: {
          ...prev.pets[petId],
          Skill: { ...prev.pets[petId].Skill, ...patch },
        },
      },
    }))
  }

  const updateRole = (roleId: string, patch: Partial<CombatRoleSpec>) => {
    onChange((prev) => ({
      ...prev,
      combatRoles: {
        ...prev.combatRoles,
        [roleId]: { ...prev.combatRoles[roleId], ...patch },
      },
    }))
  }

  const updateSkill = (skillId: string, patch: Partial<PetSkillSpec>) => {
    onChange((prev) => ({
      ...prev,
      petSkills: {
        ...prev.petSkills,
        [skillId]: { ...prev.petSkills[skillId], ...patch },
      },
    }))
  }

  const skillList = Object.values(draft.petSkills).filter(
    (sk) => skillFilterPet === 'ALL' || sk.PetId === skillFilterPet
  )

  return (
    <div className="space-y-6">
      {/* 1. 6 Pet Species */}
      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold">1. Spesies Pet & Base Stats (6 Pet Utama)</h2>
          <p className="text-xs text-muted-foreground">
            Atur nama, rarity, gaya gerak (Walk/Hop/Fly), role tempur bawaan, 5 stat dasar (ATK, DEF, STT, INT, AGT), dan skill pasif kebun/boss.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {PET_SPECIES_ORDER.map((petId) => {
            const pet = draft.pets[petId]
            if (!pet) return null
            return (
              <div key={petId} className="rounded-lg border border-border/80 bg-card/60 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-2">
                  <div>
                    <span className="text-sm font-semibold">{pet.Name}</span>
                    <span className="ml-2 font-mono text-[11px] text-muted-foreground">({petId})</span>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-secondary text-[11px] font-medium">{pet.Rarity}</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="col-span-2">
                    <label className="text-[11px] text-muted-foreground">Nama Pet</label>
                    <Input
                      value={pet.Name}
                      onChange={(e) => updatePet(petId, { Name: e.target.value })}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-muted-foreground">Rarity</label>
                    <select
                      value={pet.Rarity}
                      onChange={(e) => updatePet(petId, { Rarity: e.target.value })}
                      className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      {RARITIES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] text-muted-foreground">Gaya Gerak</label>
                    <select
                      value={pet.MoveStyle}
                      onChange={(e) => updatePet(petId, { MoveStyle: e.target.value })}
                      className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                    >
                      {MOVE_STYLES.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-xs">
                  <div>
                    <label className="text-[11px] text-muted-foreground">Role</label>
                    <select
                      value={pet.DefaultRole}
                      onChange={(e) => updatePet(petId, { DefaultRole: e.target.value })}
                      className="h-8 w-full rounded-md border border-input bg-background px-1.5 text-xs"
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                  {(['ATK', 'DEF', 'STT', 'INT', 'AGT'] as const).map((st) => (
                    <div key={st}>
                      <label className="text-[11px] text-muted-foreground">{st}</label>
                      <Input
                        type="number"
                        step="0.5"
                        value={pet.BaseStats[st]}
                        onChange={(e) => updatePetStat(petId, st, Number(e.target.value) || 0)}
                        className="h-8 text-xs font-mono"
                      />
                    </div>
                  ))}
                </div>

                {/* Passive Skill */}
                <div className="rounded-md border border-border/60 bg-background/40 p-2.5 space-y-2 text-xs">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div className="col-span-2">
                      <label className="text-[11px] text-muted-foreground">Pasif: Nama Skill</label>
                      <Input
                        value={pet.Skill.Name}
                        onChange={(e) => updatePetPassive(petId, { Name: e.target.value })}
                        className="h-7 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-muted-foreground">Cooldown (d)</label>
                      <Input
                        type="number"
                        step="0.5"
                        value={pet.Skill.BaseCooldown}
                        onChange={(e) => updatePetPassive(petId, { BaseCooldown: Number(e.target.value) || 1 })}
                        className="h-7 text-xs font-mono"
                      />
                    </div>
                    {pet.Skill.DamageMultiplier !== undefined && (
                      <div>
                        <label className="text-[11px] text-muted-foreground">DMG Mult</label>
                        <Input
                          type="number"
                          step="0.05"
                          value={pet.Skill.DamageMultiplier}
                          onChange={(e) => updatePetPassive(petId, { DamageMultiplier: Number(e.target.value) || 0 })}
                          className="h-7 text-xs font-mono"
                        />
                      </div>
                    )}
                    {pet.Skill.MutationChance !== undefined && (
                      <div>
                        <label className="text-[11px] text-muted-foreground">Peluang Mutasi (0-1)</label>
                        <Input
                          type="number"
                          step="0.01"
                          value={pet.Skill.MutationChance}
                          onChange={(e) => updatePetPassive(petId, { MutationChance: Number(e.target.value) || 0 })}
                          className="h-7 text-xs font-mono"
                        />
                      </div>
                    )}
                    {pet.Skill.ReduceSeconds !== undefined && (
                      <div>
                        <label className="text-[11px] text-muted-foreground">Potong Detik</label>
                        <Input
                          type="number"
                          value={pet.Skill.ReduceSeconds}
                          onChange={(e) => updatePetPassive(petId, { ReduceSeconds: Number(e.target.value) || 0 })}
                          className="h-7 text-xs font-mono"
                        />
                      </div>
                    )}
                    {pet.Skill.SpeedBoost !== undefined && (
                      <div>
                        <label className="text-[11px] text-muted-foreground">Speed Boost (0-2)</label>
                        <Input
                          type="number"
                          step="0.05"
                          value={pet.Skill.SpeedBoost}
                          onChange={(e) => updatePetPassive(petId, { SpeedBoost: Number(e.target.value) || 0 })}
                          className="h-7 text-xs font-mono"
                        />
                      </div>
                    )}
                  </div>
                  <Input
                    value={pet.Skill.Description}
                    onChange={(e) => updatePetPassive(petId, { Description: e.target.value })}
                    placeholder="Deskripsi pasif..."
                    className="h-7 text-xs"
                  />
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* 2. Combat Roles */}
      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold">2. Combat Roles Pet (Fighter / Mage / Archer)</h2>
          <p className="text-xs text-muted-foreground">Pengaturan jarak serang, interval serangan, pengurangan damage pemilik, & heal AoE.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {ROLES.map((roleId) => {
            const role = draft.combatRoles[roleId]
            if (!role) return null
            return (
              <div key={roleId} className="rounded-lg border border-border/80 bg-card/60 p-4 space-y-2.5 text-xs">
                <div className="font-semibold text-sm">{role.Name} ({roleId})</div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[11px] text-muted-foreground">Range (m)</label>
                    <Input
                      type="number"
                      step="0.5"
                      value={role.AttackRange}
                      onChange={(e) => updateRole(roleId, { AttackRange: Number(e.target.value) || 1 })}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-muted-foreground">Interval (d)</label>
                    <Input
                      type="number"
                      step="0.05"
                      value={role.BaseInterval}
                      onChange={(e) => updateRole(roleId, { BaseInterval: Number(e.target.value) || 0.2 })}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-muted-foreground">DMG Mult</label>
                    <Input
                      type="number"
                      step="0.02"
                      value={role.DamageMult}
                      onChange={(e) => updateRole(roleId, { DamageMult: Number(e.target.value) || 1 })}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                </div>

                {roleId === 'Fighter' && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] text-muted-foreground">Reduksi DMG Owner</label>
                      <Input
                        type="number"
                        step="0.02"
                        value={role.OwnerDamageReduction ?? 0.12}
                        onChange={(e) => updateRole(roleId, { OwnerDamageReduction: Number(e.target.value) || 0 })}
                        className="h-8 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-muted-foreground">Radius Taunt</label>
                      <Input
                        type="number"
                        value={role.TauntRadius ?? 18}
                        onChange={(e) => updateRole(roleId, { TauntRadius: Number(e.target.value) || 10 })}
                        className="h-8 text-xs font-mono"
                      />
                    </div>
                  </div>
                )}

                {roleId === 'Mage' && (
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="text-[11px] text-muted-foreground">AoE Radius</label>
                      <Input
                        type="number"
                        step="0.5"
                        value={role.SplashRadius ?? 9}
                        onChange={(e) => updateRole(roleId, { SplashRadius: Number(e.target.value) || 1 })}
                        className="h-8 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-muted-foreground">Heal Tiap (d)</label>
                      <Input
                        type="number"
                        step="0.5"
                        value={role.HealInterval ?? 6}
                        onChange={(e) => updateRole(roleId, { HealInterval: Number(e.target.value) || 1 })}
                        className="h-8 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-muted-foreground">Base Heal</label>
                      <Input
                        type="number"
                        value={role.BaseHeal ?? 7}
                        onChange={(e) => updateRole(roleId, { BaseHeal: Number(e.target.value) || 0 })}
                        className="h-8 text-xs font-mono"
                      />
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </section>

      {/* 3. 24 Species Skills */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">3. Semua 24 Skill Aktif Pet (`PetSkillDatabase`)</h2>
            <p className="text-xs text-muted-foreground">Mana cost, cooldown, multiplier ATK/INT, heal, lifesteal, crit buff, & efek kebun.</p>
          </div>
          <select
            value={skillFilterPet}
            onChange={(e) => setSkillFilterPet(e.target.value)}
            className="h-8 rounded-md border border-input bg-background px-3 text-xs"
          >
            <option value="ALL">Semua Spesies (24 Skill)</option>
            {PET_SPECIES_ORDER.map((id) => (
              <option key={id} value={id}>
                {draft.pets[id]?.Name || id}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {skillList.map((sk) => (
            <div key={sk.Id} className="rounded-lg border border-border/80 bg-card/60 p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="font-semibold">
                  [{sk.ShortTag}] {sk.Name}{' '}
                  <span className="text-[11px] font-normal text-muted-foreground">({draft.pets[sk.PetId]?.Name || sk.PetId})</span>
                </div>
                <select
                  value={sk.Kind}
                  onChange={(e) => updateSkill(sk.Id, { Kind: e.target.value })}
                  className="h-7 rounded border border-input bg-background px-2 text-[11px]"
                >
                  {SKILL_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-4 gap-2">
                <div>
                  <label className="text-[10px] text-muted-foreground">Mana</label>
                  <Input
                    type="number"
                    value={sk.ManaCost}
                    onChange={(e) => updateSkill(sk.Id, { ManaCost: Number(e.target.value) || 0 })}
                    className="h-7 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-muted-foreground">CD (d)</label>
                  <Input
                    type="number"
                    step="0.5"
                    value={sk.Cooldown}
                    onChange={(e) => updateSkill(sk.Id, { Cooldown: Number(e.target.value) || 0.5 })}
                    className="h-7 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-muted-foreground">ATK Mult</label>
                  <Input
                    type="number"
                    step="0.05"
                    value={sk.AtkMult ?? 0}
                    onChange={(e) => {
                      const v = Number(e.target.value)
                      updateSkill(sk.Id, { AtkMult: v > 0 ? v : undefined })
                    }}
                    className="h-7 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-muted-foreground">INT Mult</label>
                  <Input
                    type="number"
                    step="0.05"
                    value={sk.IntMult ?? 0}
                    onChange={(e) => {
                      const v = Number(e.target.value)
                      updateSkill(sk.Id, { IntMult: v > 0 ? v : undefined })
                    }}
                    className="h-7 text-xs font-mono"
                  />
                </div>
              </div>

              <Input
                value={sk.Description}
                onChange={(e) => updateSkill(sk.Id, { Description: e.target.value })}
                className="h-7 text-xs"
              />
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
