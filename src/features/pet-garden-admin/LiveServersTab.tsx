import * as React from 'react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import {
  Activity,
  CloudLightning,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Megaphone,
  RefreshCw,
  Send,
  Server,
  Swords,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react'
import {
  CROP_ORDER,
  EGG_ORDER,
  MUTATION_ORDER,
  PET_SPECIES_ORDER,
  petGardenApi,
  WEAPON_ORDER,
  type PetGardenCommandRecord,
  type PetGardenConfig,
  type PetGardenOnlinePlayer,
  type PetGardenServerInfo,
} from './types'

interface LiveServersTabProps {
  config: PetGardenConfig
  configVersion: number
  endpointUrl: string
  apiKeyMasked: string
  apiKeyFull: string
  servers: PetGardenServerInfo[]
  onlinePlayers: PetGardenOnlinePlayer[]
  commands: PetGardenCommandRecord[]
  onRefresh: () => Promise<void>
  onNotify: (type: 'success' | 'error', msg: string) => void
}

export function LiveServersTab({
  config,
  configVersion,
  endpointUrl,
  apiKeyMasked,
  apiKeyFull,
  servers,
  onlinePlayers,
  commands,
  onRefresh,
  onNotify,
}: LiveServersTabProps) {
  const [targetPlayer, setTargetPlayer] = React.useState('sibluudz')
  const [broadcastMsg, setBroadcastMsg] = React.useState('')
  const [broadcastStyle, setBroadcastStyle] = React.useState('Gold')
  const [weatherChoice, setWeatherChoice] = React.useState('MeteorShower')

  // Player actions state
  const [coinDelta, setCoinDelta] = React.useState('50000')
  const [fertDelta, setFertDelta] = React.useState('25')
  const [spawnPetId, setSpawnPetId] = React.useState('cosmic_dragon')
  const [spawnPetLvl, setSpawnPetLvl] = React.useState('50')
  const [spawnPetWeight, setSpawnPetWeight] = React.useState('14.5')
  const [spawnPetMut, setSpawnPetMut] = React.useState('Cosmic')

  const [giveCat, setGiveCat] = React.useState<'Seed' | 'Egg' | 'Gear' | 'Potion' | 'Weapon'>('Egg')
  const [giveItemId, setGiveItemId] = React.useState('mythic_egg')
  const [giveAmount, setGiveAmount] = React.useState('5')

  const [equipCapVal, setEquipCapVal] = React.useState('3')
  const [gardenCapVal, setGardenCapVal] = React.useState('6')
  const [plantSeedId, setPlantSeedId] = React.useState('dragon_pepper')
  const [mutatePlotType, setMutatePlotType] = React.useState('Cosmic')

  const [showKey, setShowKey] = React.useState(false)
  const [busy, setBusy] = React.useState(false)

  React.useEffect(() => {
    if (giveCat === 'Seed') setGiveItemId(CROP_ORDER[0])
    else if (giveCat === 'Egg') setGiveItemId('mythic_egg')
    else if (giveCat === 'Gear') setGiveItemId('mega_sprinkler')
    else if (giveCat === 'Potion') setGiveItemId('luck_potion')
    else setGiveItemId('astral_scythe')
  }, [giveCat])

  const sendCmd = async (
    targetType: 'global' | 'player',
    command: string,
    payload: Record<string, unknown> = {},
    label?: string
  ) => {
    if (targetType === 'player' && !targetPlayer.trim()) {
      onNotify('error', 'Pilih atau ketik Username / UserId player tujuan terlebih dahulu.')
      return
    }
    setBusy(true)
    try {
      await petGardenApi.sendCommand({
        targetType,
        targetPlayer: targetType === 'player' ? targetPlayer.trim() : '',
        command,
        payload,
      })
      onNotify('success', `Perintah "${label || command}" dikirim ke antrean server Roblox!`)
      await onRefresh()
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengirim perintah.')
    } finally {
      setBusy(false)
    }
  }

  const copyText = async (txt: string, label: string) => {
    try {
      await navigator.clipboard.writeText(txt)
      onNotify('success', `${label} disalin ke clipboard.`)
    } catch {
      onNotify('error', `Gagal menyalin ${label}.`)
    }
  }

  return (
    <div className="space-y-6">
      {/* 1. Active Servers & Online Players */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-5 rounded-lg border border-border/80 bg-card/60 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Server className="h-4 w-4 text-emerald-400" />
              Server Roblox Aktif ({servers.length})
            </h2>
            <span className="text-[11px] font-mono text-muted-foreground">Sync tiap 10d</span>
          </div>

          {servers.length === 0 ? (
            <div className="rounded-md border border-dashed border-border/70 p-6 text-center text-xs text-muted-foreground">
              Belum ada server Roblox yang sedang jalan. Saat game dimainkan di Roblox / Studio Play, server otomatis muncul di sini.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
              {servers.map((srv) => (
                <div key={srv.serverId} className="rounded-md border border-border/70 bg-background/50 p-3 text-xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-medium truncate">
                      {srv.isStudio ? '🛠 Studio Server' : `🌐 ${srv.serverId.slice(0, 14)}`}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-mono ${
                        srv.configVersion === configVersion
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      v{srv.configVersion} {srv.configVersion === configVersion ? 'Synced' : 'Updating'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                    <span>Pemain: <strong className="text-foreground">{srv.playerCount}</strong></span>
                    <span>Cuaca: <strong className="text-foreground">{srv.currentWeather}</strong></span>
                    <span>Boss HP: <strong className="text-foreground">{srv.bossHp}/{srv.bossMaxHp}</strong></span>
                    <span>Uptime: {Math.floor(srv.uptimeSec / 60)}m</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="xl:col-span-7 rounded-lg border border-border/80 bg-card/60 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Users className="h-4 w-4 text-sky-400" />
              Pemain Online ({onlinePlayers.length}) — Klik untuk Pilih Target
            </h2>
            <span className="text-xs text-muted-foreground">
              Target aktif: <strong className="text-foreground font-mono">{targetPlayer || '-'}</strong>
            </span>
          </div>

          {onlinePlayers.length === 0 ? (
            <div className="rounded-md border border-dashed border-border/70 p-6 text-center text-xs text-muted-foreground">
              Tidak ada pemain online saat ini. Anda tetap bisa mengetik Username (mis. <code className="font-mono">sibluudz</code>) atau UserId di panel bawah untuk antrean perintah.
            </div>
          ) : (
            <div className="overflow-x-auto max-h-64">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-border/70 text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">Player</th>
                    <th className="py-2 px-2 font-medium">Coin</th>
                    <th className="py-2 px-2 font-medium">Pets</th>
                    <th className="py-2 px-2 font-medium">Slot Eq/Gdn</th>
                    <th className="py-2 px-2 font-medium">Boss Kill</th>
                    <th className="py-2 pl-2 font-medium text-right">Pilih</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {onlinePlayers.map((p) => {
                    const selected =
                      targetPlayer.toLowerCase() === p.name.toLowerCase() || targetPlayer === String(p.userId)
                    return (
                      <tr
                        key={`${p.serverId}-${p.userId}`}
                        onClick={() => setTargetPlayer(p.name)}
                        className={`cursor-pointer transition-colors ${
                          selected ? 'bg-primary/10' : 'hover:bg-accent/40'
                        }`}
                      >
                        <td className="py-2 pr-3">
                          <div className="font-medium text-foreground">{p.displayName}</div>
                          <div className="text-[11px] font-mono text-muted-foreground">
                            @{p.name} · {p.userId}
                          </div>
                        </td>
                        <td className="py-2 px-2 font-mono">{p.coins.toLocaleString()}</td>
                        <td className="py-2 px-2 font-mono">{p.petCount}</td>
                        <td className="py-2 px-2 font-mono">
                          {p.maxEquipSlots} / {p.maxGardenSlots}
                        </td>
                        <td className="py-2 px-2 font-mono">{p.bossKills}</td>
                        <td className="py-2 pl-2 text-right">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                              selected ? 'bg-emerald-500/20 text-emerald-300' : 'bg-secondary text-secondary-foreground'
                            }`}
                          >
                            {selected ? 'Terpilih' : 'Pilih'}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* 2. Global Server Controls & Targeted Player Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Global Server Console */}
        <div className="rounded-lg border border-border/80 bg-card/60 p-4 space-y-4">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-amber-400" />
            Kontrol Global Semua Server (Broadcast, Cuaca, Toko & Boss)
          </h3>

          <div className="space-y-2">
            <label className="text-xs font-medium text-muted-foreground">Pengumuman Global ke Seluruh Server</label>
            <div className="flex flex-wrap sm:flex-nowrap gap-2">
              <Input
                placeholder="Tulis pengumuman event / pesan developer..."
                value={broadcastMsg}
                onChange={(e) => setBroadcastMsg(e.target.value)}
                className="h-8 text-xs"
              />
              <select
                value={broadcastStyle}
                onChange={(e) => setBroadcastStyle(e.target.value)}
                className="h-8 rounded-md border border-input bg-background px-2 text-xs"
              >
                <option value="Gold">Gold</option>
                <option value="Cosmic">Cosmic</option>
                <option value="Success">Success</option>
                <option value="Warning">Warning</option>
              </select>
              <Button
                size="sm"
                disabled={busy || !broadcastMsg.trim()}
                onClick={() => {
                  void sendCmd('global', 'Broadcast', { Message: broadcastMsg.trim(), Style: broadcastStyle }, 'Broadcast')
                  setBroadcastMsg('')
                }}
              >
                <Send className="h-3.5 w-3.5" />
                Kirim
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-muted-foreground">Ubah Cuaca Global & Restock Toko</label>
            <div className="flex flex-wrap gap-2">
              <select
                value={weatherChoice}
                onChange={(e) => setWeatherChoice(e.target.value)}
                className="h-8 rounded-md border border-input bg-background px-2.5 text-xs"
              >
                {config.weather.types.map((w) => (
                  <option key={w.Id} value={w.Id}>
                    {w.Name} (+{Math.round(w.GrowthBonus * 100)}% tumbuh)
                  </option>
                ))}
              </select>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => void sendCmd('global', 'SetWeather', { WeatherId: weatherChoice }, `Cuaca: ${weatherChoice}`)}
              >
                <CloudLightning className="h-3.5 w-3.5" />
                Set Cuaca
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => void sendCmd('global', 'ForceRestockShop', {}, 'Restock Penuh Toko 5m')}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Restock Toko Penuh
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-muted-foreground">Kontrol Arena Boss & Tunas Latihan</label>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void sendCmd('global', 'RespawnBoss')}>
                <Swords className="h-3.5 w-3.5" />
                Respawn Boss
              </Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void sendCmd('global', 'DamageBoss5k')}>
                -5.000 HP Boss
              </Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void sendCmd('global', 'OneShotBoss')}>
                One-Shot Boss
              </Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void sendCmd('global', 'SpawnTrainingMinions')}>
                +2 Tunas Latihan
              </Button>
            </div>
          </div>
        </div>

        {/* Target Player Console */}
        <div className="rounded-lg border border-border/80 bg-card/60 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-emerald-400" />
              Kontrol Player Spesifik (Kirim Pet, Item, Coin, Kapasitas)
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label className="text-[11px] text-muted-foreground">Target Username / UserId</label>
              <Input
                value={targetPlayer}
                onChange={(e) => setTargetPlayer(e.target.value)}
                placeholder="sibluudz atau 11404507375"
                className="h-8 text-xs font-mono"
              />
            </div>
            <div>
              <label className="text-[11px] text-muted-foreground">Tambah / Kurangi Coin</label>
              <div className="flex gap-1.5">
                <Input
                  type="number"
                  value={coinDelta}
                  onChange={(e) => setCoinDelta(e.target.value)}
                  className="h-8 text-xs font-mono"
                />
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() => void sendCmd('player', 'AddCoins', { Amount: Number(coinDelta) || 0 }, `Coin ${coinDelta}`)}
                >
                  Kirim
                </Button>
              </div>
            </div>
            <div>
              <label className="text-[11px] text-muted-foreground">Tambah Pupuk (Fertilizer)</label>
              <div className="flex gap-1.5">
                <Input
                  type="number"
                  value={fertDelta}
                  onChange={(e) => setFertDelta(e.target.value)}
                  className="h-8 text-xs font-mono"
                />
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    void sendCmd('player', 'AddFertilizer', { Amount: Number(fertDelta) || 0 }, `Pupuk +${fertDelta}`)
                  }
                >
                  +Pupuk
                </Button>
              </div>
            </div>
          </div>

          {/* Spawn Custom Pet */}
          <div className="rounded-md border border-border/70 bg-background/40 p-3 space-y-2">
            <div className="text-xs font-medium">Spawn Custom Pet ke Tas Player</div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <select
                value={spawnPetId}
                onChange={(e) => setSpawnPetId(e.target.value)}
                className="h-8 rounded-md border border-input bg-background px-2 text-xs col-span-2 sm:col-span-2"
              >
                {PET_SPECIES_ORDER.map((id) => (
                  <option key={id} value={id}>
                    {config.pets[id]?.Name || id} ({config.pets[id]?.Rarity})
                  </option>
                ))}
              </select>
              <Input
                type="number"
                min={1}
                max={50}
                value={spawnPetLvl}
                onChange={(e) => setSpawnPetLvl(e.target.value)}
                placeholder="Lv"
                title="Level (1-50)"
                className="h-8 text-xs font-mono"
              />
              <Input
                type="number"
                step="0.1"
                min={0.5}
                max={99.9}
                value={spawnPetWeight}
                onChange={(e) => setSpawnPetWeight(e.target.value)}
                placeholder="KG"
                title="Berat (kg)"
                className="h-8 text-xs font-mono"
              />
              <select
                value={spawnPetMut}
                onChange={(e) => setSpawnPetMut(e.target.value)}
                className="h-8 rounded-md border border-input bg-background px-2 text-xs"
              >
                {MUTATION_ORDER.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <Button
              size="sm"
              disabled={busy}
              onClick={() =>
                void sendCmd(
                  'player',
                  'SpawnCustomPet',
                  {
                    PetId: spawnPetId,
                    Level: Number(spawnPetLvl) || 1,
                    WeightKg: Number(spawnPetWeight) || 1.5,
                    Mutation: spawnPetMut,
                  },
                  `Spawn ${spawnPetId} (${spawnPetWeight}kg ${spawnPetMut})`
                )
              }
            >
              Kirim Pet ke Player
            </Button>
          </div>

          {/* Give Seed / Egg / Gear / Potion / Weapon */}
          <div className="rounded-md border border-border/70 bg-background/40 p-3 space-y-2">
            <div className="text-xs font-medium">Kirim Item / Telur / Bibit / Alat / Senjata</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <select
                value={giveCat}
                onChange={(e) => setGiveCat(e.target.value as typeof giveCat)}
                className="h-8 rounded-md border border-input bg-background px-2 text-xs"
              >
                <option value="Egg">Telur (Egg)</option>
                <option value="Seed">Bibit (Seed)</option>
                <option value="Gear">Alat (Gear)</option>
                <option value="Potion">Ramuan (Potion)</option>
                <option value="Weapon">Senjata (Weapon)</option>
              </select>
              <select
                value={giveItemId}
                onChange={(e) => setGiveItemId(e.target.value)}
                className="h-8 rounded-md border border-input bg-background px-2 text-xs col-span-1 sm:col-span-2"
              >
                {giveCat === 'Seed' &&
                  CROP_ORDER.map((id) => (
                    <option key={id} value={id}>
                      {config.crops.items[id]?.SeedName || id}
                    </option>
                  ))}
                {giveCat === 'Egg' &&
                  EGG_ORDER.map((id) => (
                    <option key={id} value={id}>
                      {config.eggs[id]?.Name || id}
                    </option>
                  ))}
                {giveCat === 'Gear' &&
                  Object.values(config.gears).map((g) => (
                    <option key={g.Id} value={g.Id}>
                      {g.Name}
                    </option>
                  ))}
                {giveCat === 'Potion' &&
                  Object.values(config.potions).map((p) => (
                    <option key={p.Id} value={p.Id}>
                      {p.Name}
                    </option>
                  ))}
                {giveCat === 'Weapon' &&
                  WEAPON_ORDER.map((id) => (
                    <option key={id} value={id}>
                      {config.weapons.items[id]?.Name || id}
                    </option>
                  ))}
              </select>
              {giveCat !== 'Weapon' ? (
                <Input
                  type="number"
                  min={1}
                  max={500}
                  value={giveAmount}
                  onChange={(e) => setGiveAmount(e.target.value)}
                  className="h-8 text-xs font-mono"
                />
              ) : (
                <div className="text-[11px] text-muted-foreground flex items-center px-2">Unlock + Equip</div>
              )}
            </div>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() =>
                void sendCmd(
                  'player',
                  'GiveItem',
                  { Category: giveCat, Id: giveItemId, Amount: Number(giveAmount) || 1 },
                  `Give ${giveCat}:${giveItemId}`
                )
              }
            >
              Kirim Item
            </Button>
          </div>

          {/* Capacities, Plot & Profile Presets */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground">Slot Equip:</span>
              <Input
                type="number"
                min={1}
                max={10}
                value={equipCapVal}
                onChange={(e) => setEquipCapVal(e.target.value)}
                className="h-7 w-16 text-xs font-mono"
              />
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => void sendCmd('player', 'SetEquipCap', { Slots: Number(equipCapVal) || 3 })}
              >
                Set Equip Cap
              </Button>
              <span className="text-xs text-muted-foreground ml-1">Slot Kebun:</span>
              <Input
                type="number"
                min={1}
                max={12}
                value={gardenCapVal}
                onChange={(e) => setGardenCapVal(e.target.value)}
                className="h-7 w-16 text-xs font-mono"
              />
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => void sendCmd('player', 'SetGardenCap', { Slots: Number(gardenCapVal) || 6 })}
              >
                Set Garden Cap
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <select
                value={plantSeedId}
                onChange={(e) => setPlantSeedId(e.target.value)}
                className="h-8 rounded-md border border-input bg-background px-2 text-xs"
              >
                {CROP_ORDER.map((id) => (
                  <option key={id} value={id}>
                    Tanam: {config.crops.items[id]?.CropName || id}
                  </option>
                ))}
              </select>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => void sendCmd('player', 'PlantAllPlot', { SeedId: plantSeedId })}
              >
                Tanam 6 Petak
              </Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void sendCmd('player', 'InstantGrowPlot')}>
                Matangkan Kebun
              </Button>
              <select
                value={mutatePlotType}
                onChange={(e) => setMutatePlotType(e.target.value)}
                className="h-8 rounded-md border border-input bg-background px-2 text-xs"
              >
                {MUTATION_ORDER.map((m) => (
                  <option key={m} value={m}>
                    Mutasi: {m}
                  </option>
                ))}
              </select>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => void sendCmd('player', 'MutatePlot', { Mutation: mutatePlotType })}
              >
                Set Mutasi Kebun
              </Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void sendCmd('player', 'HarvestAllPlot')}>
                Panen Semua
              </Button>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => void sendCmd('player', 'RestoreOwnerFull', {}, 'Full Unlock Semua Item & Pet Lv.50')}
              >
                Full Loadout (Semua Item & Pet Lv.50)
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => void sendCmd('player', 'SpawnAllTitanCosmicPets', {}, '+6 Titan Cosmic Pets')}
              >
                +6 Pet Cosmic 14.5kg
              </Button>
              <Button
                size="sm"
                variant="destructive"
                disabled={busy}
                onClick={() => {
                  if (window.confirm(`Reset profil ${targetPlayer} kembali ke pemain awal?`)) {
                    void sendCmd('player', 'ResetProfile', {}, 'Reset Profile')
                  }
                }}
              >
                Reset Profil ke Awal
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Command Log & API Connection Credentials */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 rounded-lg border border-border/80 bg-card/60 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Activity className="h-4 w-4 text-violet-400" />
              Riwayat Perintah Remote ({commands.length})
            </h3>
            {commands.length > 0 && (
              <Button
                size="sm"
                variant="ghost"
                onClick={async () => {
                  await petGardenApi.clearCommands()
                  await onRefresh()
                }}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Bersihkan Log
              </Button>
            )}
          </div>
          {commands.length === 0 ? (
            <p className="text-xs text-muted-foreground py-4 text-center">Belum ada riwayat perintah remote.</p>
          ) : (
            <div className="max-h-56 overflow-y-auto divide-y divide-border/50 text-xs">
              {commands.map((c) => (
                <div key={c.id} className="py-2 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-foreground">{c.command}</span>
                      <span className="text-[11px] text-muted-foreground">
                        {c.targetType === 'global' ? '🌐 Semua Server' : `👤 ${c.targetPlayer}`}
                      </span>
                    </div>
                    {c.resultMessage && <div className="text-[11px] text-muted-foreground truncate">{c.resultMessage}</div>}
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-mono shrink-0 ${
                      c.status === 'executed'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : c.status === 'failed' || c.status === 'expired'
                          ? 'bg-rose-500/15 text-rose-300'
                          : 'bg-amber-500/15 text-amber-300'
                    }`}
                  >
                    {c.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-lg border border-border/80 bg-card/60 p-4 space-y-3">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-amber-400" />
            Kredensial Koneksi Roblox (`LiveConfigService`)
          </h3>
          <p className="text-xs text-muted-foreground">
            Server Roblox terhubung ke endpoint ini menggunakan header rahasia <code className="font-mono">x-pet-garden-key</code> (disimpan khusus di <code className="font-mono">ServerScriptService</code>).
          </p>
          <div className="space-y-2 text-xs">
            <div>
              <span className="text-[11px] text-muted-foreground">Endpoint Base URL</span>
              <div className="flex gap-1.5 mt-0.5">
                <Input readOnly value={endpointUrl} className="h-8 text-xs font-mono" />
                <Button size="sm" variant="outline" onClick={() => void copyText(endpointUrl, 'Endpoint URL')}>
                  <Copy className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
            <div>
              <span className="text-[11px] text-muted-foreground">Secret Game API Key</span>
              <div className="flex gap-1.5 mt-0.5">
                <Input readOnly value={showKey ? apiKeyFull : apiKeyMasked} className="h-8 text-xs font-mono" />
                <Button size="sm" variant="outline" onClick={() => setShowKey((v) => !v)}>
                  {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </Button>
                <Button size="sm" variant="outline" onClick={() => void copyText(apiKeyFull, 'API Key')}>
                  <Copy className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
