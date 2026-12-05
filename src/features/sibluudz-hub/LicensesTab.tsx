import * as React from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Input } from '@/components/ui/Input'
import { Avatar } from '@/components/ui/Avatar'
import {
  Copy,
  KeyRound,
  Plus,
  RotateCcw,
  Ban,
  CheckCircle2,
  Trash2,
  Clock,
  Search,
  ChevronDown,
  ChevronUp,
  UserX,
  History,
  MonitorSmartphone,
  X,
} from 'lucide-react'
import { formatWibDate, hubApi, type HubLicense } from './api'

interface LicensesTabProps {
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
  serverUrl: string
  onRefresh: () => Promise<void>
  onNotify: (type: 'success' | 'error', message: string) => void
}

export function LicensesTab({
  licenses,
  freeClaimedUsers,
  serverUrl,
  onRefresh,
  onNotify,
}: LicensesTabProps) {
  const [search, setSearch] = React.useState('')
  const [statusFilter, setStatusFilter] = React.useState<'all' | 'active' | 'expired' | 'banned'>('all')
  const [typeFilter, setTypeFilter] = React.useState<'all' | 'free' | 'vip'>('all')
  const [showCreateForm, setShowCreateForm] = React.useState(false)
  const [showFreeClaims, setShowFreeClaims] = React.useState(false)
  const [busyKey, setBusyKey] = React.useState<string | null>(null)

  // Generate form state
  const [tier, setTier] = React.useState('VIP')
  const [durationMode, setDurationMode] = React.useState<'lifetime' | 'days' | 'hours'>('days')
  const [durationValue, setDurationValue] = React.useState('30')
  const [count, setCount] = React.useState('1')
  const [discordId, setDiscordId] = React.useState('')
  const [note, setNote] = React.useState('')
  const [creating, setCreating] = React.useState(false)
  const [generatedKeys, setGeneratedKeys] = React.useState<string[]>([])

  // Extend modal state
  const [extendTarget, setExtendTarget] = React.useState<HubLicense | null>(null)
  const [extendHours, setExtendHours] = React.useState('720')
  const [extendLifetime, setExtendLifetime] = React.useState(false)
  const [extendTier, setExtendTier] = React.useState('')
  const [extendNote, setExtendNote] = React.useState('')

  // Delete confirm modal state
  const [deleteTarget, setDeleteTarget] = React.useState<HubLicense | null>(null)

  // HWID History modal state
  const [historyKey, setHistoryKey] = React.useState<string | null>(null)
  const historyTarget = React.useMemo(
    () => (historyKey ? licenses.find((l) => l.key === historyKey) || null : null),
    [historyKey, licenses]
  )

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text)
      onNotify('success', `${label} disalin ke clipboard.`)
    } catch {
      onNotify('error', 'Gagal menyalin ke clipboard.')
    }
  }

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault()
    setCreating(true)
    try {
      let durationHours: number | null = null
      const numDur = Number(durationValue)
      if (durationMode === 'days' && numDur > 0) durationHours = Math.round(numDur * 24)
      if (durationMode === 'hours' && numDur > 0) durationHours = Math.round(numDur)

      const res = await hubApi.createLicenses({
        tier: tier.trim() || 'VIP',
        durationHours,
        count: Math.max(1, Math.min(20, Number(count) || 1)),
        discordId: discordId.trim() || 'unassigned',
        note: note.trim(),
      })

      setGeneratedKeys(res.keys.map((k) => k.key))
      onNotify('success', `${res.keys.length} License Key berhasil dibuat.`)
      setDiscordId('')
      setNote('')
      await onRefresh()
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal membuat key.')
    } finally {
      setCreating(false)
    }
  }

  const handleAction = async (key: string, fn: () => Promise<unknown>, successMsg: string) => {
    setBusyKey(key)
    try {
      await fn()
      onNotify('success', successMsg)
      await onRefresh()
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Operasi gagal.')
    } finally {
      setBusyKey(null)
    }
  }

  const handleSaveExtend = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!extendTarget) return
    setBusyKey(extendTarget.key)
    try {
      await hubApi.extendLicense(extendTarget.key, {
        setLifetime: extendLifetime,
        addHours: extendLifetime ? null : Math.max(1, Number(extendHours) || 24),
        tier: extendTier.trim() || undefined,
        note: extendNote,
      })
      onNotify('success', `Key ${extendTarget.key} berhasil diperbarui.`)
      setExtendTarget(null)
      await onRefresh()
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memperpanjang key.')
    } finally {
      setBusyKey(null)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    const k = deleteTarget.key
    setBusyKey(k)
    try {
      await hubApi.deleteLicense(k)
      onNotify('success', `Key ${k} dihapus permanen.`)
      setDeleteTarget(null)
      await onRefresh()
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus key.')
    } finally {
      setBusyKey(null)
    }
  }

  const filteredLicenses = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    return licenses.filter((lic) => {
      if (statusFilter !== 'all' && lic.effectiveStatus !== statusFilter) return false
      const isFree = Boolean(lic.isFree || /^free\b/i.test(String(lic.tier || '')))
      if (typeFilter === 'free' && !isFree) return false
      if (typeFilter === 'vip' && isFree) return false
      if (!q) return true
      return (
        lic.key.toLowerCase().includes(q) ||
        String(lic.discordId || '').toLowerCase().includes(q) ||
        String(lic.discordDisplayName || '').toLowerCase().includes(q) ||
        String(lic.discordUsername || '').toLowerCase().includes(q) ||
        String(lic.hwid || '').toLowerCase().includes(q) ||
        String(lic.lastHwid || '').toLowerCase().includes(q) ||
        String(lic.robloxUsername || '').toLowerCase().includes(q) ||
        String(lic.tier || '').toLowerCase().includes(q) ||
        String(lic.note || '').toLowerCase().includes(q)
      )
    })
  }, [licenses, search, statusFilter, typeFilter])

  const freeClaimEntries = Object.entries(freeClaimedUsers)

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <Card>
        <CardContent className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari Key, Discord ID, Roblox username, tier..."
                className="pl-9"
              />
            </div>

            <div className="flex items-center gap-1 rounded-lg border border-border bg-accent/20 p-1">
              {(['all', 'active', 'expired', 'banned'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatusFilter(s)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize transition-colors cursor-pointer ${
                    statusFilter === s
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {s === 'all' ? 'Semua' : s}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 rounded-lg border border-border bg-accent/20 p-1">
              {(['all', 'vip', 'free'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium uppercase transition-colors cursor-pointer ${
                    typeFilter === t
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {t === 'all' ? 'All Tier' : t}
                </button>
              ))}
            </div>
          </div>

          <Button onClick={() => setShowCreateForm((v) => !v)}>
            <Plus className="h-4 w-4" />
            {showCreateForm ? 'Tutup Form' : 'Generate Key'}
          </Button>
        </CardContent>
      </Card>

      {/* Generate Key Drawer */}
      {showCreateForm && (
        <Card className="border-primary/40">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Generate License Key Baru</CardTitle>
            <CardDescription>
              Buat 1–20 key sekaligus untuk VIP / Trial / Buyer (langsung siap di-Redeem di Discord atau dipakai di Roblox)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleGenerate} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Nama Tier</label>
                <Input value={tier} onChange={(e) => setTier(e.target.value)} placeholder="VIP / VIP Lifetime / Trial" required />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Masa Aktif</label>
                <div className="flex gap-2">
                  <select
                    value={durationMode}
                    onChange={(e) => setDurationMode(e.target.value as 'lifetime' | 'days' | 'hours')}
                    className="h-9 rounded-lg border border-input bg-card px-2.5 text-sm text-foreground"
                  >
                    <option value="days">Hari</option>
                    <option value="hours">Jam</option>
                    <option value="lifetime">Lifetime</option>
                  </select>
                  {durationMode !== 'lifetime' && (
                    <Input
                      type="number"
                      min={1}
                      max={3650}
                      value={durationValue}
                      onChange={(e) => setDurationValue(e.target.value)}
                    />
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Jumlah Key (1–20)</label>
                <Input
                  type="number"
                  min={1}
                  max={20}
                  value={count}
                  onChange={(e) => setCount(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Discord User ID (Opsional)</label>
                <Input
                  value={discordId}
                  onChange={(e) => setDiscordId(e.target.value)}
                  placeholder="Kosongkan = Unassigned (Redeem)"
                />
              </div>

              <div className="space-y-1.5 md:col-span-2">
                <label className="text-xs font-medium text-muted-foreground">Catatan Admin (Opsional)</label>
                <Input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="cth: Buyer @user / Promo Desember"
                />
              </div>

              <div className="md:col-span-2 lg:col-span-3 flex items-center justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setShowCreateForm(false)}>
                  Batal
                </Button>
                <Button type="submit" disabled={creating}>
                  <KeyRound className="h-4 w-4" />
                  {creating ? 'Membuat...' : 'Buat License Key'}
                </Button>
              </div>
            </form>

            {generatedKeys.length > 0 && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-emerald-400">
                    {generatedKeys.length} Key Baru Berhasil Dibuat
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => copyText(generatedKeys.join('\n'), 'Semua key baru')}
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Copy Semua
                    </Button>
                    {generatedKeys.length === 1 && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          copyText(
                            `getgenv().Key = "${generatedKeys[0]}"\nloadstring(game:HttpGet("${serverUrl}/loader.lua"))()`,
                            'Script Loader'
                          )
                        }
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copy Loader
                      </Button>
                    )}
                  </div>
                </div>
                <pre className="text-xs font-mono text-foreground overflow-x-auto select-all">
                  {generatedKeys.join('\n')}
                </pre>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* License List */}
      <Card>
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base">Daftar License Key ({filteredLicenses.length})</CardTitle>
            <CardDescription>Mencakup key Free 30 Hari dari bot Discord maupun Key VIP Admin</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-y border-border bg-accent/25 text-muted-foreground uppercase text-[11px]">
              <tr>
                <th className="px-4 py-3">Discord / Roblox</th>
                <th className="px-4 py-3">Status &amp; Tier</th>
                <th className="px-4 py-3">License Key</th>
                <th className="px-4 py-3">HWID &amp; Masa Aktif</th>
                <th className="px-4 py-3 text-right">Aksi Admin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {filteredLicenses.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-muted-foreground">
                    Tidak ada license key yang cocok dengan filter.
                  </td>
                </tr>
              ) : (
                filteredLicenses.map((lic) => {
                  const isFree = Boolean(lic.isFree || /^free\b/i.test(String(lic.tier || '')))
                  const statusVariant =
                    lic.effectiveStatus === 'active'
                      ? 'success'
                      : lic.effectiveStatus === 'banned'
                        ? 'destructive'
                        : 'warning'
                  const isBusy = busyKey === lic.key

                  return (
                    <tr key={lic.key} className="hover:bg-accent/20 transition-colors">
                      <td className="px-4 py-3.5 align-middle">
                        {lic.discordId && lic.discordId !== 'unassigned' ? (
                          <div className="flex items-start gap-3">
                            <Avatar
                              src={lic.discordAvatarUrl || undefined}
                              fallback={(lic.discordDisplayName || lic.discordUsername || lic.discordId || 'DC')
                                .slice(0, 2)
                                .toUpperCase()}
                              className="h-9 w-9 border border-border shrink-0 mt-0.5"
                            />
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="font-semibold text-foreground truncate">
                                  {lic.discordDisplayName || lic.discordUsername || 'User Discord'}
                                </span>
                                {lic.discordUsername && (
                                  <span className="text-sky-400 text-[11px] truncate">@{lic.discordUsername}</span>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => copyText(String(lic.discordId), 'Discord ID')}
                                className="block font-mono text-[11px] text-muted-foreground hover:text-foreground cursor-pointer whitespace-nowrap"
                                title="Salin Discord ID"
                              >
                                ID: {lic.discordId}
                              </button>
                              <p className="text-[11px] text-muted-foreground whitespace-nowrap">
                                Roblox:{' '}
                                <span className="text-foreground">
                                  {lic.robloxUsername ? `@${lic.robloxUsername}` : 'Belum login'}
                                </span>
                              </p>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-0.5">
                            <p className="text-muted-foreground">Discord: Unassigned</p>
                            <p className="text-[11px] text-muted-foreground whitespace-nowrap">
                              Roblox:{' '}
                              <span className="text-foreground">
                                {lic.robloxUsername ? `@${lic.robloxUsername}` : 'Belum login'}
                              </span>
                            </p>
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 align-middle">
                        <div className="flex flex-col items-start gap-1.5">
                          <div className="flex items-center gap-1.5">
                            <Badge variant={statusVariant} className="uppercase text-[10px]">
                              {lic.effectiveStatus}
                            </Badge>
                            {lic.isOnline && (
                              <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-emerald-400 whitespace-nowrap">
                                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                                Online ({lic.onlineCount || 1})
                              </span>
                            )}
                          </div>
                          <Badge variant={isFree ? 'secondary' : 'default'} className="text-[10.5px] whitespace-nowrap">
                            {lic.tier || (isFree ? 'Free' : 'VIP')}
                          </Badge>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 align-middle">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5">
                            <code className="font-mono font-semibold text-foreground text-xs whitespace-nowrap">{lic.key}</code>
                            <button
                              type="button"
                              onClick={() => copyText(lic.key, 'Key')}
                              className="p-1 rounded hover:bg-accent text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
                              title="Salin Key"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          {lic.note && <p className="text-[11px] text-muted-foreground">{lic.note}</p>}
                          <button
                            type="button"
                            onClick={() =>
                              copyText(
                                `getgenv().Key = "${lic.key}"\nloadstring(game:HttpGet("${serverUrl}/loader.lua"))()`,
                                'Loader Lua'
                              )
                            }
                            className="block text-[11px] text-primary hover:underline cursor-pointer whitespace-nowrap"
                          >
                            Salin Loader Lua
                          </button>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 align-middle">
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-1.5 flex-nowrap whitespace-nowrap">
                            <Badge variant={lic.hwid ? 'outline' : 'secondary'} className="text-[10px]">
                              {lic.hwid ? 'HWID Terkunci' : 'HWID Kosong'}
                            </Badge>
                            <button
                              type="button"
                              onClick={() => setHistoryKey(lic.key)}
                              className="inline-flex items-center gap-1 rounded-full border border-border bg-accent/30 px-2 py-0.5 text-[10px] font-medium text-foreground hover:bg-accent transition-colors cursor-pointer"
                              title="Lihat riwayat HWID & perangkat"
                            >
                              <History className="h-3 w-3 text-sky-400" />
                              Riwayat ({lic.hwidResetCount || 0})
                            </button>
                          </div>
                          {(lic.hwid || lic.lastHwid) && (
                            <p className="font-mono text-[10.5px] text-muted-foreground truncate max-w-[190px]">
                              {lic.hwid ? `Active: ${lic.hwid}` : `Last: ${lic.lastHwid}`}
                            </p>
                          )}
                          <p className="text-[11px] text-muted-foreground whitespace-nowrap">{formatWibDate(lic.expiresAt)}</p>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 align-middle text-right">
                        <div className="inline-flex items-center justify-end gap-1.5 flex-nowrap">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isBusy}
                            className="h-7 px-2.5 text-[11px] gap-1"
                            onClick={() =>
                              handleAction(lic.key, () => hubApi.resetHwid(lic.key), `HWID ${lic.key} di-reset.`)
                            }
                            title="Reset HWID"
                          >
                            <RotateCcw className="h-3 w-3" />
                            HWID
                          </Button>

                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isBusy}
                            className="h-7 px-2.5 text-[11px] gap-1"
                            onClick={() => {
                              setExtendTarget(lic)
                              setExtendTier(lic.tier || 'VIP')
                              setExtendNote(lic.note || '')
                              setExtendLifetime(false)
                              setExtendHours('720')
                            }}
                            title="Perpanjang Masa Aktif"
                          >
                            <Clock className="h-3 w-3" />
                            Extend
                          </Button>

                          {lic.effectiveStatus === 'banned' ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={isBusy}
                              className="h-7 px-2.5 text-[11px] gap-1"
                              onClick={() =>
                                handleAction(lic.key, () => hubApi.unbanLicense(lic.key), `Key ${lic.key} di-unban.`)
                              }
                            >
                              <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                              Unban
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isBusy}
                              className="h-7 px-2.5 text-[11px] gap-1"
                              onClick={() =>
                                handleAction(lic.key, () => hubApi.banLicense(lic.key), `Key ${lic.key} di-banned.`)
                              }
                            >
                              <Ban className="h-3 w-3 text-amber-400" />
                              Ban
                            </Button>
                          )}

                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={isBusy}
                            className="h-7 w-7 p-0 shrink-0"
                            onClick={() => setDeleteTarget(lic)}
                            title="Hapus Key"
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Free Claim Quota History */}
      <Card>
        <CardHeader className="py-3.5 px-5 flex flex-row items-center justify-between cursor-pointer" onClick={() => setShowFreeClaims((v) => !v)}>
          <div>
            <CardTitle className="text-sm">Riwayat Klaim Free 1x per Akun Discord ({freeClaimEntries.length})</CardTitle>
            <CardDescription className="text-xs">
              Reset jatah jika Anda ingin mengizinkan user Discord tertentu mengklaim Free Key ulang
            </CardDescription>
          </div>
          {showFreeClaims ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
        </CardHeader>
        {showFreeClaims && (
          <CardContent className="pt-0">
            {freeClaimEntries.length === 0 ? (
              <p className="text-xs text-muted-foreground py-3">Belum ada akun yang memakai jatah Free Key.</p>
            ) : (
              <div className="divide-y divide-border/70 border border-border rounded-xl overflow-hidden">
                {freeClaimEntries.map(([uid, info]) => (
                  <div key={uid} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs bg-accent/15">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar
                        src={info.discordAvatarUrl || undefined}
                        fallback={(info.discordDisplayName || info.discordUsername || uid).slice(0, 2).toUpperCase()}
                        className="h-8 w-8 border border-border shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-foreground truncate">
                          {info.discordDisplayName || info.discordUsername || `Discord ${uid}`}{' '}
                          {info.discordUsername && (
                            <span className="font-normal text-sky-400">@{info.discordUsername}</span>
                          )}
                        </p>
                        <p className="text-[11px] text-muted-foreground font-mono truncate">
                          ID: {uid} · Key: {info.key} · Klaim: {formatWibDate(info.claimedAt)}
                        </p>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        handleAction(
                          uid,
                          () => hubApi.resetFreeClaim(uid),
                          `Jatah klaim Free untuk Discord ID ${uid} berhasil di-reset.`
                        )
                      }
                    >
                      <UserX className="h-3.5 w-3.5" />
                      Reset Jatah
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        )}
      </Card>

      {/* Extend Modal */}
      {extendTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-foreground">Perpanjang & Edit Key</h3>
              <button
                type="button"
                onClick={() => setExtendTarget(null)}
                className="p-1 rounded-lg text-muted-foreground hover:bg-accent cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs font-mono text-primary">{extendTarget.key}</p>
            <form onSubmit={handleSaveExtend} className="space-y-3">
              <div className="flex items-center gap-2">
                <input
                  id="chk-lifetime"
                  type="checkbox"
                  checked={extendLifetime}
                  onChange={(e) => setExtendLifetime(e.target.checked)}
                />
                <label htmlFor="chk-lifetime" className="text-xs font-medium text-foreground">
                  Set ke Lifetime (tanpa batas waktu)
                </label>
              </div>

              {!extendLifetime && (
                <div className="space-y-1.5">
                  <label className="text-xs text-muted-foreground">Tambah Durasi (Jam)</label>
                  <div className="flex gap-1.5 mb-1.5">
                    {[
                      { label: '+7 Hari', h: '168' },
                      { label: '+30 Hari', h: '720' },
                      { label: '+365 Hari', h: '8760' },
                    ].map((preset) => (
                      <Button
                        key={preset.h}
                        type="button"
                        size="sm"
                        variant={extendHours === preset.h ? 'default' : 'outline'}
                        onClick={() => setExtendHours(preset.h)}
                      >
                        {preset.label}
                      </Button>
                    ))}
                  </div>
                  <Input
                    type="number"
                    min={1}
                    value={extendHours}
                    onChange={(e) => setExtendHours(e.target.value)}
                  />
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Label Tier</label>
                <Input value={extendTier} onChange={(e) => setExtendTier(e.target.value)} />
              </div>

              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Catatan</label>
                <Input value={extendNote} onChange={(e) => setExtendNote(e.target.value)} />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setExtendTarget(null)}>
                  Batal
                </Button>
                <Button type="submit" disabled={busyKey === extendTarget.key}>
                  Simpan Perubahan
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirm Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4">
          <div className="w-full max-w-sm rounded-2xl border border-destructive/40 bg-card p-5 shadow-2xl space-y-4">
            <h3 className="text-base font-semibold text-foreground">Hapus License Key Permanen?</h3>
            <p className="text-xs text-muted-foreground">
              Key <code className="font-mono text-foreground">{deleteTarget.key}</code> beserta seluruh config dan telemetry-nya akan dihapus.
            </p>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)}>
                Batal
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={busyKey === deleteTarget.key}
                onClick={handleConfirmDelete}
              >
                Ya, Hapus Permanen
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Persistent HWID History Modal */}
      {historyTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
          <div className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
            <div className="flex items-start justify-between gap-3 border-b border-border p-5">
              <div>
                <div className="flex items-center gap-2">
                  <History className="h-4 w-4 text-sky-400" />
                  <h3 className="text-base font-semibold text-foreground">Riwayat HWID &amp; Reset Perangkat</h3>
                </div>
                <p className="text-xs font-mono text-primary mt-1">{historyTarget.key}</p>
                {historyTarget.discordId && historyTarget.discordId !== 'unassigned' && (
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {historyTarget.discordDisplayName || historyTarget.discordUsername || 'Discord User'}{' '}
                    {historyTarget.discordUsername ? `(@${historyTarget.discordUsername})` : ''} · ID:{' '}
                    {historyTarget.discordId}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setHistoryKey(null)}
                className="p-1.5 rounded-lg text-muted-foreground hover:bg-accent cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-5 overflow-y-auto text-xs">
              {/* Current / Last HWID Summary */}
              <div className="rounded-xl border border-border bg-accent/20 p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-foreground">Status Slot HWID Saat Ini</span>
                  <div className="flex items-center gap-2">
                    <Badge variant={historyTarget.hwid ? 'outline' : 'secondary'}>
                      {historyTarget.hwid ? 'Terkunci' : 'Kosong (Siap Bind Baru)'}
                    </Badge>
                    <Badge variant="default">Total Reset: {historyTarget.hwidResetCount || 0}x</Badge>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded-lg border border-border/60 bg-card/60 p-2.5">
                    <p className="text-muted-foreground mb-1">HWID Aktif</p>
                    <div className="flex items-center justify-between gap-2">
                      <code className="font-mono text-foreground break-all">
                        {historyTarget.hwid || 'Belum terikat'}
                      </code>
                      {historyTarget.hwid && (
                        <button
                          type="button"
                          onClick={() => copyText(historyTarget.hwid!, 'HWID Aktif')}
                          className="text-sky-400 hover:underline shrink-0 cursor-pointer"
                        >
                          Copy
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="rounded-lg border border-border/60 bg-card/60 p-2.5">
                    <p className="text-muted-foreground mb-1">HWID Terakhir Tersimpan</p>
                    <div className="flex items-center justify-between gap-2">
                      <code className="font-mono text-amber-300 break-all">
                        {historyTarget.lastHwid || 'Belum pernah digunakan'}
                      </code>
                      {historyTarget.lastHwid && (
                        <button
                          type="button"
                          onClick={() => copyText(historyTarget.lastHwid!, 'Last HWID')}
                          className="text-sky-400 hover:underline shrink-0 cursor-pointer"
                        >
                          Copy
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Known Devices History */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 font-semibold text-foreground">
                  <MonitorSmartphone className="h-4 w-4 text-emerald-400" />
                  <span>Semua Perangkat (HWID) Tercatat ({historyTarget.knownHwids?.length || 0})</span>
                </div>
                {!historyTarget.knownHwids || historyTarget.knownHwids.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border p-4 text-center text-muted-foreground">
                    Belum ada perangkat Roblox yang mengeksekusi key ini.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {historyTarget.knownHwids.map((dev, idx) => (
                      <div
                        key={`${dev.hwid}_${idx}`}
                        className="rounded-xl border border-border/70 bg-accent/15 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <code className="font-mono text-foreground break-all">{dev.hwid}</code>
                          <p className="text-[11px] text-muted-foreground">
                            Roblox: <span className="text-foreground">{dev.robloxUsername ? `@${dev.robloxUsername}` : '-'}</span>
                            {' · '}Pertama: {formatWibDate(dev.firstSeenAt)}
                            {' · '}Terakhir: {formatWibDate(dev.lastSeenAt)}
                          </p>
                        </div>
                        <Button size="sm" variant="outline" onClick={() => copyText(dev.hwid, 'HWID Perangkat')}>
                          <Copy className="h-3.5 w-3.5" />
                          Salin
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Reset Event Log */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 font-semibold text-foreground">
                  <RotateCcw className="h-4 w-4 text-amber-400" />
                  <span>Log Riwayat Reset HWID ({historyTarget.hwidResetHistory?.length || 0})</span>
                </div>
                {!historyTarget.hwidResetHistory || historyTarget.hwidResetHistory.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border p-4 text-center text-muted-foreground">
                    Belum ada riwayat reset HWID untuk key ini.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {historyTarget.hwidResetHistory.map((ev, idx) => (
                      <div
                        key={`${ev.resetAt}_${idx}`}
                        className="rounded-xl border border-border/70 bg-accent/15 p-3 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Badge variant="outline" className="text-[10px]">
                              {ev.resetBy}
                            </Badge>
                            <span className="font-medium text-foreground">
                              {ev.actorName || ev.actorId || 'System'}
                            </span>
                          </div>
                          <span className="text-[11px] text-muted-foreground">{formatWibDate(ev.resetAt)}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2 rounded-lg bg-card/70 border border-border/50 px-2.5 py-1.5">
                          <span className="text-[11px] text-muted-foreground shrink-0">HWID Sebelumnya:</span>
                          <code className="font-mono text-[11px] text-amber-300 break-all flex-1 text-right">
                            {ev.previousHwid || '(Slot masih kosong saat di-reset)'}
                          </code>
                          {ev.previousHwid && (
                            <button
                              type="button"
                              onClick={() => copyText(ev.previousHwid!, 'HWID Sebelumnya')}
                              className="text-[11px] text-sky-400 hover:underline shrink-0 cursor-pointer"
                            >
                              Copy
                            </button>
                          )}
                        </div>
                        {(ev.robloxUsername || ev.note) && (
                          <p className="text-[11px] text-muted-foreground">
                            {ev.robloxUsername ? `Roblox saat reset: @${ev.robloxUsername}` : ''}
                            {ev.robloxUsername && ev.note ? ' · ' : ''}
                            {ev.note ? `Catatan: ${ev.note}` : ''}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-border p-4 bg-card/90">
              <Button variant="outline" onClick={() => setHistoryKey(null)}>
                Tutup
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
