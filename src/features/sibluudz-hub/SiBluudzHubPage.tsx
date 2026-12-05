import * as React from 'react'
import { Button } from '@/components/ui/Button'
import {
  Gamepad2,
  KeyRound,
  LayoutDashboard,
  Bot,
  Shield,
  RefreshCw,
  Copy,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react'
import {
  hubApi,
  type HubOverview,
  type HubLicensesResponse,
  type HubFleetResponse,
  type HubDiscordResponse,
} from './api'
import { OverviewTab, type HubTabId } from './OverviewTab'
import { LicensesTab } from './LicensesTab'
import { GamesTab } from './GamesTab'
import { FleetTab } from './FleetTab'
import { DiscordSettingsTab } from './DiscordSettingsTab'

export function SiBluudzHubPage() {
  const [activeSubTab, setActiveSubTab] = React.useState<HubTabId>('overview')
  const [loading, setLoading] = React.useState(true)
  const [refreshing, setRefreshing] = React.useState(false)
  const [loadError, setLoadError] = React.useState('')

  const [overview, setOverview] = React.useState<HubOverview | null>(null)
  const [licensesData, setLicensesData] = React.useState<HubLicensesResponse | null>(null)
  const [fleetData, setFleetData] = React.useState<HubFleetResponse | null>(null)
  const [discordData, setDiscordData] = React.useState<HubDiscordResponse | null>(null)

  const [toast, setToast] = React.useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const toastTimerRef = React.useRef<number | null>(null)

  const notify = React.useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message })
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => setToast(null), 5000)
  }, [])

  const fetchAll = React.useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true)
    setLoadError('')
    try {
      const [ov, lic, fl, dc] = await Promise.all([
        hubApi.getOverview(),
        hubApi.getLicenses(),
        hubApi.getFleet(),
        hubApi.getDiscord(),
      ])
      setOverview(ov)
      setLicensesData(lic)
      setFleetData(fl)
      setDiscordData(dc)
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal memuat data siBluudz Hub.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  React.useEffect(() => {
    void fetchAll(false)
  }, [fetchAll])

  const serverUrl = overview?.serverUrl || licensesData?.serverUrl || 'https://api.sibluudz.my.id'

  const handleCopyLoader = async () => {
    try {
      await navigator.clipboard.writeText(`getgenv().Key = "MASUKKAN_KEY_ANDA"\nloadstring(game:HttpGet("${serverUrl}/loader.lua"))()`)
      notify('success', 'Template Script Loader Roblox disalin ke clipboard.')
    } catch {
      notify('error', 'Gagal menyalin template loader.')
    }
  }

  const tabs: Array<{ id: HubTabId; label: string; icon: React.ComponentType<{ className?: string }>; count?: number }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'licenses', label: 'License Keys', icon: KeyRound, count: licensesData?.licenses.length ?? overview?.stats.totalKeys },
    { id: 'games', label: 'Multi-Game Status', icon: Gamepad2, count: overview?.games.length },
    { id: 'fleet', label: 'Fleet & Script', icon: Bot, count: fleetData?.instances.length ?? overview?.stats.onlineAccounts },
    { id: 'discord', label: 'Discord & Settings', icon: Shield },
  ]

  const hostLabel = serverUrl.replace(/^https?:\/\//, '')

  return (
    <div className="space-y-5">
      {/* Flat Ops Header */}
      <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-border/80">
        <div className="flex items-center gap-3">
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
              <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z" />
              <path d="M12 12l8-4.5" />
              <path d="M12 12v9" />
              <path d="M12 12L4 7.5" />
            </svg>
          </div>
          <div className="space-y-0.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-lg font-semibold tracking-tight text-foreground">
                siBluudz Hub
              </h1>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <span
                  className={`h-2 w-2 rounded-full ${
                    overview?.ok ? 'bg-emerald-500' : 'bg-rose-500'
                  }`}
                />
                {overview?.ok ? 'API Connected' : 'Disconnected'}
              </span>
            </div>
            <p className="text-xs text-muted-foreground font-mono truncate">
              Master Admin · {hostLabel}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void fetchAll(true)} disabled={refreshing} className="h-8">
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button variant="outline" size="sm" onClick={handleCopyLoader} className="h-8">
            <Copy className="h-3.5 w-3.5" />
            Copy Loader
          </Button>
          <a
            href={serverUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Web Remote
          </a>
        </div>
      </header>

      {/* Toast Banner */}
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
            {toast.type === 'success' ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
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
      {loadError && (
        <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-3.5 text-xs text-destructive flex items-center justify-between gap-3">
          <span>{loadError}</span>
          <Button size="sm" variant="outline" onClick={() => void fetchAll(true)}>
            Coba Lagi
          </Button>
        </div>
      )}

      {/* Ruled Underline Sub-Tabs */}
      <nav aria-label="siBluudz Hub Sections" className="flex items-center gap-1 border-b border-border/80 overflow-x-auto -mt-2">
        {tabs.map((tab) => {
          const Icon = tab.icon
          const active = activeSubTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubTab(tab.id)}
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

      {/* Content */}
      {loading ? (
        <div className="rounded-lg border border-border/80 bg-card/60 p-12 text-center text-sm text-muted-foreground">
          Memuat data siBluudz Hub Control Center...
        </div>
      ) : (
        <>
          {activeSubTab === 'overview' && <OverviewTab overview={overview} onJumpTab={setActiveSubTab} />}
          {activeSubTab === 'licenses' && (
            <LicensesTab
              licenses={licensesData?.licenses || []}
              freeClaimedUsers={licensesData?.freeClaimedUsers || {}}
              serverUrl={serverUrl}
              onRefresh={() => fetchAll(false)}
              onNotify={notify}
            />
          )}
          {activeSubTab === 'games' && (
            <GamesTab
              games={overview?.games || []}
              apiOk={Boolean(overview?.ok)}
              onRefresh={() => fetchAll(false)}
              onNotify={notify}
            />
          )}
          {activeSubTab === 'fleet' && (
            <FleetTab
              fleet={fleetData}
              serverUrl={serverUrl}
              onRefresh={() => fetchAll(false)}
              onNotify={notify}
            />
          )}
          {activeSubTab === 'discord' && (
            <DiscordSettingsTab
              guilds={discordData?.guilds || overview?.guilds || {}}
              discordTokenConfigured={Boolean(discordData?.discordTokenConfigured ?? overview?.discordTokenConfigured)}
              hubSettings={overview?.hubSettings || null}
              onRefresh={() => fetchAll(false)}
              onNotify={notify}
            />
          )}
        </>
      )}
    </div>
  )
}
