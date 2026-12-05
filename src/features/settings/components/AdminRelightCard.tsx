import * as React from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Edit2,
  ExternalLink,
  Globe,
  Image as ImageIcon,
  Key,
  LogOut,
  Plus,
  Power,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Input } from '@/components/ui/Input'
import { cn } from '@/lib/utils'
import { curateImageModels } from '../../../../shared/model-catalog.js'
import { BeforeAfterSlider } from '@/features/relight-app/BeforeAfterSlider'
import { resolvePresetSamples } from '@/features/relight-app/relight-sample-art'
import type { RelightSiteConfig } from '@/features/relight-app/RelightAccountView'
import '@/features/relight-app/relight-app.css'

interface RelightAdminUser {
  id: string
  username: string
  email: string
  name: string
  isActive: boolean
  dailyLimit: number
  quotaLimit?: number
  usageToday: number
  usageTotal: number
  historyCount?: number
  activeSessions?: number
  remaining: number
  note: string
  lastLoginAt: string
  createdAt: string
}

interface RelightSampleItem {
  id: string
  label: string
  description: string
  hasCustomBefore: boolean
  hasCustomAfter: boolean
  beforeUrl: string
  afterUrl: string
  updatedAt: string
}

interface RelightOverviewConfig {
  defaultDailyLimit: number
  imageModel: string
  globalImageModel: string
  availableImageModels: string[]
  hasApiKey: boolean
  baseUrl: string
  relightUrl: string
  siteConfig?: RelightSiteConfig
}

interface RelightOverviewStats {
  totalUsageAllTime: number
  totalActiveHistory: number
  retentionDays: number
}

interface Props {
  onOpenAiConfig?: () => void
}

type AdminSectionTab = 'users' | 'site' | 'samples'
type UserFilter = 'all' | 'active' | 'depleted' | 'inactive'

const DEFAULT_SITE_DRAFT: RelightSiteConfig = {
  studioTitle: 'Relight Studio',
  studioSubtitle: 'by siBluudz',
  loginHeadline: 'Pencahayaan studio presisi untuk potret dan produk',
  announcement: '',
  supportUrl: '',
  supportLabel: 'Hubungi Admin',
  defaultResolution: 'auto',
  allow4k: true,
  allowSelfPasswordChange: true,
  maintenanceMode: false,
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result)
      else reject(new Error('Gagal membaca file gambar.'))
    }
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'))
    reader.readAsDataURL(file)
  })
}

