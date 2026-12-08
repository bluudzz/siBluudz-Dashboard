import * as React from 'react'
import { Button } from '@/components/ui/Button'
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Download,
  Egg,
  PawPrint,
  RefreshCw,
  RotateCcw,
  Save,
  Sprout,
  Swords,
} from 'lucide-react'
import {
  petGardenApi,
  type PetGardenConfig,
  type PetGardenOverviewResponse,
  type PetGardenTabId,
} from './types'
import { LiveServersTab } from './LiveServersTab'
import { PetsAndSkillsTab } from './PetsAndSkillsTab'
import { WeightEggsMutationsTab } from './WeightEggsMutationsTab'
import { FarmingShopTab } from './FarmingShopTab'
import { CombatBossUpgradesTab } from './CombatBossUpgradesTab'

export function PetGardenAdminPage() {
  const [activeTab, setActiveTab] = React.useState<PetGardenTabId>('live')
  const [loading, setLoading] = React.useState(true)
  const [refreshing, setRefreshing] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const [error, setError] = React.useState('')

  const [overview, setOverview] = React.useState<PetGardenOverviewResponse | null>(null)
  const [draft, setDraft] = React.useState<PetGardenConfig | null>(null)
  const [isDirty, setIsDirty] = React.useState(false)

  const [toast, setToast] = React.useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const toastTimerRef = React.useRef<number | null>(null)

  const notify = React.useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message })
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => setToast(null), 5000)
  }, [])

  const fetchOverview = React.useCallback(
    async (isManual = false, overwriteDraft = false) => {
      if (isManual) setRefreshing(true)
      setError('')
      try {
        const data = await petGardenApi.getOverview()
        setOverview(data)
        setDraft((prev) => {
          if (!prev || overwriteDraft || !isDirty) {
            return structuredClone(data.config)
          }
          return prev
        })
        if (overwriteDraft) setIsDirty(false)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal memuat konfigurasi Pet Garden Realms.')
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [isDirty]
  )

  React.useEffect(() => {
    void fetchOverview(false, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Auto-poll live servers & command statuses while viewing the Live tab
  React.useEffect(() => {
    if (activeTab !== 'live') return
    const id = window.setInterval(() => {
      void fetchOverview(false, false)
    }, 6000)
    return () => window.clearInterval(id)
  }, [activeTab, fetchOverview])

  const handleDraftChange = React.useCallback((updater: (prev: PetGardenConfig) => PetGardenConfig) => {
    setDraft((prev) => (prev ? updater(prev) : prev))
    setIsDirty(true)
  }, [])

  const handleSaveConfig = async () => {
    if (!draft) return
    setSaving(true)
    try {
      const res = await petGardenApi.saveConfig(draft)
      setDraft(structuredClone(res.config))
      setIsDirty(false)
      notify('success', `Konfigurasi v${res.configVersion} tersimpan & otomatis di-push ke semua server Roblox aktif!`)
      await fetchOverview(false, false)
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan konfigurasi.')
    } finally {
      setSaving(false)
    }
  }

  const handleResetAll = async () => {
    if (!window.confirm('Reset seluruh balancing & setting Pet Garden Realms kembali ke default bawaan game?')) {
      return
    }
    setSaving(true)
    try {
      const res = await petGardenApi.resetConfig('ALL')
      setDraft(structuredClone(res.config))
      setIsDirty(false)
      notify('success', `Konfigurasi dikembalikan ke default bawaan (v${res.configVersion}).`)
      await fetchOverview(false, false)
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal mereset konfigurasi.')
    } finally {
      setSaving(false)
    }
  }

  const handleExportJson = () => {
    if (!draft) return
    const blob = new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `pet-garden-config-v${overview?.configVersion || 1}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const tabs: Array<{
    id: PetGardenTabId
    label: string
    icon: React.ComponentType<{ className?: string }>
    count?: number
  }> = [
    { id: 'live', label: 'Live Server & Admin', icon: Activity, count: overview?.onlinePlayers.length },
    { id: 'pets', label: 'Pets, Role & 24 Skill', icon: PawPrint, count: 6 },
    { id: 'weights_eggs', label: 'Weight, Mutasi & Telur', icon: Egg, count: 5 },
    { id: 'farming_shop', label: 'Kebun, Toko, Gear & Potion', icon: Sprout },
    { id: 'combat_world', label: 'Senjata, Boss, Upgrade & Cuaca', icon: Swords, count: 8 },
  ]

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-border/80">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-md border border-border/80 bg-card/70 text-emerald-400 flex items-center justify-center shrink-0">
            <PawPrint className="h-4.5 w-4.5" />
          </div>
          <div className="space-y-0.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-lg font-semibold tracking-tight text-foreground">Pet Garden Realms</h1>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <span
                  className={`h-2 w-2 rounded-full ${
                    (overview?.servers.length || 0) > 0 ? 'bg-emerald-500' : 'bg-sky-500'
                  }`}
                />
                {(overview?.servers.length || 0) > 0
                  ? `${overview?.servers.length} Server Online`
                  : 'API Ready · Menunggu Server Roblox'}
              </span>
              {overview && (
                <span className="px-2 py-0.5 rounded bg-secondary text-[11px] font-mono">
                  Config v{overview.configVersion}
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground font-mono truncate">
              Roblox Live Balancing, Eggs, Weights, Pets, Weapons & Remote Admin · PlaceId 90506984885234
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void fetchOverview(true, false)}
            disabled={refreshing}
            className="h-8"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportJson} disabled={!draft} className="h-8">
            <Download className="h-3.5 w-3.5" />
            Export JSON
          </Button>
          <Button variant="outline" size="sm" onClick={handleResetAll} disabled={saving} className="h-8">
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Default
          </Button>
          <Button size="sm" onClick={handleSaveConfig} disabled={saving || !draft} className="h-8">
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Menyimpan...' : isDirty ? 'Simpan & Push Live *' : 'Simpan & Push Live'}
          </Button>
        </div>
      </header>

      {/* Unsaved Changes Floating Bar */}
      {isDirty && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs">
          <span className="text-amber-200 font-medium">
            Ada perubahan setting yang belum disimpan. Klik &ldquo;Simpan &amp; Push Live&rdquo; agar langsung aktif di semua server Roblox!
          </span>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                if (overview) {
                  setDraft(structuredClone(overview.config))
                  setIsDirty(false)
                }
              }}
            >
              Batal
            </Button>
            <Button size="sm" onClick={handleSaveConfig} disabled={saving}>
              <Save className="h-3.5 w-3.5" />
              Simpan & Push Sekarang
            </Button>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs font-medium ${
            toast.type === 'success'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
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

      {/* Error */}
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/10 p-3.5 text-xs text-destructive flex items-center justify-between gap-3"
        >
          <span>{error}</span>
          <Button size="sm" variant="outline" onClick={() => void fetchOverview(true, false)}>
            Coba Lagi
          </Button>
        </div>
      )}

      {/* Sub-Tabs */}
      <nav aria-label="Pet Garden Realms Sections" className="flex items-center gap-1 border-b border-border/80 overflow-x-auto -mt-2">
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
                <span className="font-mono text-[11px] tabular-nums text-muted-foreground">{tab.count}</span>
              )}
            </button>
          )
        })}
      </nav>

      {/* Active Tab Body */}
      {loading || !draft || !overview ? (
        <div className="rounded-lg border border-border/80 bg-card/60 p-12 text-center text-sm text-muted-foreground">
          Memuat sistem kontrol Pet Garden Realms...
        </div>
      ) : (
        <>
          {activeTab === 'live' && (
            <LiveServersTab
              config={draft}
              configVersion={overview.configVersion}
              endpointUrl={overview.endpointUrl}
              apiKeyMasked={overview.apiKeyMasked}
              apiKeyFull={overview.apiKeyFull}
              servers={overview.servers}
              onlinePlayers={overview.onlinePlayers}
              commands={overview.commands}
              onRefresh={() => fetchOverview(false, false)}
              onNotify={notify}
            />
          )}
          {activeTab === 'pets' && <PetsAndSkillsTab draft={draft} onChange={handleDraftChange} />}
          {activeTab === 'weights_eggs' && <WeightEggsMutationsTab draft={draft} onChange={handleDraftChange} />}
          {activeTab === 'farming_shop' && <FarmingShopTab draft={draft} onChange={handleDraftChange} />}
          {activeTab === 'combat_world' && <CombatBossUpgradesTab draft={draft} onChange={handleDraftChange} />}
        </>
      )}
    </div>
  )
}
