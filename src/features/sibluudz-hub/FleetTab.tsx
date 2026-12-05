import * as React from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Avatar } from '@/components/ui/Avatar'
import { Input } from '@/components/ui/Input'
import { Bot, PowerOff, Save, Sliders, ExternalLink, Copy, Sprout, Coins } from 'lucide-react'
import { formatWibDate, hubApi, type HubFleetResponse } from './api'

interface FleetTabProps {
  fleet: HubFleetResponse | null
  serverUrl: string
  onRefresh: () => Promise<void>
  onNotify: (type: 'success' | 'error', message: string) => void
}

const COMMON_BOOL_KEYS = [
  { key: 'autoHarvest', label: 'Auto Harvest' },
  { key: 'autoSell', label: 'Auto Sell Fruit' },
  { key: 'autoEclipse', label: 'Auto Eclipse Event' },
  { key: 'autoClaimMail', label: 'Auto Claim Mail' },
  { key: 'autoBuySeeds', label: 'Auto Buy Seeds' },
  { key: 'autoBuyGear', label: 'Auto Buy Gear' },
  { key: 'antiAfk', label: 'Anti AFK' },
]

export function FleetTab({ fleet, serverUrl, onRefresh, onNotify }: FleetTabProps) {
  const instances = fleet?.instances || []
  const licenses = fleet?.licenses || []

  const [selectedKey, setSelectedKey] = React.useState('')
  const [selectedUserId, setSelectedUserId] = React.useState('')
  const [configObj, setConfigObj] = React.useState<Record<string, unknown>>({})
  const [jsonMode, setJsonMode] = React.useState(false)
  const [rawJson, setRawJson] = React.useState('{}')
  const [loadingCfg, setLoadingCfg] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const [globalBusy, setGlobalBusy] = React.useState(false)

  React.useEffect(() => {
    if (!selectedKey) {
      if (instances.length > 0) {
        setSelectedKey(instances[0].key)
        setSelectedUserId(String(instances[0].userId || ''))
      } else if (licenses.length > 0) {
        setSelectedKey(licenses[0].key)
        setSelectedUserId('')
      }
    }
  }, [instances, licenses, selectedKey])

  const loadConfigForSelection = React.useCallback(async (key: string, userId?: string) => {
    if (!key) return
    setLoadingCfg(true)
    try {
      const res = await hubApi.getKeyConfig(key, userId || undefined)
      const cfg = res.config || {}
      setConfigObj(cfg)
      setRawJson(JSON.stringify(cfg, null, 2))
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memuat konfigurasi key.')
    } finally {
      setLoadingCfg(false)
    }
  }, [onNotify])

  React.useEffect(() => {
    if (selectedKey) {
      void loadConfigForSelection(selectedKey, selectedUserId)
    }
  }, [selectedKey, selectedUserId, loadConfigForSelection])

  const handleGlobalAction = async (
    action: 'emergency_stop' | 'all_harvest' | 'all_sell' | 'all_eclipse' | 'all_mail',
    value?: boolean
  ) => {
    setGlobalBusy(true)
    try {
      const res = await hubApi.globalFleetAction(action, value)
      onNotify('success', res.message || 'Aksi global berhasil diterapkan.')
      await onRefresh()
      if (selectedKey) await loadConfigForSelection(selectedKey, selectedUserId)
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menjalankan aksi global.')
    } finally {
      setGlobalBusy(false)
    }
  }

  const toggleBoolKey = (k: string) => {
    const next = { ...configObj, [k]: !Boolean(configObj[k]) }
    setConfigObj(next)
    setRawJson(JSON.stringify(next, null, 2))
  }

  const handleSaveConfig = async () => {
    if (!selectedKey) return
    let payloadCfg = configObj
    if (jsonMode) {
      try {
        const parsed = JSON.parse(rawJson)
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          onNotify('error', 'JSON konfigurasi harus berupa object { ... }.')
          return
        }
        payloadCfg = parsed
        setConfigObj(parsed)
      } catch {
        onNotify('error', 'Format JSON tidak valid.')
        return
      }
    }

    setSaving(true)
    try {
      await hubApi.saveKeyConfig(selectedKey, {
        userId: selectedUserId || undefined,
        applyToAll: !selectedUserId,
        config: payloadCfg,
      })
      onNotify('success', `Konfigurasi key ${selectedKey} disinkronkan (bot Roblox sync dalam <= 3 detik).`)
      await onRefresh()
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan konfigurasi.')
    } finally {
      setSaving(false)
    }
  }

  const extraBoolEntries = Object.entries(configObj).filter(
    ([k, v]) => typeof v === 'boolean' && !COMMON_BOOL_KEYS.some((c) => c.key === k)
  )

  return (
    <div className="space-y-5">
      {/* Global Fleet Actions */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Kontrol Massal Fleet (Semua Key Aktif)</CardTitle>
          <CardDescription>
            Kirim perintah langsung ke seluruh akun Roblox yang terhubung dengan key aktif
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button
            variant="destructive"
            size="sm"
            disabled={globalBusy}
            onClick={() => handleGlobalAction('emergency_stop', false)}
          >
            <PowerOff className="h-3.5 w-3.5" />
            Emergency Stop All
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={globalBusy}
            onClick={() => handleGlobalAction('all_harvest', true)}
          >
            <Sprout className="h-3.5 w-3.5 text-emerald-400" />
            All Harvest ON
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={globalBusy}
            onClick={() => handleGlobalAction('all_harvest', false)}
          >
            All Harvest OFF
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={globalBusy}
            onClick={() => handleGlobalAction('all_sell', true)}
          >
            <Coins className="h-3.5 w-3.5 text-amber-400" />
            All Sell ON
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={globalBusy}
            onClick={() => handleGlobalAction('all_sell', false)}
          >
            All Sell OFF
          </Button>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Online / Registered Roblox Instances */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Monitor Bot Roblox ({instances.length})</CardTitle>
            <CardDescription>Akun yang terdeteksi mengirim telemetry ke server</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 max-h-[540px] overflow-y-auto">
            {instances.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-8 text-center space-y-2">
                <Bot className="h-8 w-8 mx-auto text-muted-foreground/60" />
                <p className="text-sm font-medium text-foreground">Belum Ada Bot Roblox Aktif</p>
                <p className="text-xs text-muted-foreground">
                  Saat player menjalankan script di Roblox, status live, Sheckles &amp; kontrol fitur muncul otomatis di sini.
                </p>
              </div>
            ) : (
              instances.map((inst) => {
                const isSelected = selectedKey === inst.key && selectedUserId === String(inst.userId)
                return (
                  <div
                    key={`${inst.key}_${inst.userId}`}
                    className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
                      isSelected ? 'border-primary/60 bg-primary/5' : 'border-border/70 bg-accent/15'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar
                        src={inst.avatarUrl || undefined}
                        fallback={(inst.username || 'RB').slice(0, 2).toUpperCase()}
                        className="h-10 w-10 border border-border"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                              inst.isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-zinc-500'
                            }`}
                          />
                          <p className="text-sm font-semibold text-foreground truncate">@{inst.username}</p>
                        </div>
                        <p className="text-[11px] font-mono text-muted-foreground truncate">{inst.key}</p>
                        <p className="text-[11px] text-muted-foreground">
                          Sheckles: <span className="text-amber-400 font-semibold">{Number(inst.shekels || 0).toLocaleString('id-ID')}</span> · Ping:{' '}
                          {formatWibDate(inst.lastPing)}
                        </p>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant={isSelected ? 'default' : 'outline'}
                      onClick={() => {
                        setSelectedKey(inst.key)
                        setSelectedUserId(String(inst.userId || ''))
                      }}
                    >
                      <Sliders className="h-3.5 w-3.5" />
                      Kontrol
                    </Button>
                  </div>
                )
              })
            )}
          </CardContent>
        </Card>

        {/* Remote Script Config Inspector */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">Remote Script Config Inspector</CardTitle>
                <CardDescription>Ubah setelan aktif milik key tertentu langsung ke cloud</CardDescription>
              </div>
              <Button size="sm" variant="outline" onClick={() => setJsonMode((m) => !m)}>
                {jsonMode ? 'Mode Toggle' : 'Mode JSON'}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-muted-foreground">Pilih License Key</label>
                <select
                  value={selectedKey}
                  onChange={(e) => {
                    setSelectedKey(e.target.value)
                    setSelectedUserId('')
                  }}
                  className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-xs font-mono text-foreground"
                >
                  <option value="">-- Pilih Key --</option>
                  {licenses.map((l) => (
                    <option key={l.key} value={l.key}>
                      {l.key} (
                      {l.discordDisplayName || (l.discordUsername ? `@${l.discordUsername}` : null) || (l.robloxUsername ? `@${l.robloxUsername}` : l.tier)}
                      )
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-medium text-muted-foreground">Target Roblox UserId (Opsional)</label>
                <Input
                  value={selectedUserId}
                  onChange={(e) => setSelectedUserId(e.target.value)}
                  placeholder="Kosong = Semua bot di key ini"
                  className="text-xs font-mono"
                />
              </div>
            </div>

            {selectedKey && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-accent/20 px-3 py-2 text-xs">
                <span className="font-mono text-muted-foreground truncate">{selectedKey}</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(selectedKey).catch(() => {})
                      onNotify('success', `Key ${selectedKey} disalin.`)
                    }}
                    className="inline-flex items-center gap-1 text-primary hover:underline cursor-pointer"
                  >
                    <Copy className="h-3 w-3" />
                    Salin Key
                  </button>
                  <a
                    href={serverUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-emerald-400 hover:underline"
                  >
                    <ExternalLink className="h-3 w-3" />
                    Remote 8-Tab
                  </a>
                </div>
              </div>
            )}

            {loadingCfg ? (
              <p className="text-xs text-muted-foreground py-6 text-center">Memuat konfigurasi...</p>
            ) : !selectedKey ? (
              <p className="text-xs text-muted-foreground py-6 text-center">Pilih salah satu License Key di atas.</p>
            ) : jsonMode ? (
              <textarea
                value={rawJson}
                onChange={(e) => setRawJson(e.target.value)}
                rows={12}
                className="w-full rounded-xl border border-input bg-zinc-950 p-3 font-mono text-xs text-emerald-300 focus:outline-none focus:ring-2 focus:ring-ring"
              />
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {COMMON_BOOL_KEYS.map((item) => {
                    const active = Boolean(configObj[item.key])
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => toggleBoolKey(item.key)}
                        className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-xs font-medium transition-colors cursor-pointer ${
                          active
                            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                            : 'border-border bg-accent/20 text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        <span>{item.label}</span>
                        <Badge variant={active ? 'success' : 'secondary'} className="text-[10px]">
                          {active ? 'ON' : 'OFF'}
                        </Badge>
                      </button>
                    )
                  })}
                </div>

                {extraBoolEntries.length > 0 && (
                  <div className="pt-2 border-t border-border/60">
                    <p className="text-[11px] text-muted-foreground mb-2">
                      Parameter Tambahan di Cloud ({extraBoolEntries.length})
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto">
                      {extraBoolEntries.map(([k, v]) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => toggleBoolKey(k)}
                          className={`flex items-center justify-between rounded-lg border px-2.5 py-2 text-[11px] font-mono cursor-pointer ${
                            v
                              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                              : 'border-border bg-accent/15 text-muted-foreground'
                          }`}
                        >
                          <span className="truncate">{k}</span>
                          <span>{v ? 'ON' : 'OFF'}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end pt-2 border-t border-border/60">
              <Button disabled={!selectedKey || saving} onClick={handleSaveConfig}>
                <Save className="h-4 w-4" />
                {saving ? 'Menyimpan...' : 'Simpan & Push ke Bot'}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