export function AdminRelightCard({ onOpenAiConfig }: Props) {
  const [sectionTab, setSectionTab] = React.useState<AdminSectionTab>('users')
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState('')
  const [actionMessage, setActionMessage] = React.useState('')
  const [users, setUsers] = React.useState<RelightAdminUser[]>([])
  const [samples, setSamples] = React.useState<RelightSampleItem[]>([])
  const [config, setConfig] = React.useState<RelightOverviewConfig | null>(null)
  const [stats, setStats] = React.useState<RelightOverviewStats>({
    totalUsageAllTime: 0,
    totalActiveHistory: 0,
    retentionDays: 14,
  })

  // Site & AI config form
  const [defaultLimitDraft, setDefaultLimitDraft] = React.useState('10')
  const [imageModelDraft, setImageModelDraft] = React.useState('')
  const [siteDraft, setSiteDraft] = React.useState<RelightSiteConfig>({ ...DEFAULT_SITE_DRAFT })
  const [configSaving, setConfigSaving] = React.useState(false)
  const [configMessage, setConfigMessage] = React.useState('')
  const [configError, setConfigError] = React.useState('')

  // Search, filter & user modals
  const [searchQuery, setSearchQuery] = React.useState('')
  const [userFilter, setUserFilter] = React.useState<UserFilter>('all')
  const [busyUserAction, setBusyUserAction] = React.useState<string | null>(null)

  const [createOpen, setCreateOpen] = React.useState(false)
  const [createForm, setCreateForm] = React.useState({
    name: '',
    username: '',
    email: '',
    password: '',
    dailyLimit: '10',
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

  // Sample upload & auto-generate state
  const [sampleBusyKey, setSampleBusyKey] = React.useState<string | null>(null)
  const [sampleMessage, setSampleMessage] = React.useState('')
  const [batchProgress, setBatchProgress] = React.useState('')

  const applyOverviewPayload = React.useCallback((data: {
    users?: RelightAdminUser[]
    samples?: RelightSampleItem[]
    config?: RelightOverviewConfig
    stats?: RelightOverviewStats
  }) => {
    setUsers(Array.isArray(data.users) ? data.users : [])
    setSamples(Array.isArray(data.samples) ? data.samples : [])
    if (data.stats) {
      setStats(data.stats)
    }
    if (data.config) {
      setConfig(data.config)
      setDefaultLimitDraft(String(data.config.defaultDailyLimit ?? 10))
      setImageModelDraft(data.config.imageModel || '')
      setSiteDraft({
        ...DEFAULT_SITE_DRAFT,
        ...(data.config.siteConfig || {}),
      })
      setCreateForm((prev) => ({ ...prev, dailyLimit: String(data.config?.defaultDailyLimit ?? 10) }))
    }
  }, [])

  const fetchOverview = React.useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/admin/relight/overview', { credentials: 'same-origin', cache: 'no-store' })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data) {
        throw new Error(data?.error || `Gagal memuat data Relight Studio (${res.status}).`)
      }
      applyOverviewPayload(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat pengaturan Relight Studio.')
    } finally {
      setLoading(false)
    }
  }, [applyOverviewPayload])

  React.useEffect(() => {
    let active = true
    fetch('/api/admin/relight/overview', { credentials: 'same-origin', cache: 'no-store' })
      .then((res) => res.json().then((data) => ({ ok: res.ok, status: res.status, data })))
      .then(({ ok, status, data }) => {
        if (!active) return
        if (!ok || !data) {
          throw new Error(data?.error || `Gagal memuat data Relight Studio (${status}).`)
        }
        applyOverviewPayload(data)
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Gagal memuat pengaturan Relight Studio.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [applyOverviewPayload])

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault()
    setConfigSaving(true)
    setConfigMessage('')
    setConfigError('')
    try {
      const res = await fetch('/api/admin/relight/config', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          defaultDailyLimit: Math.max(0, Number.parseInt(defaultLimitDraft, 10) || 0),
          imageModel: imageModelDraft,
          siteConfig: siteDraft,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'Gagal menyimpan pengaturan Relight Studio.')
      setConfigMessage('Seluruh pengaturan web, kebijakan, dan model Relight berhasil disimpan.')
      await fetchOverview()
    } catch (err) {
      setConfigError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.')
    } finally {
      setConfigSaving(false)
    }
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
      setCreateOpen(false)
      setCreateForm({
        name: '',
        username: '',
        email: '',
        password: '',
        dailyLimit: String(config?.defaultDailyLimit ?? 10),
        note: '',
      })
      setActionMessage(`Akun @${data?.user?.username || createForm.username} berhasil dibuat.`)
      await fetchOverview()
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Gagal membuat user.')
    } finally {
      setCreateBusy(false)
    }
  }

  const handleTopupQuota = async (target: RelightAdminUser, amount: number, unlimited = false) => {
    const key = `${target.id}:topup`
    setBusyUserAction(key)
    setError('')
    setActionMessage('')
    try {
      const res = await fetch(`/api/admin/relight/users/${target.id}/topup`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(unlimited ? { unlimited: true } : { amount }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'Gagal menambah kuota user.')
      setActionMessage(
        unlimited
          ? `Kuota @${target.username} diatur menjadi Unlimited.`
          : `Kuota @${target.username} berhasil ditambah +${amount} foto.`
      )
      await fetchOverview()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambah kuota user.')
    } finally {
      setBusyUserAction(null)
    }
  }

  const handleToggleActive = async (target: RelightAdminUser) => {
    setBusyUserAction(`${target.id}:active`)
    setError('')
    try {
      const res = await fetch(`/api/admin/relight/users/${target.id}`, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !target.isActive }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'Gagal mengubah status user.')
      await fetchOverview()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah status user.')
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
      setEditingUser(null)
      setActionMessage(`Data akun @${editForm.username} berhasil diperbarui.`)
      await fetchOverview()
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
      setResetPassword('')
      window.setTimeout(() => {
        setResetUser(null)
        setResetFeedback('')
      }, 1100)
      await fetchOverview()
    } catch (err) {
      setResetFeedback(err instanceof Error ? err.message : 'Gagal mereset kata sandi.')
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
      setActionMessage(`Hitungan pemakaian @${target.username} telah direset ke 0.`)
      await fetchOverview()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mereset pemakaian kuota.')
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
      setActionMessage(`Seluruh sesi login @${target.username} berhasil dikeluarkan.`)
      await fetchOverview()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mencabut sesi login.')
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
      setActionMessage(`Riwayat foto milik @${target.username} berhasil dibersihkan.`)
      await fetchOverview()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membersihkan riwayat foto.')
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
      setActionMessage(`Akun @${target.username} telah dihapus permanen.`)
      await fetchOverview()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus user.')
    } finally {
      setBusyUserAction(null)
    }
  }

  const handleGenerateSample = async (presetId: string, presetLabel: string, file?: File) => {
    if (file && file.size > 8 * 1024 * 1024) {
      setSampleMessage('Ukuran foto contoh maksimal 8 MB.')
      return
    }
    const busyKey = `${presetId}:generate`
    setSampleBusyKey(busyKey)
    setSampleMessage(
      file
        ? `Mengunggah foto & men-generate efek ${presetLabel}...`
        : `Men-generate ulang efek ${presetLabel}...`
    )
    try {
      const sourceImage = file ? await readFileAsDataUrl(file) : undefined
      const res = await fetch(`/api/admin/relight/samples/${presetId}/generate`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sourceImage ? { sourceImage } : {}),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || `Gagal men-generate contoh ${presetLabel}.`)
      setSampleMessage(`Contoh Before / After untuk ${presetLabel} berhasil di-generate (${data.model || '9router'}).`)
      await fetchOverview()
    } catch (err) {
      setSampleMessage(err instanceof Error ? err.message : `Gagal men-generate contoh ${presetLabel}.`)
    } finally {
      setSampleBusyKey(null)
    }
  }

  const handleGenerateAllFromSinglePhoto = async (file: File | undefined) => {
    if (!file) return
    if (file.size > 8 * 1024 * 1024) {
      setSampleMessage('Ukuran foto contoh maksimal 8 MB.')
      return
    }
    setSampleBusyKey('batch:all')
    setSampleMessage('')
    try {
      const sourceImage = await readFileAsDataUrl(file)
      let okCount = 0
      for (let i = 0; i < samples.length; i += 1) {
        const preset = samples[i]
        setBatchProgress(`Memproses ${i + 1}/${samples.length}: ${preset.label}...`)
        const res = await fetch(`/api/admin/relight/samples/${preset.id}/generate`, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sourceImage }),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          throw new Error(`${preset.label}: ${data?.error || 'gagal generate'}`)
        }
        okCount += 1
        await fetchOverview()
      }
      setSampleMessage(`Berhasil men-generate Before / After untuk semua ${okCount} fitur dari 1 foto.`)
    } catch (err) {
      setSampleMessage(err instanceof Error ? err.message : 'Proses generate massal terhenti.')
    } finally {
      setBatchProgress('')
      setSampleBusyKey(null)
    }
  }

  const handleResetSample = async (presetId: string) => {
    setSampleBusyKey(`${presetId}:reset`)
    setSampleMessage('')
    try {
      const res = await fetch(`/api/admin/relight/samples/${presetId}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      })
      if (!res.ok) throw new Error('Gagal mereset foto contoh.')
      setSampleMessage('Foto contoh dikembalikan ke ilustrasi bawaan.')
      await fetchOverview()
    } catch (err) {
      setSampleMessage(err instanceof Error ? err.message : 'Gagal mereset foto contoh.')
    } finally {
      setSampleBusyKey(null)
    }
  }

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

  const activeUsersCount = users.filter((u) => u.isActive).length
  const depletedUsersCount = users.filter((u) => u.isActive && u.dailyLimit < 9999 && u.remaining <= 0).length
  const totalUsageToday = users.reduce((sum, u) => sum + (u.usageToday || 0), 0)
  const curated = curateImageModels(config?.availableImageModels || [])
  const dropdownModels = curated.latest.length > 0 ? curated.latest : curated.all

  return (
    <div className="space-y-6">
      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {actionMessage && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs sm:text-sm text-emerald-700 dark:text-emerald-300">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{actionMessage}</span>
          </div>
          <button type="button" onClick={() => setActionMessage('')} className="opacity-70 hover:opacity-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Header & KPI Strip */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <Sun className="h-5 w-5 text-amber-500" />
              <CardTitle>Manajemen relight.sibluudz.my.id</CardTitle>
              {siteDraft.maintenanceMode ? (
                <Badge variant="destructive">Maintenance Aktif</Badge>
              ) : (
                <Badge variant="outline" className="border-emerald-500/30 text-emerald-600 dark:text-emerald-400">
                  Online
                </Badge>
              )}
            </div>
            <CardDescription className="mt-1">
              Pusat kontrol akun klien, isi ulang kuota, tampilan halaman, kebijakan fitur, dan sample Before / After.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <Button type="button" variant="outline" size="sm" onClick={() => void fetchOverview()} disabled={loading}>
              <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
              Muat Ulang
            </Button>
            {config?.relightUrl && (
              <a
                href={config.relightUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold hover:bg-muted transition-colors"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Buka relight.sibluudz.my.id
              </a>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-border bg-muted/30 p-3.5">
              <div className="text-xs text-muted-foreground">Akun Aktif</div>
              <div className="mt-1 text-2xl font-bold tabular-nums">
                {activeUsersCount}{' '}
                <span className="text-xs font-normal text-muted-foreground">/ {users.length} akun</span>
              </div>
              {depletedUsersCount > 0 && (
                <div className="mt-1 text-xs text-amber-600 dark:text-amber-400 font-medium">
                  {depletedUsersCount} akun kehabisan kuota
                </div>
              )}
            </div>

            <div className="rounded-xl border border-border bg-muted/30 p-3.5">
              <div className="text-xs text-muted-foreground">Proses Hari Ini</div>
              <div className="mt-1 text-2xl font-bold tabular-nums">{totalUsageToday} foto</div>
              <div className="mt-1 text-xs text-muted-foreground tabular-nums">
                Total sepanjang waktu: {stats.totalUsageAllTime}
              </div>
            </div>

            <div className="rounded-xl border border-border bg-muted/30 p-3.5">
              <div className="text-xs text-muted-foreground">Arsip Riwayat ({stats.retentionDays} Hari)</div>
              <div className="mt-1 text-2xl font-bold tabular-nums">{stats.totalActiveHistory} foto</div>
              <div className="mt-1 text-xs text-muted-foreground">Auto-hapus setelah {stats.retentionDays} hari</div>
            </div>

            <div className="rounded-xl border border-border bg-muted/30 p-3.5 flex items-center justify-between gap-2">
              <div>
                <div className="text-xs text-muted-foreground">Mesin 9router</div>
                <div className="mt-1 flex items-center gap-1.5 text-sm font-semibold">
                  {config?.hasApiKey ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                      <span>Terhubung</span>
                    </>
                  ) : (
                    <>
                      <AlertCircle className="h-4 w-4 text-amber-500" />
                      <span>API Key Kosong</span>
                    </>
                  )}
                </div>
                <div className="mt-1 text-xs text-muted-foreground truncate max-w-[160px]">
                  {config?.imageModel || config?.globalImageModel || 'Default 9router'}
                </div>
              </div>
              {onOpenAiConfig && (
                <Button type="button" size="sm" variant="outline" onClick={onOpenAiConfig}>
                  Atur AI
                </Button>
              )}
            </div>
          </div>

          {/* Section Switcher */}
          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
            <button
              type="button"
              onClick={() => setSectionTab('users')}
              className={cn(
                'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer',
                sectionTab === 'users'
                  ? 'bg-primary text-primary-foreground font-semibold'
                  : 'bg-muted/50 text-muted-foreground hover:text-foreground hover:bg-muted'
              )}
            >
              <Users className="h-4 w-4" />
              Akun &amp; Kuota ({users.length})
            </button>

            <button
              type="button"
              onClick={() => setSectionTab('site')}
              className={cn(
                'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer',
                sectionTab === 'site'
                  ? 'bg-primary text-primary-foreground font-semibold'
                  : 'bg-muted/50 text-muted-foreground hover:text-foreground hover:bg-muted'
              )}
            >
              <Globe className="h-4 w-4" />
              Pengaturan Web &amp; Kebijakan
            </button>

            <button
              type="button"
              onClick={() => setSectionTab('samples')}
              className={cn(
                'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer',
                sectionTab === 'samples'
                  ? 'bg-primary text-primary-foreground font-semibold'
                  : 'bg-muted/50 text-muted-foreground hover:text-foreground hover:bg-muted'
              )}
            >
              <ImageIcon className="h-4 w-4" />
              Sample Before / After ({samples.length} Fitur)
            </button>
          </div>
        </CardContent>
      </Card>

      {/* TAB 1: Kelola Akun & Kuota Klien */}
      {sectionTab === 'users' && (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Daftar Akun Pengguna Relight</CardTitle>
              <CardDescription className="mt-0.5">
                Tambah akun baru, top-up kuota instan, cabut sesi login, atau bersihkan arsip riwayat per pengguna.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative flex-1 sm:flex-initial">
                <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama, @username, catatan..."
                  className="pl-8 h-9 w-full sm:w-60"
                />
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setCreateError('')
                  setCreateOpen(true)
                }}
              >
                <Plus className="h-4 w-4 mr-1.5" />
                Tambah User Relight
              </Button>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="flex items-center gap-1.5 flex-wrap">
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

            {loading && users.length === 0 ? (
              <p className="text-sm text-muted-foreground py-6 text-center">Memuat daftar akun Relight...</p>
            ) : filteredUsers.length === 0 ? (
              <p className="text-sm text-muted-foreground py-6 text-center">
                {users.length === 0
                  ? 'Belum ada akun Relight Studio. Klik "Tambah User Relight" untuk membuat akses pertama.'
                  : 'Tidak ada akun yang cocok dengan filter saat ini.'}
              </p>
            ) : (
              <div className="space-y-3">
                {filteredUsers.map((u) => {
                  const isUnlimited = u.dailyLimit >= 9999
                  const ratio = isUnlimited || u.dailyLimit <= 0
                    ? 0
                    : Math.min(100, Math.round((u.usageTotal / u.dailyLimit) * 100))

                  return (
                    <div
                      key={u.id}
                      className="flex flex-col gap-3 rounded-xl border border-border p-4 lg:flex-row lg:items-center lg:justify-between"
                    >
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-sm">{u.name || u.username}</span>
                          <code className="rounded bg-muted px-1.5 py-0.5 text-xs">@{u.username}</code>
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

                        {!isUnlimited && (
                          <div className="max-w-sm">
                            <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                              <div
                                className={cn(
                                  'h-full transition-all',
                                  u.remaining <= 0 ? 'bg-rose-500' : 'bg-primary'
                                )}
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
                      </div>

                      <div className="flex flex-col gap-2 shrink-0 sm:items-end">
                        {/* Quick Top-Up Strip */}
                        <div className="flex items-center gap-1 flex-wrap">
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

                        {/* Management Actions */}
                        <div className="flex items-center gap-1.5 flex-wrap">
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
                              setResetUser(u)
                              setResetPassword('')
                              setResetFeedback('')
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
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* TAB 2: Pengaturan Web, Branding, AI & Kebijakan */}
      {sectionTab === 'site' && (
        <Card>
          <CardHeader>
            <CardTitle>Pengaturan Web &amp; Kebijakan relight.sibluudz.my.id</CardTitle>
            <CardDescription>
              Semua perubahan yang disimpan di bawah ini langsung diterapkan ke halaman login, header, studio, dan akun pengguna di{' '}
              <strong>relight.sibluudz.my.id</strong>.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form onSubmit={(e) => void handleSaveConfig(e)} className="space-y-6">
              {configError && (
                <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs sm:text-sm text-destructive">
                  {configError}
                </div>
              )}
              {configMessage && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs sm:text-sm text-emerald-700 dark:text-emerald-300">
                  {configMessage}
                </div>
              )}

              {/* Mesin AI & Kuota Default */}
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-foreground">1. Mesin AI, Kuota &amp; Resolusi</h3>
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="grid gap-1.5 sm:col-span-1">
                    <label className="text-xs font-semibold text-foreground">Model Gambar 9router</label>
                    <select
                      value={imageModelDraft}
                      onChange={(e) => setImageModelDraft(e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs"
                    >
                      <option value="">
                        Ikuti default 9router ({config?.globalImageModel || 'ag/gemini-3.1-flash-image'})
                      </option>
                      {dropdownModels.map((modelId) => (
                        <option key={modelId} value={modelId}>
                          {modelId}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid gap-1.5">
                    <label className="text-xs font-semibold text-foreground">Saldo Kuota Default Akun Baru</label>
                    <Input
                      type="number"
                      min={0}
                      max={100000}
                      value={defaultLimitDraft}
                      onChange={(e) => setDefaultLimitDraft(e.target.value)}
                    />
                  </div>

                  <div className="grid gap-1.5">
                    <label className="text-xs font-semibold text-foreground">Resolusi Default Editor</label>
                    <select
                      value={siteDraft.defaultResolution}
                      onChange={(e) =>
                        setSiteDraft((prev) => ({
                          ...prev,
                          defaultResolution: e.target.value as 'auto' | '2K' | '4K',
                        }))
                      }
                      className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs"
                    >
                      <option value="auto">Otomatis</option>
                      <option value="2K">2K</option>
                      {siteDraft.allow4k && <option value="4K">4K</option>}
                    </select>
                  </div>
                </div>
              </div>

              {/* Branding & Kontak Top-Up */}
              <div className="space-y-3 border-t border-border pt-5">
                <h3 className="text-sm font-semibold text-foreground">2. Identitas Studio, Pengumuman &amp; Kontak Top-Up</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="grid gap-1.5">
                    <label className="text-xs font-semibold text-foreground">Judul Brand / Nama Studio</label>
                    <Input
                      maxLength={60}
                      value={siteDraft.studioTitle}
                      onChange={(e) => setSiteDraft((prev) => ({ ...prev, studioTitle: e.target.value }))}
                      placeholder="Relight Studio"
                    />
                  </div>

                  <div className="grid gap-1.5">
                    <label className="text-xs font-semibold text-foreground">Subjudul Pendek</label>
                    <Input
                      maxLength={80}
                      value={siteDraft.studioSubtitle}
                      onChange={(e) => setSiteDraft((prev) => ({ ...prev, studioSubtitle: e.target.value }))}
                      placeholder="by siBluudz"
                    />
                  </div>

                  <div className="grid gap-1.5 sm:col-span-2">
                    <label className="text-xs font-semibold text-foreground">Judul Utama Halaman Login</label>
                    <Input
                      maxLength={120}
                      value={siteDraft.loginHeadline}
                      onChange={(e) => setSiteDraft((prev) => ({ ...prev, loginHeadline: e.target.value }))}
                      placeholder="Pencahayaan studio presisi untuk potret dan produk"
                    />
                  </div>

                  <div className="grid gap-1.5 sm:col-span-2">
                    <label className="text-xs font-semibold text-foreground">
                      Banner Pengumuman di Atas Halaman (Kosongkan jika tidak ada)
                    </label>
                    <Input
                      maxLength={280}
                      value={siteDraft.announcement}
                      onChange={(e) => setSiteDraft((prev) => ({ ...prev, announcement: e.target.value }))}
                      placeholder="Contoh: Promo isi ulang 50 kuota foto pekan ini, hubungi admin WhatsApp."
                    />
                  </div>

                  <div className="grid gap-1.5">
                    <label className="text-xs font-semibold text-foreground">
                      Link Kontak Admin / Top-Up Kuota (WhatsApp / Telegram / URL)
                    </label>
                    <Input
                      maxLength={240}
                      value={siteDraft.supportUrl}
                      onChange={(e) => setSiteDraft((prev) => ({ ...prev, supportUrl: e.target.value }))}
                      placeholder="https://wa.me/6281234567890"
                    />
                  </div>

                  <div className="grid gap-1.5">
                    <label className="text-xs font-semibold text-foreground">Label Tombol Kontak</label>
                    <Input
                      maxLength={40}
                      value={siteDraft.supportLabel}
                      onChange={(e) => setSiteDraft((prev) => ({ ...prev, supportLabel: e.target.value }))}
                      placeholder="Hubungi Admin / Top-Up"
                    />
                  </div>
                </div>
              </div>

              {/* Kebijakan & Akses */}
              <div className="space-y-3 border-t border-border pt-5">
                <h3 className="text-sm font-semibold text-foreground">3. Kebijakan Fitur &amp; Keamanan Akun</h3>
                <div className="grid gap-3">
                  <label className="flex items-start justify-between gap-4 rounded-xl border border-border p-3.5 cursor-pointer hover:bg-muted/30">
                    <div>
                      <div className="text-sm font-semibold text-foreground">Izinkan Output Resolusi 4K</div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Jika dimatikan, pengguna hanya dapat memilih Otomatis atau 2K di Studio Editor.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={siteDraft.allow4k}
                      onChange={(e) =>
                        setSiteDraft((prev) => ({
                          ...prev,
                          allow4k: e.target.checked,
                          defaultResolution: !e.target.checked && prev.defaultResolution === '4K' ? '2K' : prev.defaultResolution,
                        }))
                      }
                      className="mt-1 h-4 w-4 accent-primary"
                    />
                  </label>

                  <label className="flex items-start justify-between gap-4 rounded-xl border border-border p-3.5 cursor-pointer hover:bg-muted/30">
                    <div>
                      <div className="text-sm font-semibold text-foreground">Izinkan Pengguna Ganti Kata Sandi Mandiri</div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Mengaktifkan formulir ubah kata sandi pada tab Akun di relight.sibluudz.my.id.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={siteDraft.allowSelfPasswordChange}
                      onChange={(e) => setSiteDraft((prev) => ({ ...prev, allowSelfPasswordChange: e.target.checked }))}
                      className="mt-1 h-4 w-4 accent-primary"
                    />
                  </label>

                  <label className="flex items-start justify-between gap-4 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5 cursor-pointer">
                    <div>
                      <div className="text-sm font-semibold text-foreground">Mode Pemeliharaan (Maintenance)</div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Menahan sementara proses generate baru di relight.sibluudz.my.id sambil tetap mengizinkan pengguna mengunduh riwayat.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={siteDraft.maintenanceMode}
                      onChange={(e) => setSiteDraft((prev) => ({ ...prev, maintenanceMode: e.target.checked }))}
                      className="mt-1 h-4 w-4 accent-amber-600"
                    />
                  </label>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <Button type="submit" disabled={configSaving}>
                  <Save className="h-4 w-4 mr-1.5" />
                  {configSaving ? 'Menyimpan Pengaturan...' : 'Simpan Semua Pengaturan'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* TAB 3: Sample Before / After */}
      {sectionTab === 'samples' && (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Foto Contoh Before / After ({samples.length} Fitur Relight)</CardTitle>
              <CardDescription className="mt-1">
                Unggah <strong>1 foto asli</strong> per fitur (atau 1 foto untuk semua fitur sekaligus). Server menyimpan foto asli di kiri (Before) dan men-generate hasil AI-nya di kanan (After).
              </CardDescription>
            </div>
            <label
              className={`inline-flex items-center justify-center gap-2 rounded-lg border border-primary/30 bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground shadow-xs transition-opacity shrink-0 ${
                sampleBusyKey ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer hover:opacity-90'
              }`}
            >
              <Sparkles className={`h-3.5 w-3.5 ${sampleBusyKey === 'batch:all' ? 'animate-spin' : ''}`} />
              <span>{batchProgress || `1 Foto -> Generate Semua ${samples.length} Fitur`}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                disabled={Boolean(sampleBusyKey)}
                onChange={(e) => {
                  void handleGenerateAllFromSinglePhoto(e.target.files?.[0])
                  e.currentTarget.value = ''
                }}
              />
            </label>
          </CardHeader>

          <CardContent className="space-y-4">
            {sampleMessage && (
              <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">{sampleMessage}</p>
            )}

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {samples.map((preset) => {
                const resolved = resolvePresetSamples(preset)
                const isGeneratingThis = sampleBusyKey === `${preset.id}:generate`
                const hasCustom = preset.hasCustomBefore || preset.hasCustomAfter
                return (
                  <div key={preset.id} className="rounded-xl border border-border p-3.5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm">{preset.label}</span>
                          {hasCustom && (
                            <Badge variant="outline" className="text-[10px] py-0 px-1.5">
                              Sample Kustom
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">{preset.description}</p>
                      </div>
                      {hasCustom && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={Boolean(sampleBusyKey)}
                          onClick={() => void handleResetSample(preset.id)}
                          title="Kembalikan contoh default"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>

                    <div className="aspect-[4/5] rounded-xl overflow-hidden border border-border bg-black/80 relative">
                      <BeforeAfterSlider
                        beforeSrc={resolved.beforeUrl}
                        afterSrc={resolved.afterUrl}
                        beforeLabel="Before"
                        afterLabel="After"
                        interactiveCard
                        ariaLabel={`Pratinjau Before After ${preset.label}`}
                      />
                      {isGeneratingThis && (
                        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-black/75 text-white text-xs font-semibold">
                          <RefreshCw className="h-5 w-5 animate-spin" />
                          <span>Memproses {preset.label}...</span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <label
                        className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-2 text-xs font-semibold transition-colors ${
                          sampleBusyKey ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer hover:bg-muted'
                        }`}
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>{isGeneratingThis ? 'Memproses...' : 'Upload Foto & Generate'}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          hidden
                          disabled={Boolean(sampleBusyKey)}
                          onChange={(e) => {
                            void handleGenerateSample(preset.id, preset.label, e.target.files?.[0])
                            e.currentTarget.value = ''
                          }}
                        />
                      </label>

                      {preset.hasCustomBefore && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={Boolean(sampleBusyKey)}
                          onClick={() => void handleGenerateSample(preset.id, preset.label)}
                          title="Generate ulang efek AI dari foto Before yang tersimpan"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Modal Tambah User */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Tambah User Relight Studio</h3>
              <button type="button" onClick={() => setCreateOpen(false)} className="text-muted-foreground hover:text-foreground">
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Edit Akun @{editingUser.username}</h3>
              <button type="button" onClick={() => setEditingUser(null)} className="text-muted-foreground hover:text-foreground">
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Reset Sandi @{resetUser.username}</h3>
              <button type="button" onClick={() => setResetUser(null)} className="text-muted-foreground hover:text-foreground">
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
              {resetFeedback && <p className="text-xs font-medium text-emerald-500">{resetFeedback}</p>}
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setResetUser(null)}>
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
