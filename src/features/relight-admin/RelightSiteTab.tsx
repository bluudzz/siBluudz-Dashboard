import * as React from 'react'
import { Save } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import type { RelightSiteConfig } from '@/features/relight-app/RelightAccountView'
import { curateImageModels } from '../../../shared/model-catalog.js'
import { RelightR2StorageCard } from './RelightR2StorageCard'
import type { RelightOverviewConfig, RelightOverviewStats } from './types'

interface RelightSiteTabProps {
  config: RelightOverviewConfig | null
  stats?: RelightOverviewStats
  defaultLimitDraft: string
  setDefaultLimitDraft: React.Dispatch<React.SetStateAction<string>>
  imageModelDraft: string
  setImageModelDraft: React.Dispatch<React.SetStateAction<string>>
  siteDraft: RelightSiteConfig
  setSiteDraft: React.Dispatch<React.SetStateAction<RelightSiteConfig>>
  onSaved: () => Promise<void>
  onNotify: (type: 'success' | 'error', message: string) => void
}

export function RelightSiteTab({
  config,
  stats,
  defaultLimitDraft,
  setDefaultLimitDraft,
  imageModelDraft,
  setImageModelDraft,
  siteDraft,
  setSiteDraft,
  onSaved,
  onNotify,
}: RelightSiteTabProps) {
  const [configSaving, setConfigSaving] = React.useState(false)
  const [configMessage, setConfigMessage] = React.useState('')
  const [configError, setConfigError] = React.useState('')

  const curated = curateImageModels(config?.availableImageModels || [])
  const dropdownModels = curated.latest.length > 0 ? curated.latest : curated.all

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
      const msg = 'Seluruh pengaturan web, kebijakan, dan model Relight berhasil disimpan.'
      setConfigMessage(msg)
      onNotify('success', msg)
      await onSaved()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.'
      setConfigError(msg)
      onNotify('error', msg)
    } finally {
      setConfigSaving(false)
    }
  }

  return (
    <div className="space-y-6">
    <section className="rounded-lg border border-border/80 bg-card/60 overflow-hidden">
      <div className="px-5 py-4 border-b border-border/70">
        <h2 className="text-sm font-semibold text-foreground">Pengaturan Web &amp; Kebijakan relight.sibluudz.my.id</h2>
        <p className="text-xs text-muted-foreground mt-0.5">
          Semua perubahan yang disimpan di bawah ini langsung diterapkan ke halaman login, header, studio, dan akun pengguna di{' '}
          <strong>relight.sibluudz.my.id</strong>.
        </p>
      </div>

      <form onSubmit={(e) => void handleSaveConfig(e)}>
        <div className="p-5 space-y-6">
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

          {/* 1. Mesin AI, Kuota & Resolusi */}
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

          {/* 2. Identitas Studio, Pengumuman & Kontak Top-Up */}
          <div className="space-y-3 border-t border-border/70 pt-5">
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

          {/* 3. Kebijakan Fitur & Keamanan Akun */}
          <div className="space-y-3 border-t border-border/70 pt-5">
            <h3 className="text-sm font-semibold text-foreground">3. Kebijakan Fitur &amp; Keamanan Akun</h3>
            <div className="grid gap-3">
              <label className="flex items-start justify-between gap-4 rounded-lg border border-border/80 bg-background/40 p-3.5 cursor-pointer hover:bg-muted/30 transition-colors">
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

              <label className="flex items-start justify-between gap-4 rounded-lg border border-border/80 bg-background/40 p-3.5 cursor-pointer hover:bg-muted/30 transition-colors">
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

              <label className="flex items-start justify-between gap-4 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3.5 cursor-pointer">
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
        </div>

        <div className="px-5 py-3.5 border-t border-border/70 bg-muted/20 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-muted-foreground">
            Perubahan berlaku segera untuk seluruh klien Relight Studio.
          </span>
          <Button type="submit" disabled={configSaving}>
            <Save className="h-4 w-4 mr-1.5" />
            {configSaving ? 'Menyimpan Pengaturan...' : 'Simpan Semua Pengaturan'}
          </Button>
        </div>
      </form>
    </section>

    <RelightR2StorageCard
      r2Storage={config?.r2Storage}
      relightUrl={config?.relightUrl || 'https://relight.sibluudz.my.id'}
      localHistoryCount={stats?.localHistoryCount ?? 0}
      r2HistoryCount={stats?.r2HistoryCount ?? 0}
      onSaved={onSaved}
      onNotify={onNotify}
    />
    </div>
  )
}
