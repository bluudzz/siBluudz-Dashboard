import { Button } from '@/components/ui/Button'
import { Avatar } from '@/components/ui/Avatar'
import { Bot, Gamepad2, Megaphone, Plus, ExternalLink } from 'lucide-react'
import { formatBytes, formatWibDate, type HubOverview } from './api'

export type HubTabId = 'overview' | 'licenses' | 'games' | 'fleet' | 'discord'

interface OverviewTabProps {
  overview: HubOverview | null
  onJumpTab: (tab: HubTabId) => void
}

export function OverviewTab({ overview, onJumpTab }: OverviewTabProps) {
  const stats = overview?.stats || {
    totalKeys: 0,
    activeKeys: 0,
    expiredKeys: 0,
    bannedKeys: 0,
    freeKeys: 0,
    vipKeys: 0,
    lifetimeKeys: 0,
    timedKeys: 0,
    hwidBoundKeys: 0,
    hwidUnlockedKeys: 0,
    totalHwidResets: 0,
    everUsedKeys: 0,
    freeClaimedCount: 0,
    onlineAccounts: 0,
    onlineUniqueKeys: 0,
  }
  const games = overview?.games || []
  const settings = overview?.hubSettings
  const activePlayers = overview?.activePlayers || []
  const recentLicenses = overview?.recentLicenses || []
  const expiredOrBanned = stats.expiredKeys + stats.bannedKeys

  return (
    <div className="space-y-5">
      {/* Unified Metrics Ledger (Zero Icon Tiles / Zero Duplication) */}
      <section
        aria-label="Ringkasan Lisensi dan Pemakaian"
        className="rounded-lg border border-border/80 bg-card/60 overflow-hidden divide-y divide-border/70"
      >
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-border/70">
          <div className="px-5 py-4 space-y-1">
            <p className="text-xs font-medium text-muted-foreground">Sedang Bermain Live</p>
            <p
              className={`text-2xl font-semibold tracking-tight tabular-nums ${
                stats.onlineAccounts > 0 ? 'text-emerald-400' : 'text-foreground'
              }`}
            >
              {stats.onlineAccounts}
            </p>
            <p className="text-[11px] text-muted-foreground tabular-nums">
              {stats.onlineUniqueKeys ?? 0} key online · {stats.everUsedKeys ?? 0} pernah eksekusi
            </p>
          </div>

          <div className="px-5 py-4 space-y-1">
            <p className="text-xs font-medium text-muted-foreground">Key Aktif</p>
            <p className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">
              {stats.activeKeys}
              <span className="text-sm font-normal text-muted-foreground ml-1">/ {stats.totalKeys}</span>
            </p>
            <p className="text-[11px] text-muted-foreground tabular-nums">
              {stats.vipKeys} VIP · {stats.freeKeys} Free · {stats.lifetimeKeys ?? 0} Lifetime
            </p>
          </div>

          <div className="px-5 py-4 space-y-1">
            <p className="text-xs font-medium text-muted-foreground">HWID Terkunci</p>
            <p className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">
              {stats.hwidBoundKeys ?? 0}
            </p>
            <p className="text-[11px] text-muted-foreground tabular-nums">
              {stats.hwidUnlockedKeys ?? 0} kosong · {stats.totalHwidResets ?? 0}x reset
            </p>
          </div>

          <div className="px-5 py-4 space-y-1">
            <p className="text-xs font-medium text-muted-foreground">Expired / Banned</p>
            <p
              className={`text-2xl font-semibold tracking-tight tabular-nums ${
                expiredOrBanned > 0 ? 'text-amber-400' : 'text-muted-foreground'
              }`}
            >
              {expiredOrBanned}
            </p>
            <p className="text-[11px] text-muted-foreground tabular-nums">
              {stats.expiredKeys} exp · {stats.bannedKeys} ban
            </p>
          </div>
        </div>

        <div className="px-5 py-2.5 bg-muted/20 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xs">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-muted-foreground">
            <span>
              Berjangka:{' '}
              <strong className="font-mono font-medium tabular-nums text-foreground">
                {stats.timedKeys ?? 0}
              </strong>
            </span>
            <span>
              Klaim Free 1x:{' '}
              <strong className="font-mono font-medium tabular-nums text-foreground">
                {stats.freeClaimedCount}
              </strong>
            </span>
            <span>
              Total Key:{' '}
              <strong className="font-mono font-medium tabular-nums text-foreground">
                {stats.totalKeys}
              </strong>
            </span>
            <span>
              Pernah Pakai:{' '}
              <strong className="font-mono font-medium tabular-nums text-foreground">
                {stats.everUsedKeys ?? 0}
              </strong>
            </span>
          </div>

          <button
            type="button"
            onClick={() => onJumpTab('licenses')}
            className="text-xs font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          >
            Lihat semua key →
          </button>
        </div>
      </section>

      {/* Asymmetric 12-Column Ops Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Primary Operations Column */}
        <div className="lg:col-span-7 space-y-5">
          {/* Panel 1: Pemain Online Live */}
          <section className="rounded-lg border border-border/80 bg-card/60 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-border/70 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-foreground">
                  Pemain Online Live ({activePlayers.length})
                </h2>
                <p className="text-xs text-muted-foreground">Heartbeat 35d</p>
              </div>
              <Button variant="outline" size="sm" onClick={() => onJumpTab('fleet')} className="h-8 shrink-0">
                <Bot className="h-3.5 w-3.5" />
                Monitor Fleet
              </Button>
            </div>

            {activePlayers.length === 0 ? (
              <div className="px-5 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-2 font-medium text-foreground">
                  <span className="h-2 w-2 rounded-full bg-muted-foreground/60 shrink-0" />
                  0 pemain sedang online
                </span>
                <span className="text-muted-foreground tabular-nums">
                  Total {stats.everUsedKeys ?? 0} key pernah eksekusi di Roblox
                </span>
              </div>
            ) : (
              <div className="divide-y divide-border/60 max-h-72 overflow-y-auto">
                {activePlayers.map((pl) => (
                  <div
                    key={`${pl.key}_${pl.userId}`}
                    className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-muted/20 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar
                        src={pl.avatarUrl || undefined}
                        fallback={(pl.username || 'RB').slice(0, 2).toUpperCase()}
                        className="h-8 w-8 border border-border/80 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
                          <p className="text-xs font-semibold text-foreground truncate">@{pl.username}</p>
                        </div>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {pl.discordDisplayName || (pl.discordUsername ? `@${pl.discordUsername}` : pl.discordId || 'Unassigned')}{' '}
                          · <code className="font-mono">{pl.key}</code>
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="text-xs font-mono font-medium tabular-nums text-foreground">
                        {Number(pl.shekels || 0).toLocaleString('id-ID')} Sheckles
                      </p>
                      <p className="text-[11px] text-muted-foreground">{pl.tier}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Panel 2: License Key Terbaru */}
          <section className="rounded-lg border border-border/80 bg-card/60 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-border/70 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-foreground">
                  License Key Terbaru ({recentLicenses.length})
                </h2>
                <p className="text-xs text-muted-foreground truncate">
                  Pemilik Discord, status Roblox, HWID &amp; masa aktif
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={() => onJumpTab('licenses')} className="h-8 shrink-0">
                Kelola Key
              </Button>
            </div>

            {recentLicenses.length === 0 ? (
              <p className="text-xs text-muted-foreground py-6 px-5 text-center">
                Belum ada license key terdaftar.
              </p>
            ) : (
              <div className="divide-y divide-border/60 max-h-80 overflow-y-auto">
                {recentLicenses.map((lic) => {
                  const statusDot =
                    lic.effectiveStatus === 'active'
                      ? 'bg-emerald-500'
                      : lic.effectiveStatus === 'banned'
                        ? 'bg-rose-500'
                        : 'bg-amber-400'
                  const statusTextClass =
                    lic.effectiveStatus === 'active'
                      ? 'text-emerald-400'
                      : lic.effectiveStatus === 'banned'
                        ? 'text-rose-400'
                        : 'text-amber-400'
                  const statusLabel =
                    lic.effectiveStatus === 'active'
                      ? 'Active'
                      : lic.effectiveStatus === 'banned'
                        ? 'Banned'
                        : 'Expired'

                  return (
                    <div
                      key={lic.key}
                      className="px-5 py-3 flex items-center justify-between gap-3 text-xs hover:bg-muted/20 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar
                          src={lic.discordAvatarUrl || undefined}
                          fallback={(lic.discordDisplayName || lic.discordUsername || lic.discordId || 'DC')
                            .slice(0, 2)
                            .toUpperCase()}
                          className="h-8 w-8 border border-border/80 shrink-0"
                        />
                        <div className="min-w-0 space-y-0.5">
                          <p className="font-medium text-foreground truncate">
                            {lic.discordDisplayName ||
                              lic.discordUsername ||
                              (lic.discordId && lic.discordId !== 'unassigned' ? `ID ${lic.discordId}` : 'Unassigned')}{' '}
                            {lic.discordUsername && (
                              <span className="font-normal text-muted-foreground">@{lic.discordUsername}</span>
                            )}
                          </p>
                          <p className="text-[11px] font-mono text-muted-foreground truncate">
                            {lic.key} · Roblox: {lic.robloxUsername ? `@${lic.robloxUsername}` : '—'}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-0.5 shrink-0 text-right">
                        <div className="flex items-center gap-2.5">
                          <span className="text-[11px] text-muted-foreground">
                            HWID: {lic.hwid ? 'Locked' : 'Free'}
                          </span>
                          <span className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${statusTextClass}`}>
                            <span className={`h-1.5 w-1.5 rounded-full ${statusDot}`} />
                            {statusLabel}
                          </span>
                        </div>
                        <span className="text-[11px] text-muted-foreground tabular-nums">
                          {formatWibDate(lic.expiresAt)}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right Secondary Operations Column */}
        <div className="lg:col-span-5 space-y-5">
          {/* Panel 3: Status Script Multi-Game */}
          <section className="rounded-lg border border-border/80 bg-card/60 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-border/70 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-foreground">Status Script Multi-Game</h2>
                <p className="text-xs text-muted-foreground truncate">Sinkron #status-server Discord</p>
              </div>
              <Button variant="outline" size="sm" onClick={() => onJumpTab('games')} className="h-8 shrink-0">
                <Gamepad2 className="h-3.5 w-3.5" />
                Kelola Game
              </Button>
            </div>

            {games.length === 0 ? (
              <p className="text-xs text-muted-foreground py-6 px-5 text-center">Belum ada game terdaftar.</p>
            ) : (
              <div className="divide-y divide-border/60">
                {games.map((g) => {
                  const eff = g.status === 'auto' ? (overview?.ok ? 'online' : 'offline') : g.status
                  const dotClass =
                    eff === 'online' ? 'bg-emerald-500' : eff === 'updating' ? 'bg-amber-400' : 'bg-rose-500'
                  const textClass =
                    eff === 'online' ? 'text-emerald-400' : eff === 'updating' ? 'text-amber-400' : 'text-rose-400'
                  const label = eff === 'online' ? 'Online' : eff === 'updating' ? 'Updating' : 'Offline'

                  return (
                    <div
                      key={g.id}
                      className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-muted/20 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className={`h-2 w-2 rounded-full shrink-0 ${dotClass}`} />
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-foreground truncate">{g.name}</p>
                          <p className="text-[11px] text-muted-foreground truncate">
                            <span className="font-mono">{g.version || '—'}</span>
                            {g.note ? ` · ${g.note}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0 text-xs">
                        {g.status === 'auto' && (
                          <span className="text-[11px] font-mono text-muted-foreground">Auto</span>
                        )}
                        <span className={`font-medium ${textClass}`}>{label}</span>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>

          {/* Panel 4: Status Server & Aksi Cepat */}
          <section className="rounded-lg border border-border/80 bg-card/60 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-border/70">
              <h2 className="text-sm font-semibold text-foreground">Status Server &amp; Aksi Cepat</h2>
              <p className="text-xs text-muted-foreground">Kesiapan payload terproteksi &amp; pintasan admin</p>
            </div>

            <div className="divide-y divide-border/60 text-xs">
              <div className="px-5 py-2.5 flex items-center justify-between gap-3">
                <span className="text-muted-foreground">Master Script</span>
                {overview?.scriptReady ? (
                  <span className="font-mono font-medium tabular-nums text-emerald-400">
                    {formatBytes(overview.scriptMeta?.size)}
                  </span>
                ) : (
                  <span className="font-medium text-rose-400">Belum Build</span>
                )}
              </div>

              <div className="px-5 py-2.5 flex items-center justify-between gap-3">
                <span className="text-muted-foreground">Loader Script</span>
                {overview?.loaderReady ? (
                  <span className="font-mono font-medium tabular-nums text-emerald-400">
                    {formatBytes(overview.loaderMeta?.size)}
                  </span>
                ) : (
                  <span className="font-medium text-rose-400">Belum Build</span>
                )}
              </div>

              {overview?.scriptMeta?.updatedAt && (
                <div className="px-5 py-2.5 flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">Update Build</span>
                  <span className="font-mono tabular-nums text-foreground">
                    {formatWibDate(overview.scriptMeta.updatedAt)}
                  </span>
                </div>
              )}

              {settings && (
                <div className="px-5 py-2.5 flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">Mode Maintenance</span>
                  <span
                    className={`font-medium ${
                      settings.maintenanceMode ? 'text-rose-400' : 'text-emerald-400'
                    }`}
                  >
                    {settings.maintenanceMode ? 'Aktif' : 'Normal'}
                  </span>
                </div>
              )}
            </div>

            <div className="p-4 border-t border-border/70 space-y-2">
              <Button onClick={() => onJumpTab('licenses')} className="w-full justify-start h-9 text-xs">
                <Plus className="h-3.5 w-3.5" />
                Generate / Kelola Key
              </Button>
              <Button variant="outline" onClick={() => onJumpTab('fleet')} className="w-full justify-start h-8 text-xs">
                <Bot className="h-3.5 w-3.5" />
                Remote Config &amp; Monitor Bot
              </Button>
              <Button variant="outline" onClick={() => onJumpTab('discord')} className="w-full justify-start h-8 text-xs">
                <Megaphone className="h-3.5 w-3.5" />
                Pengumuman &amp; AutoMod Discord
              </Button>
              <a
                href={overview?.serverUrl || 'https://api.sibluudz.my.id'}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-8 w-full items-center justify-start gap-2 rounded-md border border-border/80 bg-transparent px-3 text-xs font-medium text-muted-foreground hover:bg-muted/30 hover:text-foreground transition-colors"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Buka Web Remote User
              </a>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
