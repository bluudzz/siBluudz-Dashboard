import * as React from 'react'
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Globe,
  Image as ImageIcon,
  RefreshCw,
  Sliders,
  Users,
} from 'lucide-react'
import { Button } from '@/components/ui/Button'
import type { RelightSiteConfig } from '@/features/relight-app/RelightAccountView'
import { RelightSamplesTab } from './RelightSamplesTab'
import { RelightSiteTab } from './RelightSiteTab'
import { RelightUsersTab } from './RelightUsersTab'
import {
  DEFAULT_SITE_DRAFT,
  type RelightAdminTabId,
  type RelightAdminUser,
  type RelightOverviewConfig,
  type RelightOverviewPayload,
  type RelightOverviewStats,
  type RelightSampleItem,
} from './types'

interface RelightAdminPageProps {
  onOpenAiConfig?: () => void
}

export function RelightAdminPage({ onOpenAiConfig }: RelightAdminPageProps = {}) {
  const [activeTab, setActiveTab] = React.useState<RelightAdminTabId>('users')
  const [loading, setLoading] = React.useState(true)
  const [refreshing, setRefreshing] = React.useState(false)
  const [error, setError] = React.useState('')

  const [users, setUsers] = React.useState<RelightAdminUser[]>([])
  const [samples, setSamples] = React.useState<RelightSampleItem[]>([])
  const [config, setConfig] = React.useState<RelightOverviewConfig | null>(null)
  const [stats, setStats] = React.useState<RelightOverviewStats>({
    totalUsageAllTime: 0,
    totalActiveHistory: 0,
    retentionDays: 14,
  })

  const [defaultLimitDraft, setDefaultLimitDraft] = React.useState('10')
  const [imageModelDraft, setImageModelDraft] = React.useState('')
  const [siteDraft, setSiteDraft] = React.useState<RelightSiteConfig>({ ...DEFAULT_SITE_DRAFT })

  const [toast, setToast] = React.useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const toastTimerRef = React.useRef<number | null>(null)

  const notify = React.useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message })
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null
      setToast(null)
    }, 5000)
  }, [])

  React.useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current)
    }
  }, [])

  const applyOverviewPayload = React.useCallback((data: RelightOverviewPayload) => {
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
    }
  }, [])

  const fetchOverview = React.useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true)
    setError('')
    try {
      const res = await fetch('/api/admin/relight/overview', { credentials: 'same-origin', cache: 'no-store' })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data) {
        throw new Error(data?.error || `Gagal memuat data Relight Studio (${res.status}).`)
      }
      applyOverviewPayload(data as RelightOverviewPayload)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat pengaturan Relight Studio.')
    } finally {
      setLoading(false)
      setRefreshing(false)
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
        applyOverviewPayload(data as RelightOverviewPayload)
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

  const activeUsersCount = users.filter((u) => u.isActive).length
  const depletedUsersCount = users.filter((u) => u.isActive && u.dailyLimit < 9999 && u.remaining <= 0).length
  const totalUsageToday = users.reduce((sum, u) => sum + (u.usageToday || 0), 0)
  const hostLabel = (config?.relightUrl || 'https://relight.sibluudz.my.id').replace(/^https?:\/\//, '')

  const tabs: Array<{
    id: RelightAdminTabId
    label: string
    icon: React.ComponentType<{ className?: string }>
    count?: number
  }> = [
    { id: 'users', label: 'Akun & Kuota', icon: Users, count: users.length },
    { id: 'site', label: 'Pengaturan Web & Kebijakan', icon: Globe },
    { id: 'samples', label: 'Sample Before / After', icon: ImageIcon, count: samples.length },
  ]

  return (
    <div className="space-y-5">
      {/* Flat Ops Header */}
      <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-border/80">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-9 w-9 rounded-md border border-border/80 bg-card/70 text-foreground flex items-center justify-center shrink-0">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-4.5 w-4.5"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v3" />
              <path d="M12 19v3" />
              <path d="M4.93 4.93l2.12 2.12" />
              <path d="M16.95 16.95l2.12 2.12" />
              <path d="M2 12h3" />
              <path d="M19 12h3" />
              <path d="M4.93 19.07l2.12-2.12" />
              <path d="M16.95 7.05l2.12-2.12" />
            </svg>
          </div>

          <div className="space-y-0.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-lg font-semibold tracking-tight text-foreground">
                Relight Studio
              </h1>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <span
                  className={`h-2 w-2 rounded-full ${
                    siteDraft.maintenanceMode ? 'bg-rose-500' : 'bg-emerald-500'
                  }`}
                />
                {siteDraft.maintenanceMode ? 'Maintenance Aktif' : 'Online'}
              </span>
            </div>
            <p className="text-xs text-muted-foreground font-mono truncate">
              Admin Subdomain · {hostLabel}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void fetchOverview(true)}
            disabled={loading || refreshing}
            className="h-8"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading || refreshing ? 'animate-spin' : ''}`} />
            Muat Ulang
          </Button>
          {onOpenAiConfig && (
            <Button type="button" variant="outline" size="sm" onClick={onOpenAiConfig} className="h-8">
              <Sliders className="h-3.5 w-3.5" />
              Atur AI
            </Button>
          )}
          {config?.relightUrl && (
            <a
              href={config.relightUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Buka Web
            </a>
          )}
        </div>
      </header>

      {/* Toast Banner */}
      {toast && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs font-medium ${
            toast.type === 'success'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-destructive/40 bg-destructive/10 text-destructive'
          }`}
        >
          <span className="flex items-center gap-2">
            {toast.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            {toast.message}
          </span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-[11px] opacity-80 hover:opacity-100 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Error Alert */}
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/10 p-3.5 text-xs text-destructive flex items-center justify-between gap-3"
        >
          <span>{error}</span>
          <Button type="button" size="sm" variant="outline" onClick={() => void fetchOverview(true)}>
            Coba Lagi
          </Button>
        </div>
      )}

      {/* Unified Metrics Ledger */}
      <section
        aria-label="Ringkasan Operasional Relight Studio"
        className="rounded-lg border border-border/80 bg-card/60 overflow-hidden"
      >
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 sm:divide-x divide-border/70">
          <div className="px-5 py-4 space-y-1">
            <p className="text-xs font-medium text-muted-foreground">Akun Aktif</p>
            <p className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">
              {activeUsersCount}
              <span className="text-sm font-normal text-muted-foreground ml-1">/ {users.length} akun</span>
            </p>
            <p className={`text-[11px] tabular-nums ${depletedUsersCount > 0 ? 'text-amber-500 font-medium' : 'text-muted-foreground'}`}>
              {depletedUsersCount > 0 ? `${depletedUsersCount} akun kehabisan kuota` : 'Semua akun aktif memiliki kuota'}
            </p>
          </div>

          <div className="px-5 py-4 space-y-1">
            <p className="text-xs font-medium text-muted-foreground">Proses Hari Ini</p>
            <p className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">
              {totalUsageToday} foto
            </p>
            <p className="text-[11px] text-muted-foreground tabular-nums">
              Total sepanjang waktu: {stats.totalUsageAllTime}
            </p>
          </div>

          <div className="px-5 py-4 space-y-1">
            <p className="text-xs font-medium text-muted-foreground">
              Arsip Riwayat ({stats.retentionDays} Hari)
            </p>
            <p className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">
              {stats.totalActiveHistory} foto
            </p>
            <p className="text-[11px] text-muted-foreground">
              {config?.r2Storage?.active
                ? `${
                    config.r2Storage.provider === 'b2'
                      ? 'Backblaze B2'
                      : config.r2Storage.provider === 's3'
                        ? 'Cloud S3'
                        : 'Cloudflare R2'
                  } (${stats.r2HistoryCount ?? 0} cloud · ${stats.localHistoryCount ?? 0} lokal)`
                : `Auto-hapus setelah ${stats.retentionDays} hari`}
            </p>
          </div>

          <div className="px-5 py-4 space-y-1">
            <p className="text-xs font-medium text-muted-foreground">Mesin 9router</p>
            <div className="flex items-center gap-2 pt-0.5">
              <span
                className={`h-2 w-2 rounded-full shrink-0 ${
                  config?.hasApiKey ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              <p className="text-base font-semibold tracking-tight text-foreground">
                {config?.hasApiKey ? 'Terhubung' : 'API Key Kosong'}
              </p>
            </div>
            <p className="text-[11px] text-muted-foreground font-mono truncate">
              {config?.imageModel || config?.globalImageModel || 'Default 9router'}
            </p>
          </div>
        </div>
      </section>

      {/* Ruled Underline Sub-Tabs */}
      <nav
        aria-label="Bagian Relight Studio"
        className="flex items-center gap-1 border-b border-border/80 overflow-x-auto"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3 py-2.5 text-xs whitespace-nowrap transition-colors cursor-pointer -mb-px border-b-2 ${
                active
                  ? 'border-foreground text-foreground font-medium'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                  {tab.count}
                </span>
              )}
            </button>
          )
        })}
      </nav>

      {/* Active Tab View */}
      {activeTab === 'users' && (
        <RelightUsersTab
          users={users}
          loading={loading}
          defaultDailyLimit={config?.defaultDailyLimit ?? 10}
          onRefresh={() => fetchOverview(false)}
          onNotify={notify}
        />
      )}

      {activeTab === 'site' && (
        <RelightSiteTab
          config={config}
          stats={stats}
          defaultLimitDraft={defaultLimitDraft}
          setDefaultLimitDraft={setDefaultLimitDraft}
          imageModelDraft={imageModelDraft}
          setImageModelDraft={setImageModelDraft}
          siteDraft={siteDraft}
          setSiteDraft={setSiteDraft}
          onSaved={() => fetchOverview(false)}
          onNotify={notify}
        />
      )}

      {activeTab === 'samples' && (
        <RelightSamplesTab
          samples={samples}
          onRefresh={() => fetchOverview(false)}
          onNotify={notify}
        />
      )}
    </div>
  )
}
