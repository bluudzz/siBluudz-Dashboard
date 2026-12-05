import * as React from 'react'
import {
  Edit2,
  Image as ImageIcon,
  Key,
  LogOut,
  Plus,
  Power,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { cn } from '@/lib/utils'
import type { RelightAdminUser, RelightUserFilter } from './types'

interface RelightUsersTabProps {
  users: RelightAdminUser[]
  loading: boolean
  defaultDailyLimit: number
  onRefresh: () => Promise<void>
  onNotify: (type: 'success' | 'error', message: string) => void
}

export function RelightUsersTab({
  users,
  loading,
  defaultDailyLimit,
  onRefresh,
  onNotify,
}: RelightUsersTabProps) {
  const [searchQuery, setSearchQuery] = React.useState('')
  const [userFilter, setUserFilter] = React.useState<RelightUserFilter>('all')
  const [busyUserAction, setBusyUserAction] = React.useState<string | null>(null)

  const [createOpen, setCreateOpen] = React.useState(false)
  const [createForm, setCreateForm] = React.useState({
    name: '',
    username: '',
    email: '',
    password: '',
    dailyLimit: String(defaultDailyLimit || 10),
    note: '',
  })
  const [createBusy, setCreateBusy] = React.useState(false)
  const [createError, setCreateError] = React.useState('')

  const [editingUser, setEditingUser] = React.useState<RelightAdminUser | null>(null)
  const [editForm, setEditForm] = React.useState({
    name: '',
    username: '',
    email: '',
    dailyLimit: '10',
    note: '',
  })
  const [editBusy, setEditBusy] = React.useState(false)
  const [editError, setEditError] = React.useState('')

  const [resetUser, setResetUser] = React.useState<RelightAdminUser | null>(null)
  const [resetPassword, setResetPassword] = React.useState('')
  const [resetBusy, setResetBusy] = React.useState(false)
  const [resetFeedback, setResetFeedback] = React.useState('')
  const [resetFeedbackIsError, setResetFeedbackIsError] = React.useState(false)
  const resetTimerRef = React.useRef<number | null>(null)

  const clearResetTimer = React.useCallback(() => {
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current)
      resetTimerRef.current = null
    }
  }, [])

  const closeResetModal = React.useCallback(() => {
    clearResetTimer()
    setResetUser(null)
    setResetPassword('')
    setResetFeedback('')
    setResetFeedbackIsError(false)
  }, [clearResetTimer])

  React.useEffect(() => clearResetTimer, [clearResetTimer])

  React.useEffect(() => {
    if (!createOpen && !editingUser && !resetUser) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (resetUser) closeResetModal()
      else if (editingUser) setEditingUser(null)
      else if (createOpen) setCreateOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [createOpen, editingUser, resetUser, closeResetModal])

  const openCreateModal = () => {
    setCreateError('')
    setCreateForm({
      name: '',
      username: '',
      email: '',
      password: '',
      dailyLimit: String(defaultDailyLimit ?? 10),
      note: '',
    })
    setCreateOpen(true)
  }

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault()
    setCreateBusy(true)
    setCreateError('')
    try {
      const res = await fetch('/api/admin/relight/users', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: createForm.name.trim(),
          username: createForm.username.trim(),
          email: createForm.email.trim(),
          password: createForm.password,
          dailyLimit: Math.max(0, Number.parseInt(createForm.dailyLimit, 10) || 0),
          note: createForm.note.trim(),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'Gagal membuat user Relight.')
      const createdUsername = data?.user?.username || createForm.username.trim()
      setCreateOpen(false)
      setCreateForm({
        name: '',
        username: '',
        email: '',
        password: '',
        dailyLimit: String(defaultDailyLimit ?? 10),
        note: '',
      })
      onNotify('success', `Akun @${createdUsername} berhasil dibuat.`)
      await onRefresh()
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Gagal membuat user.')
    } finally {
      setCreateBusy(false)
    }
  }

  const handleTopupQuota = async (target: RelightAdminUser, amount: number, unlimited = false) => {
    setBusyUserAction(`${target.id}:topup`)
    try {
      const res = await fetch(`/api/admin/relight/users/${target.id}/topup`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(unlimited ? { unlimited: true } : { amount }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'Gagal menambah kuota user.')
      onNotify(
        'success',
        unlimited
          ? `Kuota @${target.username} diatur menjadi Unlimited.`
          : `Kuota @${target.username} berhasil ditambah +${amount} foto.`
      )
      await onRefresh()
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menambah kuota user.')
    } finally {
      setBusyUserAction(null)
    }
  }

  const handleToggleActive = async (target: RelightAdminUser) => {
    setBusyUserAction(`${target.id}:active`)
    try {
      const res = await fetch(`/api/admin/relight/users/${target.id}`, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !target.isActive }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'Gagal mengubah status user.')
      onNotify(
        'success',
        !target.isActive ? `Akun @${target.username} diaktifkan.` : `Akun @${target.username} dinonaktifkan.`
      )
      await onRefresh()
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengubah status user.')
    } finally {
      setBusyUserAction(null)
    }
  }

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingUser) return
    setEditBusy(true)
    setEditError('')
    try {
      const res = await fetch(`/api/admin/relight/users/${editingUser.id}`, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editForm.name.trim(),
          username: editForm.username.trim(),
          email: editForm.email.trim(),
          dailyLimit: Math.max(0, Number.parseInt(editForm.dailyLimit, 10) || 0),
          note: editForm.note.trim(),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'Gagal memperbarui user Relight.')
      const updatedUsername = editForm.username.trim()
      setEditingUser(null)
      onNotify('success', `Data akun @${updatedUsername} berhasil diperbarui.`)
      await onRefresh()
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Gagal menyimpan perubahan.')
    } finally {
      setEditBusy(false)
    }
  }

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!resetUser) return
    setResetBusy(true)
    setResetFeedback('')
    setResetFeedbackIsError(false)
    clearResetTimer()
    try {
      const res = await fetch(`/api/admin/relight/users/${resetUser.id}/reset-password`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: resetPassword }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'Gagal mereset kata sandi.')
      setResetFeedback(data?.message || 'Kata sandi diperbarui.')
      setResetFeedbackIsError(false)
      setResetPassword('')
      resetTimerRef.current = window.setTimeout(() => {
        closeResetModal()
      }, 1100)
      await onRefresh()
    } catch (err) {
      setResetFeedback(err instanceof Error ? err.message : 'Gagal mereset kata sandi.')
      setResetFeedbackIsError(true)
    } finally {
      setResetBusy(false)
    }
  }

  const handleResetUsage = async (target: RelightAdminUser) => {
    if (!window.confirm(`Reset hitungan pemakaian "@${target.username}" menjadi 0 agar saldo kembali penuh (${target.dailyLimit})?`)) return
    setBusyUserAction(`${target.id}:reset-usage`)
    try {
      const res = await fetch(`/api/admin/relight/users/${target.id}/reset-usage`, {
        method: 'POST',
        credentials: 'same-origin',
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'Gagal mereset pemakaian kuota.')
      onNotify('success', `Hitungan pemakaian @${target.username} telah direset ke 0.`)
      await onRefresh()
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mereset pemakaian kuota.')
    } finally {
      setBusyUserAction(null)
    }
  }

  const handleRevokeSessions = async (target: RelightAdminUser) => {
    if (!window.confirm(`Keluarkan seluruh sesi login aktif untuk "@${target.username}"?`)) return
    setBusyUserAction(`${target.id}:revoke`)
    try {
      const res = await fetch(`/api/admin/relight/users/${target.id}/revoke-sessions`, {
        method: 'POST',
        credentials: 'same-origin',
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'Gagal mencabut sesi login.')
      onNotify('success', `Seluruh sesi login @${target.username} berhasil dikeluarkan.`)
      await onRefresh()
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mencabut sesi login.')
    } finally {
      setBusyUserAction(null)
    }
  }

  const handleClearUserHistory = async (target: RelightAdminUser) => {
    if (!window.confirm(`Hapus semua foto riwayat tersimpan milik "@${target.username}"? (Saldo kuota tidak akan berubah)`)) return
    setBusyUserAction(`${target.id}:clear-history`)
    try {
      const res = await fetch(`/api/admin/relight/users/${target.id}/history`, {
        method: 'DELETE',
        credentials: 'same-origin',
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'Gagal membersihkan riwayat foto.')
      onNotify('success', `Riwayat foto milik @${target.username} berhasil dibersihkan.`)
      await onRefresh()
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal membersihkan riwayat foto.')
    } finally {
      setBusyUserAction(null)
    }
  }

  const handleDeleteUser = async (target: RelightAdminUser) => {
    if (!window.confirm(`Hapus permanen user Relight "@${target.username}" beserta foto riwayat dan catatan pemakaiannya?`)) return
    setBusyUserAction(`${target.id}:delete`)
    try {
      const res = await fetch(`/api/admin/relight/users/${target.id}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data?.error || 'Gagal menghapus user Relight.')
      }
      onNotify('success', `Akun @${target.username} telah dihapus permanen.`)
      await onRefresh()
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghapus user.')
    } finally {
      setBusyUserAction(null)
    }
  }

  const activeUsersCount = users.filter((u) => u.isActive).length
  const depletedUsersCount = users.filter((u) => u.isActive && u.dailyLimit < 9999 && u.remaining <= 0).length

  const filteredUsers = users.filter((u) => {
    if (userFilter === 'active' && !u.isActive) return false
    if (userFilter === 'inactive' && u.isActive) return false
    if (userFilter === 'depleted' && (u.remaining > 0 || u.dailyLimit >= 9999)) return false

    const q = searchQuery.trim().toLowerCase()
    if (!q) return true
    return (
      u.username.toLowerCase().includes(q) ||
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.note.toLowerCase().includes(q)
    )
  })

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="rounded-lg border border-border/80 bg-card/60 p-4 space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Daftar Akun Pengguna Relight</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Tambah akun baru, top-up kuota instan, cabut sesi login, atau bersihkan arsip riwayat per pengguna.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative flex-1 sm:flex-initial">
              <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama, @username, catatan..."
                className="pl-8 h-9 w-full sm:w-64"
              />
            </div>
            <Button type="button" size="sm" className="h-9" onClick={openCreateModal}>
              <Plus className="h-4 w-4 mr-1.5" />
              Tambah User Relight
            </Button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-border/60">
          {(
            [
              { id: 'all', label: `Semua (${users.length})` },
              { id: 'active', label: `Aktif (${activeUsersCount})` },
              { id: 'depleted', label: `Kuota Habis (${depletedUsersCount})` },
              { id: 'inactive', label: `Nonaktif (${users.length - activeUsersCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setUserFilter(tab.id)}
              className={cn(
                'rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                userFilter === tab.id
                  ? 'bg-secondary text-secondary-foreground font-semibold'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Ruled Account Ledger */}
      <section className="rounded-lg border border-border/80 bg-card/60 overflow-hidden divide-y divide-border/60">
        {loading && users.length === 0 ? (
          <p className="text-sm text-muted-foreground py-8 text-center">Memuat daftar akun Relight...</p>
        ) : filteredUsers.length === 0 ? (
          <p className="text-sm text-muted-foreground py-8 px-4 text-center">
            {users.length === 0
              ? 'Belum ada akun Relight Studio. Klik "Tambah User Relight" untuk membuat akses pertama.'
              : 'Tidak ada akun yang cocok dengan filter saat ini.'}
          </p>
        ) : (
          filteredUsers.map((u) => {
            const isUnlimited = u.dailyLimit >= 9999
            const ratio = isUnlimited || u.dailyLimit <= 0
              ? 0
              : Math.min(100, Math.round((u.usageTotal / u.dailyLimit) * 100))

            return (
              <div key={u.id} className="p-4 space-y-3 hover:bg-muted/15 transition-colors">
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                    <span className="font-semibold text-sm text-foreground">{u.name || u.username}</span>
                    <code className="rounded bg-muted px-1.5 py-0.5 text-xs font-mono">@{u.username}</code>
                    <Badge variant={u.isActive ? 'default' : 'secondary'}>
                      {u.isActive ? 'Aktif' : 'Nonaktif'}
                    </Badge>
                    <Badge
                      variant="outline"
                      className={cn(
                        'tabular-nums',
                        !isUnlimited && u.remaining <= 0 && 'border-rose-500/40 text-rose-500'
                      )}
                    >
                      Sisa: {isUnlimited ? 'Unlimited' : `${u.remaining}/${u.dailyLimit}`}
                    </Badge>
                  </div>

                  {/* Quick Top-Up Strip */}
                  <div className="flex items-center gap-1 flex-wrap shrink-0">
                    <span className="text-[11px] font-medium text-muted-foreground mr-1">Top-up:</span>
                    {[5, 10, 25].map((amt) => (
                      <Button
                        key={amt}
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-xs tabular-nums"
                        disabled={Boolean(busyUserAction)}
                        onClick={() => void handleTopupQuota(u, amt, false)}
                      >
                        +{amt}
                      </Button>
                    ))}
                    {!isUnlimited && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-xs"
                        disabled={Boolean(busyUserAction)}
                        onClick={() => void handleTopupQuota(u, 0, true)}
                      >
                        Unlimited
                      </Button>
                    )}
                  </div>
                </div>

                {!isUnlimited && (
                  <div className="max-w-md">
                    <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                      <div
                        className={cn('h-full transition-all', u.remaining <= 0 ? 'bg-rose-500' : 'bg-primary')}
                        style={{ width: `${ratio}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="text-xs text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 tabular-nums">
                  <span>Terpakai: {u.usageTotal} (Hari ini: {u.usageToday})</span>
                  <span>· Arsip 14h: {u.historyCount ?? 0} foto</span>
                  <span>· Sesi aktif: {u.activeSessions ?? 0}</span>
                  {u.email && <span>· {u.email}</span>}
                  {u.note && <span>· Catatan: {u.note}</span>}
                  <span>· Login: {u.lastLoginAt || 'Belum pernah'}</span>
                </div>

                {/* Management Actions */}
                <div className="flex items-center gap-1.5 flex-wrap pt-1">
                  <Button
                    type="button"
                    size="sm"
                    variant={u.isActive ? 'outline' : 'default'}
                    disabled={Boolean(busyUserAction)}
                    onClick={() => void handleToggleActive(u)}
                  >
                    <Power className="h-3.5 w-3.5 mr-1" />
                    {u.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditingUser(u)
                      setEditForm({
                        name: u.name,
                        username: u.username,
                        email: u.email,
                        dailyLimit: String(u.dailyLimit),
                        note: u.note,
                      })
                      setEditError('')
                    }}
                  >
                    <Edit2 className="h-3.5 w-3.5 mr-1" />
                    Edit
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void handleResetUsage(u)}
                    disabled={u.usageTotal === 0 || Boolean(busyUserAction)}
                    title="Reset hitungan terpakai menjadi 0"
                  >
                    <RotateCcw className="h-3.5 w-3.5 mr-1" />
                    Reset Pakai
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      clearResetTimer()
                      setResetUser(u)
                      setResetPassword('')
                      setResetFeedback('')
                      setResetFeedbackIsError(false)
                    }}
                  >
                    <Key className="h-3.5 w-3.5 mr-1" />
                    Sandi
                  </Button>

                  {(u.activeSessions ?? 0) > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={Boolean(busyUserAction)}
                      onClick={() => void handleRevokeSessions(u)}
                      title="Keluarkan seluruh sesi login aktif"
                    >
                      <LogOut className="h-3.5 w-3.5 mr-1" />
                      Cabut Sesi
                    </Button>
                  )}

                  {(u.historyCount ?? 0) > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={Boolean(busyUserAction)}
                      onClick={() => void handleClearUserHistory(u)}
                      title="Bersihkan foto riwayat tersimpan milik user ini"
                    >
                      <ImageIcon className="h-3.5 w-3.5 mr-1" />
                      Hapus Arsip
                    </Button>
                  )}

                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="text-rose-500 hover:text-rose-600"
                    disabled={Boolean(busyUserAction)}
                    onClick={() => void handleDeleteUser(u)}
                    aria-label={`Hapus akun ${u.username}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            )
          })
        )}
      </section>

      {/* Modal Tambah User */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setCreateOpen(false)}
        >
          <div
            className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-border bg-card p-5 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Tambah User Relight Studio</h3>
              <button
                type="button"
                aria-label="Tutup modal tambah user"
                onClick={() => setCreateOpen(false)}
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleCreateUser(e)} className="space-y-3">
              {createError && <p className="text-xs text-rose-500 font-medium">{createError}</p>}
              <div className="grid gap-1">
                <label className="text-xs font-semibold">Nama Tampilan</label>
                <Input
                  value={createForm.name}
                  onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                  placeholder="Contoh: Studio Potret Bandung"
                />
              </div>
              <div className="grid gap-1">
                <label className="text-xs font-semibold">Username Login *</label>
                <Input
                  required
                  value={createForm.username}
                  onChange={(e) => setCreateForm({ ...createForm, username: e.target.value })}
                  placeholder="studiobandung (huruf, angka, ._-)"
                />
              </div>
              <div className="grid gap-1">
                <label className="text-xs font-semibold">Email (Opsional)</label>
                <Input
                  type="email"
                  value={createForm.email}
                  onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                  placeholder="kontak@studiobandung.id"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1">
                  <label className="text-xs font-semibold">Kata Sandi *</label>
                  <Input
                    required
                    type="password"
                    minLength={6}
                    value={createForm.password}
                    onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                    placeholder="Minimal 6 karakter"
                  />
                </div>
                <div className="grid gap-1">
                  <label className="text-xs font-semibold">Saldo Kuota (9999 = Unlimited)</label>
                  <Input
                    type="number"
                    min={0}
                    max={100000}
                    value={createForm.dailyLimit}
                    onChange={(e) => setCreateForm({ ...createForm, dailyLimit: e.target.value })}
                  />
                </div>
              </div>
              <div className="grid gap-1">
                <label className="text-xs font-semibold">Catatan Paket / Akses (Opsional)</label>
                <Input
                  value={createForm.note}
                  onChange={(e) => setCreateForm({ ...createForm, note: e.target.value })}
                  placeholder="Contoh: Paket Pro 50 Foto"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                  Batal
                </Button>
                <Button type="submit" disabled={createBusy}>
                  {createBusy ? 'Menyimpan...' : 'Buat Akun'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Edit User */}
      {editingUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setEditingUser(null)}
        >
          <div
            className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-border bg-card p-5 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Edit Akun @{editingUser.username}</h3>
              <button
                type="button"
                aria-label="Tutup modal edit user"
                onClick={() => setEditingUser(null)}
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSaveEdit(e)} className="space-y-3">
              {editError && <p className="text-xs text-rose-500 font-medium">{editError}</p>}
              <div className="grid gap-1">
                <label className="text-xs font-semibold">Nama Tampilan</label>
                <Input value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} />
              </div>
              <div className="grid gap-1">
                <label className="text-xs font-semibold">Username Login</label>
                <Input required value={editForm.username} onChange={(e) => setEditForm({ ...editForm, username: e.target.value })} />
              </div>
              <div className="grid gap-1">
                <label className="text-xs font-semibold">Email (Opsional)</label>
                <Input type="email" value={editForm.email} onChange={(e) => setEditForm({ ...editForm, email: e.target.value })} />
              </div>
              <div className="grid gap-1">
                <label className="text-xs font-semibold">Total Plafon Kuota (isi 9999 untuk Unlimited)</label>
                <Input
                  type="number"
                  min={0}
                  max={100000}
                  value={editForm.dailyLimit}
                  onChange={(e) => setEditForm({ ...editForm, dailyLimit: e.target.value })}
                />
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  Saat ini sudah terpakai {editingUser.usageTotal} foto. Sisa kuota = Plafon dikurangi Terpakai.
                </span>
              </div>
              <div className="grid gap-1">
                <label className="text-xs font-semibold">Catatan Paket</label>
                <Input value={editForm.note} onChange={(e) => setEditForm({ ...editForm, note: e.target.value })} />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setEditingUser(null)}>
                  Batal
                </Button>
                <Button type="submit" disabled={editBusy}>
                  {editBusy ? 'Menyimpan...' : 'Simpan Perubahan'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Reset Sandi */}
      {resetUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={closeResetModal}
        >
          <div
            className="w-full max-w-sm max-h-[90vh] overflow-y-auto rounded-2xl border border-border bg-card p-5 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Reset Sandi @{resetUser.username}</h3>
              <button
                type="button"
                aria-label="Tutup modal reset sandi"
                onClick={closeResetModal}
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleResetPassword(e)} className="space-y-3">
              <div className="grid gap-1">
                <label className="text-xs font-semibold">Kata Sandi Baru (minimal 6 karakter)</label>
                <Input
                  required
                  type="password"
                  minLength={6}
                  value={resetPassword}
                  onChange={(e) => setResetPassword(e.target.value)}
                  placeholder="Masukkan sandi baru"
                />
              </div>
              {resetFeedback && (
                <p className={cn('text-xs font-medium', resetFeedbackIsError ? 'text-rose-500' : 'text-emerald-500')}>
                  {resetFeedback}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={closeResetModal}>
                  Batal
                </Button>
                <Button type="submit" disabled={resetBusy}>
                  {resetBusy ? 'Menyimpan...' : 'Perbarui Sandi'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
