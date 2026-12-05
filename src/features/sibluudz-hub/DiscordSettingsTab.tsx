import * as React from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Input } from '@/components/ui/Input'
import { Shield, Megaphone, Settings2, Hash, Save, Send } from 'lucide-react'
import { hubApi, type HubGuildConfig, type HubSettings } from './api'

interface DiscordSettingsTabProps {
  guilds: Record<string, HubGuildConfig>
  discordTokenConfigured: boolean
  hubSettings: HubSettings | null
  onRefresh: () => Promise<void>
  onNotify: (type: 'success' | 'error', message: string) => void
}

const CHANNEL_LABELS: Record<string, string> = {
  verification: '#✅・verification',
  rules: '#📜・rules',
  announcements: '#📢・announcements',
  status: '#🟢・status-server',
  memberLog: '#🚪・member-in-out',
  getKey: '#📜・Panel-script',
  ticketSupport: '#🎫・ticket-support',
  general: '#💬・chat-umum',
  adminLogs: '#📋・admin-logs',
}

export function DiscordSettingsTab({
  guilds,
  discordTokenConfigured,
  hubSettings,
  onRefresh,
  onNotify,
}: DiscordSettingsTabProps) {
  const guildIds = Object.keys(guilds)
  const [guildId, setGuildId] = React.useState(guildIds[0] || '')
  const activeGuild = guildId ? guilds[guildId] : undefined

  // AutoMod state
  const [antiInvite, setAntiInvite] = React.useState(true)
  const [antiSpam, setAntiSpam] = React.useState(true)
  const [savingAutomod, setSavingAutomod] = React.useState(false)

  // Announcement state
  const [channelId, setChannelId] = React.useState('')
  const [annTitle, setAnnTitle] = React.useState('')
  const [annMessage, setAnnMessage] = React.useState('')
  const [annColor, setAnnColor] = React.useState('#0091FF')
  const [pingEveryone, setPingEveryone] = React.useState(false)
  const [sendingAnn, setSendingAnn] = React.useState(false)

  // Hub settings state
  const [freeDays, setFreeDays] = React.useState('30')
  const [freeTier, setFreeTier] = React.useState('Free 30 Hari (1 HWID)')
  const [webSessionHours, setWebSessionHours] = React.useState('48')
  const [singleClaim, setSingleClaim] = React.useState(true)
  const [maintenanceMode, setMaintenanceMode] = React.useState(false)
  const [maintenanceMessage, setMaintenanceMessage] = React.useState('')
  const [savingSettings, setSavingSettings] = React.useState(false)

  React.useEffect(() => {
    if (!guildId && guildIds.length > 0) {
      setGuildId(guildIds[0])
    }
  }, [guildId, guildIds])

  React.useEffect(() => {
    if (activeGuild) {
      setAntiInvite(activeGuild.automod?.antiInvite !== false)
      setAntiSpam(activeGuild.automod?.antiSpam !== false)
      if (!channelId && activeGuild.channels?.announcements) {
        setChannelId(activeGuild.channels.announcements)
      }
    }
  }, [activeGuild, channelId])

  React.useEffect(() => {
    if (hubSettings) {
      setFreeDays(String(Math.max(1, Math.round((hubSettings.freeKeyDurationHours || 720) / 24))))
      setFreeTier(hubSettings.freeKeyTier || 'Free 30 Hari (1 HWID)')
      setWebSessionHours(String(hubSettings.webSessionHours || 48))
      setSingleClaim(hubSettings.freeKeySingleClaim !== false)
      setMaintenanceMode(Boolean(hubSettings.maintenanceMode))
      setMaintenanceMessage(hubSettings.maintenanceMessage || '')
    }
  }, [hubSettings])

  const handleSaveAutomod = async () => {
    setSavingAutomod(true)
    try {
      await hubApi.saveAutomod({ guildId: guildId || undefined, antiInvite, antiSpam })
      onNotify('success', 'Pengaturan AutoMod Discord berhasil disimpan.')
      await onRefresh()
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan AutoMod.')
    } finally {
      setSavingAutomod(false)
    }
  }

  const handleSendAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!annTitle.trim() || !annMessage.trim()) return
    setSendingAnn(true)
    try {
      const res = await hubApi.sendAnnouncement({
        guildId: guildId || undefined,
        channelId: channelId.trim() || undefined,
        title: annTitle.trim(),
        message: annMessage.trim(),
        color: annColor,
        pingEveryone,
      })
      onNotify(
        'success',
        res.skipped
          ? 'Pengumuman disimulasikan (mode lokal tanpa pengiriman Discord).'
          : `Pengumuman terkirim ke channel ${res.channelId}!`
      )
      setAnnTitle('')
      setAnnMessage('')
      setPingEveryone(false)
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengirim pengumuman.')
    } finally {
      setSendingAnn(false)
    }
  }

  const handleSaveHubSettings = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingSettings(true)
    try {
      const hours = Math.max(24, Math.round((Number(freeDays) || 30) * 24))
      await hubApi.saveSettings({
        freeKeyDurationHours: hours,
        freeKeyTier: freeTier.trim() || `Free ${Math.round(hours / 24)} Hari (1 HWID)`,
        webSessionHours: Math.max(1, Math.min(720, Number(webSessionHours) || 48)),
        freeKeySingleClaim: singleClaim,
        maintenanceMode,
        maintenanceMessage: maintenanceMessage.trim(),
      })
      onNotify('success', 'Pengaturan sistem siBluudz Hub berhasil diperbarui.')
      await onRefresh()
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan pengaturan sistem.')
    } finally {
      setSavingSettings(false)
    }
  }

  const channelEntries = Object.entries(activeGuild?.channels || {})

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* Left Column: AutoMod + Announcement */}
      <div className="space-y-5">
        <Card>
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-emerald-400" />
              <div>
                <CardTitle className="text-base">AutoMod Bot Discord</CardTitle>
                <CardDescription>Proteksi otomatis 24/7 oleh siBluudz Hub#7712</CardDescription>
              </div>
            </div>
            <Badge variant={discordTokenConfigured ? 'success' : 'warning'}>
              {discordTokenConfigured ? 'Bot Token Siap' : 'Token Belum Set'}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-3">
            {guildIds.length > 1 && (
              <select
                value={guildId}
                onChange={(e) => setGuildId(e.target.value)}
                className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-xs font-mono text-foreground"
              >
                {guildIds.map((gid) => (
                  <option key={gid} value={gid}>
                    Server ID: {gid}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => setAntiInvite((v) => !v)}
              className="w-full flex items-center justify-between rounded-xl border border-border bg-accent/20 px-4 py-3 text-left cursor-pointer hover:bg-accent/35 transition-colors"
            >
              <div>
                <p className="text-sm font-medium text-foreground">Anti-Invite Discord</p>
                <p className="text-xs text-muted-foreground">Hapus otomatis link invite server Discord lain dari non-admin</p>
              </div>
              <Badge variant={antiInvite ? 'success' : 'secondary'}>{antiInvite ? 'Aktif' : 'Nonaktif'}</Badge>
            </button>

            <button
              type="button"
              onClick={() => setAntiSpam((v) => !v)}
              className="w-full flex items-center justify-between rounded-xl border border-border bg-accent/20 px-4 py-3 text-left cursor-pointer hover:bg-accent/35 transition-colors"
            >
              <div>
                <p className="text-sm font-medium text-foreground">Anti-Spam Flood</p>
                <p className="text-xs text-muted-foreground">Timeout otomatis 60 detik jika member spam 5 pesan dalam 5 detik</p>
              </div>
              <Badge variant={antiSpam ? 'success' : 'secondary'}>{antiSpam ? 'Aktif' : 'Nonaktif'}</Badge>
            </button>

            <div className="flex justify-end pt-1">
              <Button size="sm" onClick={handleSaveAutomod} disabled={savingAutomod || guildIds.length === 0}>
                <Save className="h-3.5 w-3.5" />
                {savingAutomod ? 'Menyimpan...' : 'Simpan AutoMod'}
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-sky-400" />
              <div>
                <CardTitle className="text-base">Kirim Pengumuman ke Discord</CardTitle>
                <CardDescription>Posting embed resmi ke channel #📢・announcements langsung dari web</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSendAnnouncement} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Channel Target</label>
                  <select
                    value={channelId}
                    onChange={(e) => setChannelId(e.target.value)}
                    className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-xs text-foreground"
                  >
                    {channelEntries.length === 0 && <option value="">Belum ada channel terdaftar</option>}
                    {channelEntries.map(([key, id]) => (
                      <option key={key} value={id}>
                        {CHANNEL_LABELS[key] || key} ({id})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Warna Embed</label>
                  <select
                    value={annColor}
                    onChange={(e) => setAnnColor(e.target.value)}
                    className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-xs text-foreground"
                  >
                    <option value="#0091FF">Biru Resmi (#0091FF)</option>
                    <option value="#10B981">Hijau Update (#10B981)</option>
                    <option value="#F59E0B">Kuning Peringatan (#F59E0B)</option>
                    <option value="#EF4444">Merah Penting (#EF4444)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Judul Pengumuman</label>
                <Input
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  placeholder="cth: Update siBluudz Hub v1.5.15 Live!"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Isi Pesan (mendukung Markdown Discord)</label>
                <textarea
                  rows={4}
                  value={annMessage}
                  onChange={(e) => setAnnMessage(e.target.value)}
                  placeholder="Tulis rincian update atau informasi member di sini..."
                  required
                  className="w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pingEveryone}
                    onChange={(e) => setPingEveryone(e.target.checked)}
                  />
                  Tag @everyone saat mengirim
                </label>

                <Button type="submit" disabled={sendingAnn || channelEntries.length === 0}>
                  <Send className="h-3.5 w-3.5" />
                  {sendingAnn ? 'Mengirim...' : 'Kirim Pengumuman'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Right Column: Hub System Settings + Channel Map */}
      <div className="space-y-5">
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Settings2 className="h-4 w-4 text-amber-400" />
              <div>
                <CardTitle className="text-base">Pengaturan Aturan Hub &amp; Script</CardTitle>
                <CardDescription>Mengatur kebijakan Free Key Discord, masa sesi web, dan mode maintenance</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveHubSettings} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Durasi Free Key Default (Hari)</label>
                  <Input
                    type="number"
                    min={1}
                    max={365}
                    value={freeDays}
                    onChange={(e) => setFreeDays(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Masa Berlaku Sesi Web (Jam)</label>
                  <Input
                    type="number"
                    min={1}
                    max={720}
                    value={webSessionHours}
                    onChange={(e) => setWebSessionHours(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Nama Label Tier Free Key</label>
                <Input value={freeTier} onChange={(e) => setFreeTier(e.target.value)} />
              </div>

              <button
                type="button"
                onClick={() => setSingleClaim((v) => !v)}
                className="w-full flex items-center justify-between rounded-xl border border-border bg-accent/20 px-4 py-3 text-left cursor-pointer"
              >
                <div>
                  <p className="text-sm font-medium text-foreground">Klaim Free Key 1x Seumur Hidup</p>
                  <p className="text-xs text-muted-foreground">1 akun Discord hanya boleh klaim Free Key 1 kali</p>
                </div>
                <Badge variant={singleClaim ? 'success' : 'secondary'}>{singleClaim ? 'Wajib 1x' : 'Bebas'}</Badge>
              </button>

              <button
                type="button"
                onClick={() => setMaintenanceMode((v) => !v)}
                className={`w-full flex items-center justify-between rounded-xl border px-4 py-3 text-left cursor-pointer ${
                  maintenanceMode ? 'border-rose-500/40 bg-rose-500/10' : 'border-border bg-accent/20'
                }`}
              >
                <div>
                  <p className="text-sm font-medium text-foreground">Mode Maintenance Script</p>
                  <p className="text-xs text-muted-foreground">Tahan pengiriman payload loader sementara saat update</p>
                </div>
                <Badge variant={maintenanceMode ? 'destructive' : 'secondary'}>
                  {maintenanceMode ? 'ON' : 'OFF'}
                </Badge>
              </button>

              {maintenanceMode && (
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Pesan Maintenance ke Executor Player</label>
                  <Input
                    value={maintenanceMessage}
                    onChange={(e) => setMaintenanceMessage(e.target.value)}
                    placeholder="Server sedang update..."
                  />
                </div>
              )}

              <div className="flex justify-end">
                <Button type="submit" disabled={savingSettings}>
                  <Save className="h-4 w-4" />
                  {savingSettings ? 'Menyimpan...' : 'Simpan Pengaturan Hub'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Hash className="h-4 w-4 text-indigo-400" />
              <div>
                <CardTitle className="text-base">Peta Channel Discord Terdaftar</CardTitle>
                <CardDescription>Guild ID: {guildId || 'Belum tersedia'}</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {channelEntries.length === 0 ? (
              <p className="text-xs text-muted-foreground py-3">Belum ada guild configuration yang tersimpan.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {channelEntries.map(([key, id]) => (
                  <div key={key} className="flex items-center justify-between rounded-lg border border-border/70 bg-accent/15 px-3 py-2">
                    <span className="font-medium text-foreground truncate">{CHANNEL_LABELS[key] || key}</span>
                    <code className="font-mono text-[11px] text-muted-foreground">{id}</code>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
