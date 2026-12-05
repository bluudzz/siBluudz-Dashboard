import * as React from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Input } from '@/components/ui/Input'
import { Plus, RefreshCw, Trash2, Save, Radio } from 'lucide-react'
import { hubApi, type HubGameStatus } from './api'

interface GamesTabProps {
  games: HubGameStatus[]
  apiOk: boolean
  onRefresh: () => Promise<void>
  onNotify: (type: 'success' | 'error', message: string) => void
}

export function GamesTab({ games, apiOk, onRefresh, onNotify }: GamesTabProps) {
  const [name, setName] = React.useState('')
  const [status, setStatus] = React.useState<HubGameStatus['status']>('online')
  const [version, setVersion] = React.useState('')
  const [note, setNote] = React.useState('')
  const [saving, setSaving] = React.useState(false)
  const [syncing, setSyncing] = React.useState(false)
  const [edits, setEdits] = React.useState<Record<string, { version: string; note: string }>>({})

  React.useEffect(() => {
    const next: Record<string, { version: string; note: string }> = {}
    for (const g of games) {
      next[g.id] = { version: g.version || '', note: g.note || '' }
    }
    setEdits(next)
  }, [games])

  const handleAddGame = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    setSaving(true)
    try {
      const res = await hubApi.saveGame({
        name: name.trim(),
        status,
        version: version.trim(),
        note: note.trim(),
      })
      const syncInfo = res.discordSync?.skipped
        ? ' (mode lokal)'
        : ` & disinkronkan ke ${res.discordSync?.syncedGuilds || 0} server Discord.`
      onNotify('success', `Game "${name.trim()}" disimpan${syncInfo}`)
      setName('')
      setVersion('')
      setNote('')
      await onRefresh()
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan game.')
    } finally {
      setSaving(false)
    }
  }

  const handleQuickStatus = async (g: HubGameStatus, nextStatus: HubGameStatus['status']) => {
    setSaving(true)
    try {
      const edit = edits[g.id] || { version: g.version || '', note: g.note || '' }
      const res = await hubApi.saveGame({
        name: g.name,
        status: nextStatus,
        version: edit.version,
        note: edit.note,
      })
      const syncNote = res.discordSync?.skipped
        ? ''
        : ` (${res.discordSync?.syncedGuilds || 0} channel #status-server diperbarui)`
      onNotify('success', `Status ${g.name} diubah ke ${nextStatus.toUpperCase()}${syncNote}.`)
      await onRefresh()
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal update status game.')
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteGame = async (g: HubGameStatus) => {
    setSaving(true)
    try {
      await hubApi.deleteGame(g.id)
      onNotify('success', `Game "${g.name}" dihapus dari daftar status.`)
      await onRefresh()
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus game.')
    } finally {
      setSaving(false)
    }
  }

  const handleForceSync = async () => {
    setSyncing(true)
    try {
      const res = await hubApi.syncDiscordStatus()
      onNotify(
        'success',
        res.discordSync?.skipped
          ? 'Sinkronisasi Discord dilewati (mode lokal).'
          : `Embed #🟢・status-server berhasil diperbarui di ${res.discordSync?.syncedGuilds || 0} server.`
      )
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal sinkronisasi Discord.')
    } finally {
      setSyncing(false)
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      {/* Left 2 cols: Form + Game List */}
      <div className="lg:col-span-2 space-y-5">
        <Card>
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base">Tambah / Update Script Game</CardTitle>
              <CardDescription>
                Atur lingkaran 🟢 Online, 🔴 Offline, 🟡 Updating, atau 🔄 Auto Cek API
              </CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={handleForceSync} disabled={syncing}>
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              Sync Discord
            </Button>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAddGame} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nama Game (cth: Grow a Garden 3)"
                required
              />
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as HubGameStatus['status'])}
                className="h-9 rounded-lg border border-input bg-card px-2.5 text-sm text-foreground"
              >
                <option value="online">🟢 Online</option>
                <option value="offline">🔴 Offline</option>
                <option value="updating">🟡 Updating</option>
                <option value="auto">🔄 Auto (Cek API)</option>
              </select>
              <Input
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                placeholder="Versi (cth: v1.0.0)"
              />
              <div className="flex gap-2">
                <Input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Catatan (Coming Soon)"
                />
                <Button type="submit" disabled={saving} className="shrink-0">
                  <Plus className="h-4 w-4" />
                  Simpan
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-3">
          {games.map((g) => {
            const eff = g.status === 'auto' ? (apiOk ? 'online' : 'offline') : g.status
            const dotClass =
              eff === 'online' ? 'bg-emerald-500' : eff === 'updating' ? 'bg-amber-400' : 'bg-rose-500'
            const edit = edits[g.id] || { version: g.version || '', note: g.note || '' }

            return (
              <Card key={g.id}>
                <CardContent className="p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className={`h-3.5 w-3.5 rounded-full ${dotClass}`} />
                      <div>
                        <h4 className="text-sm font-semibold text-foreground">{g.name}</h4>
                        <p className="text-[11px] font-mono text-muted-foreground">ID: {g.id}</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: 'online', label: '🟢 Online' },
                          { id: 'updating', label: '🟡 Updating' },
                          { id: 'offline', label: '🔴 Offline' },
                          { id: 'auto', label: '🔄 Auto' },
                        ] as const
                      ).map((opt) => (
                        <Button
                          key={opt.id}
                          size="sm"
                          variant={g.status === opt.id ? 'default' : 'outline'}
                          disabled={saving}
                          onClick={() => handleQuickStatus(g, opt.id)}
                        >
                          {opt.label}
                        </Button>
                      ))}
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={saving}
                        onClick={() => handleDeleteGame(g)}
                        title="Hapus Game"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-border/60">
                    <Input
                      value={edit.version}
                      onChange={(e) =>
                        setEdits((prev) => ({ ...prev, [g.id]: { ...edit, version: e.target.value } }))
                      }
                      placeholder="Versi (cth: v1.5.14)"
                      className="sm:max-w-[160px]"
                    />
                    <Input
                      value={edit.note}
                      onChange={(e) =>
                        setEdits((prev) => ({ ...prev, [g.id]: { ...edit, note: e.target.value } }))
                      }
                      placeholder="Catatan singkat (cth: Coming Soon)"
                    />
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={saving}
                      onClick={() => handleQuickStatus(g, g.status)}
                    >
                      <Save className="h-3.5 w-3.5" />
                      Simpan Teks
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      </div>

      {/* Live Discord Embed Preview */}
      <Card className="h-fit">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-emerald-400" />
            <CardTitle className="text-base">Preview #🟢・status-server</CardTitle>
          </div>
          <CardDescription>Tampilan embed langsung di Discord member</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-xl border-l-4 border-l-emerald-500 border border-border bg-zinc-900/90 p-4 space-y-3 text-xs">
            <p className="font-bold text-sm text-white">📡 Live Script Status — siBluudz Hub</p>
            <div>
              <p className="font-semibold text-zinc-300 mb-1">🎮 Status Script Game</p>
              <div className="space-y-1 text-zinc-200">
                {games.map((g) => {
                  const eff = g.status === 'auto' ? (apiOk ? 'online' : 'offline') : g.status
                  const dot = eff === 'online' ? '🟢' : eff === 'updating' ? '🟡' : '🔴'
                  const meta = [g.version, g.note].filter(Boolean).join(' • ') || (eff === 'online' ? 'Online' : eff === 'updating' ? 'Updating' : 'Offline')
                  return (
                    <p key={g.id}>
                      • <span className="font-semibold text-white">{g.name}</span> {dot} —{' '}
                      <code className="rounded bg-zinc-800 px-1 py-0.5 text-[11px]">{meta}</code>
                    </p>
                  )
                })}
              </div>
            </div>
            <div className="pt-1 border-t border-zinc-800/80 text-[11px] text-zinc-400">
              Embed hanya menampilkan status aktif / nonaktif tiap script game.
            </div>
            <Badge variant="outline" className="text-[10px]">
              Auto-sync Discord setiap perubahan &amp; tiap 60 detik
            </Badge>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
