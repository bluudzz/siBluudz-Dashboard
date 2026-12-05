import * as React from 'react'
import { Check, Cloud, Copy, HardDriveUpload, PlugZap, Save } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import type { RelightCloudProvider, RelightR2Config } from './types'

interface RelightR2StorageCardProps {
  r2Storage?: RelightR2Config
  relightUrl: string
  localHistoryCount: number
  r2HistoryCount: number
  onSaved: () => Promise<void>
  onNotify: (type: 'success' | 'error', message: string) => void
}

const PROVIDER_META: Record<
  RelightCloudProvider,
  { label: string; shortLabel: string; badge: string }
> = {
  b2: {
    label: 'Backblaze B2',
    shortLabel: 'Backblaze B2 (Gratis 10 GB · Tanpa CC)',
    badge: 'Backblaze B2',
  },
  r2: {
    label: 'Cloudflare R2',
    shortLabel: 'Cloudflare R2',
    badge: 'Cloudflare R2',
  },
  s3: {
    label: 'S3 Lainnya',
    shortLabel: 'S3 Lainnya',
    badge: 'Cloud S3',
  },
}

export function RelightR2StorageCard({
  r2Storage,
  relightUrl,
  localHistoryCount,
  r2HistoryCount,
  onSaved,
  onNotify,
}: RelightR2StorageCardProps) {
  const [providerDraft, setProviderDraft] = React.useState<RelightCloudProvider | null>(null)
  const [enabledDraft, setEnabledDraft] = React.useState<boolean | null>(null)
  const [accountIdDraft, setAccountIdDraft] = React.useState<string | null>(null)
  const [endpointDraft, setEndpointDraft] = React.useState<string | null>(null)
  const [regionDraft, setRegionDraft] = React.useState<string | null>(null)
  const [bucketNameDraft, setBucketNameDraft] = React.useState<string | null>(null)
  const [accessKeyIdDraft, setAccessKeyIdDraft] = React.useState<string | null>(null)
  const [secretAccessKey, setSecretAccessKey] = React.useState('')
  const [publicBaseUrlDraft, setPublicBaseUrlDraft] = React.useState<string | null>(null)
  const [prefixDraft, setPrefixDraft] = React.useState<string | null>(null)

  const [testing, setTesting] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const [migrating, setMigrating] = React.useState(false)
  const [statusError, setStatusError] = React.useState('')
  const [statusMessage, setStatusMessage] = React.useState('')
  const [corsOpen, setCorsOpen] = React.useState(false)
  const [copiedCors, setCopiedCors] = React.useState(false)

  const provider: RelightCloudProvider =
    providerDraft ?? (r2Storage?.configured ? r2Storage.provider : 'b2')
  const enabled = enabledDraft ?? Boolean(r2Storage?.enabled)
  const accountId = accountIdDraft ?? (r2Storage?.accountId || '')
  const endpoint = endpointDraft ?? (r2Storage?.endpoint || '')
  const region = regionDraft ?? (r2Storage?.region || '')
  const bucketName = bucketNameDraft ?? (r2Storage?.bucketName || '')
  const accessKeyId = accessKeyIdDraft ?? (r2Storage?.accessKeyId || '')
  const publicBaseUrl = publicBaseUrlDraft ?? (r2Storage?.publicBaseUrl || '')
  const prefix = prefixDraft ?? (r2Storage?.prefix || 'relight-history')

  const resetDrafts = () => {
    setProviderDraft(null)
    setEnabledDraft(null)
    setAccountIdDraft(null)
    setEndpointDraft(null)
    setRegionDraft(null)
    setBucketNameDraft(null)
    setAccessKeyIdDraft(null)
    setPublicBaseUrlDraft(null)
    setPrefixDraft(null)
    setSecretAccessKey('')
  }

  const buildPayload = () => ({
    provider,
    enabled,
    accountId: provider === 'r2' ? accountId.trim() : '',
    endpoint: provider === 'r2' ? '' : endpoint.trim(),
    region: provider === 'r2' ? 'auto' : region.trim(),
    bucketName: bucketName.trim(),
    accessKeyId: accessKeyId.trim(),
    ...(secretAccessKey.trim() ? { secretAccessKey: secretAccessKey.trim() } : {}),
    publicBaseUrl: publicBaseUrl.trim(),
    prefix: prefix.trim() || 'relight-history',
  })

  const activeProviderLabel = PROVIDER_META[r2Storage?.provider || provider].label

  const handleTest = async () => {
    if (testing) return
    setTesting(true)
    setStatusError('')
    setStatusMessage('')
    try {
      const res = await fetch('/api/admin/relight/r2/test', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildPayload()),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'Uji koneksi storage cloud gagal.')
      const msg = data?.message || 'Koneksi storage cloud berhasil.'
      setStatusMessage(msg)
      onNotify('success', msg)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Uji koneksi storage cloud gagal.'
      setStatusError(msg)
      onNotify('error', msg)
    } finally {
      setTesting(false)
    }
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving) return
    setSaving(true)
    setStatusError('')
    setStatusMessage('')
    try {
      const res = await fetch('/api/admin/relight/r2/config', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildPayload()),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'Gagal menyimpan pengaturan storage cloud.')
      resetDrafts()
      const savedLabel = PROVIDER_META[provider].label
      const msg = enabled
        ? `${savedLabel} disimpan dan aktif untuk seluruh hasil Relight baru.`
        : `Pengaturan ${savedLabel} disimpan (mode penyimpanan saat ini: Lokal VPS).`
      setStatusMessage(msg)
      onNotify('success', msg)
      await onSaved()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan pengaturan storage cloud.'
      setStatusError(msg)
      onNotify('error', msg)
    } finally {
      setSaving(false)
    }
  }

  const handleMigrate = async () => {
    if (migrating) return
    setMigrating(true)
    setStatusError('')
    setStatusMessage('')
    try {
      const res = await fetch('/api/admin/relight/r2/migrate', {
        method: 'POST',
        credentials: 'same-origin',
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'Gagal memigrasikan riwayat lokal ke cloud.')
      const msg =
        data.failed > 0
          ? `${data.migrated} foto dipindahkan ke cloud, ${data.failed} gagal.`
          : `${data.migrated} foto riwayat lokal berhasil dipindahkan ke ${activeProviderLabel}.`
      setStatusMessage(msg)
      onNotify(data.failed > 0 ? 'error' : 'success', msg)
      await onSaved()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memigrasikan riwayat lokal ke cloud.'
      setStatusError(msg)
      onNotify('error', msg)
    } finally {
      setMigrating(false)
    }
  }

  const originForCors = (relightUrl || 'https://relight.sibluudz.my.id').replace(/\/+$/, '')
  const corsJson = JSON.stringify(
    provider === 'b2'
      ? [
          {
            corsRuleName: 'relightStudioAccess',
            allowedOrigins: [originForCors],
            allowedOperations: ['s3_get', 's3_head'],
            allowedHeaders: ['*'],
            maxAgeSeconds: 86400,
          },
        ]
      : [
          {
            AllowedOrigins: [originForCors],
            AllowedMethods: ['GET', 'HEAD'],
            AllowedHeaders: ['*'],
            MaxAgeSeconds: 86400,
          },
        ],
    null,
    2
  )

  const handleCopyCors = async () => {
    try {
      await navigator.clipboard.writeText(corsJson)
      setCopiedCors(true)
      window.setTimeout(() => setCopiedCors(false), 2000)
    } catch {
      onNotify('error', 'Gagal menyalin aturan CORS ke clipboard.')
    }
  }

  const isActive = Boolean(r2Storage?.active)
  const activeBadgeLabel = PROVIDER_META[r2Storage?.provider || 'r2'].badge

  return (
    <section className="rounded-lg border border-border/80 bg-card/60 overflow-hidden">
      <div className="px-5 py-4 border-b border-border/70 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Cloud className="h-4 w-4 text-foreground" />
            <h2 className="text-sm font-semibold text-foreground">
              Penyimpanan Cloud S3 / Backblaze B2 / Cloudflare R2
            </h2>
          </div>
          <p className="text-xs text-muted-foreground">
            Simpan foto Before / After di cloud S3 (mendukung Backblaze B2 gratis 10 GB tanpa kartu kredit, Cloudflare R2, atau S3 kompatibel) agar tab Riwayat &amp; unduhan dimuat cepat tanpa membebani VPS.
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
            isActive
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-border/80 bg-muted/40 text-muted-foreground'
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-muted-foreground'}`}
          />
          {isActive
            ? `${activeBadgeLabel} Aktif (${r2Storage?.deliveryMode === 'public' ? 'Public CDN' : 'Presigned Privat'})`
            : 'Penyimpanan Lokal VPS'}
        </span>
      </div>

      <form onSubmit={(e) => void handleSave(e)}>
        <div className="p-5 space-y-5">
          {statusError && (
            <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs sm:text-sm text-destructive">
              {statusError}
            </div>
          )}
          {statusMessage && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs sm:text-sm text-emerald-700 dark:text-emerald-300">
              {statusMessage}
            </div>
          )}

          {/* Provider Switcher */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">Pilih Provider Penyimpanan Cloud</label>
            <div className="grid gap-2 sm:grid-cols-3">
              {(['b2', 'r2', 's3'] as RelightCloudProvider[]).map((item) => {
                const selected = provider === item
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => {
                      setProviderDraft(item)
                      setStatusError('')
                      setStatusMessage('')
                    }}
                    className={`rounded-lg border px-3 py-2.5 text-left text-xs font-medium transition-colors cursor-pointer ${
                      selected
                        ? 'border-primary bg-primary/10 text-foreground'
                        : 'border-border/80 bg-background/40 text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {PROVIDER_META[item].shortLabel}
                  </button>
                )
              })}
            </div>
          </div>

          <label className="flex items-start justify-between gap-4 rounded-lg border border-border/80 bg-background/40 p-3.5 cursor-pointer hover:bg-muted/30 transition-colors">
            <div>
              <div className="text-sm font-semibold text-foreground">
                Aktifkan Penyimpanan {PROVIDER_META[provider].label}
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Saat aktif, hasil Relight baru langsung diunggah ke cloud. Riwayat lama yang masih di VPS tetap bisa diakses atau dipindahkan lewat tombol migrasi.
              </p>
            </div>
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabledDraft(e.target.checked)}
              className="mt-1 h-4 w-4 accent-primary"
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            {provider === 'r2' ? (
              <div className="grid gap-1.5">
                <label className="text-xs font-semibold text-foreground">Cloudflare Account ID</label>
                <Input
                  value={accountId}
                  onChange={(e) => setAccountIdDraft(e.target.value)}
                  placeholder="contoh: 9f8a7b6c5d4e3f2a1b0c9d8e7f6a5b4c"
                  className="font-mono text-xs"
                />
              </div>
            ) : (
              <>
                <div className="grid gap-1.5">
                  <label className="text-xs font-semibold text-foreground">
                    {provider === 'b2' ? 'Endpoint S3 Backblaze B2' : 'Endpoint S3'}
                  </label>
                  <Input
                    value={endpoint}
                    onChange={(e) => setEndpointDraft(e.target.value)}
                    placeholder={
                      provider === 'b2'
                        ? 'https://s3.us-west-004.backblazeb2.com'
                        : 'https://s3.ap-southeast-1.amazonaws.com'
                    }
                    className="font-mono text-xs"
                  />
                </div>

                <div className="grid gap-1.5">
                  <label className="text-xs font-semibold text-foreground">Region (Opsional untuk B2)</label>
                  <Input
                    value={region === 'auto' && provider === 'b2' ? '' : region}
                    onChange={(e) => setRegionDraft(e.target.value)}
                    placeholder="otomatis dari endpoint, mis. us-west-004"
                    className="font-mono text-xs"
                  />
                </div>
              </>
            )}

            <div className="grid gap-1.5">
              <label className="text-xs font-semibold text-foreground">
                {provider === 'r2' ? 'Nama Bucket R2' : 'Nama Bucket'}
              </label>
              <Input
                value={bucketName}
                onChange={(e) => setBucketNameDraft(e.target.value)}
                placeholder="contoh: sibluudz-relight"
                className="font-mono text-xs"
              />
            </div>

            <div className="grid gap-1.5">
              <label className="text-xs font-semibold text-foreground">
                {provider === 'b2' ? 'Key ID (Application Key ID)' : 'Access Key ID'}
              </label>
              <Input
                value={accessKeyId}
                onChange={(e) => setAccessKeyIdDraft(e.target.value)}
                placeholder={provider === 'b2' ? 'contoh: 005a1b2c3d4e5f0000000001' : 'Masukkan Access Key ID'}
                className="font-mono text-xs"
              />
            </div>

            <div className="grid gap-1.5">
              <label className="text-xs font-semibold text-foreground">
                {provider === 'b2' ? 'Application Key (Secret)' : 'Secret Access Key'}
                {r2Storage?.hasSecretAccessKey && (
                  <span className="ml-2 font-normal text-muted-foreground font-mono">
                    (tersimpan {r2Storage.secretAccessKeyMask})
                  </span>
                )}
              </label>
              <Input
                type="password"
                value={secretAccessKey}
                onChange={(e) => setSecretAccessKey(e.target.value)}
                placeholder={
                  r2Storage?.hasSecretAccessKey
                    ? 'Biarkan kosong untuk tetap memakai kunci tersimpan'
                    : 'Masukkan Secret / Application Key'
                }
                className="font-mono text-xs"
              />
            </div>

            <div className="grid gap-1.5">
              <label className="text-xs font-semibold text-foreground">
                Public URL / Custom Domain (Opsional)
              </label>
              <Input
                value={publicBaseUrl}
                onChange={(e) => setPublicBaseUrlDraft(e.target.value)}
                placeholder="Kosongkan agar privat via Presigned URL"
                className="font-mono text-xs"
              />
              <span className="text-[11px] text-muted-foreground">
                {provider === 'b2'
                  ? 'Untuk Backblaze B2 gratis tanpa CC, biarkan bucket Privat & kosongkan kolom ini — foto dimuat langsung lewat Presigned URL (berlaku 2 jam).'
                  : 'Kosongkan bila bucket privat — sistem otomatis membuat Presigned URL langsung (berlaku 2 jam).'}
              </span>
            </div>

            <div className="grid gap-1.5">
              <label className="text-xs font-semibold text-foreground">Prefix Folder Objek (Opsional)</label>
              <Input
                value={prefix}
                onChange={(e) => setPrefixDraft(e.target.value)}
                placeholder="relight-history"
                className="font-mono text-xs"
              />
              <span className="text-[11px] text-muted-foreground tabular-nums">
                Arsip saat ini: {r2HistoryCount} di Cloud · {localHistoryCount} di VPS lokal
              </span>
            </div>
          </div>

          {/* Collapsible CORS snippet */}
          <div className="rounded-lg border border-border/70 bg-muted/20 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setCorsOpen((prev) => !prev)}
                className="text-xs font-medium text-foreground hover:underline cursor-pointer text-left"
              >
                {corsOpen ? '▾' : '▸'} Aturan CORS Bucket (Opsional — agar tombol Unduh &amp; Buka di Studio langsung dari Cloud)
              </button>
              {corsOpen && (
                <Button type="button" size="sm" variant="outline" onClick={() => void handleCopyCors()}>
                  {copiedCors ? <Check className="h-3.5 w-3.5 mr-1" /> : <Copy className="h-3.5 w-3.5 mr-1" />}
                  {copiedCors ? 'Tersalin' : 'Salin JSON CORS'}
                </Button>
              )}
            </div>
            {corsOpen && (
              <div className="mt-2 space-y-1.5">
                <p className="text-[11px] text-muted-foreground">
                  {provider === 'b2'
                    ? 'Di Backblaze B2 → Bucket → CORS Rules, atau pakai B2 CLI / default bawaan (tanpa CORS pun tampilan gambar tetap langsung lewat B2 dan tombol Unduh otomatis fallback ke server):'
                    : 'Tempel JSON ini di Settings → CORS Policy bucket (tanpa CORS pun tampilan gambar tetap langsung lewat cloud dan tombol Unduh otomatis fallback ke server):'}
                </p>
                <pre className="rounded-md bg-background/80 border border-border/70 p-2.5 text-[11px] font-mono overflow-x-auto text-foreground">
                  {corsJson}
                </pre>
              </div>
            )}
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-border/70 bg-muted/20 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={testing || saving || migrating}
              onClick={() => void handleTest()}
            >
              <PlugZap className="h-4 w-4 mr-1.5" />
              {testing ? 'Menguji Koneksi...' : 'Uji Koneksi'}
            </Button>

            {localHistoryCount > 0 && (
              <Button
                type="button"
                variant="outline"
                disabled={!isActive || migrating || saving || testing}
                onClick={() => void handleMigrate()}
                title={
                  isActive
                    ? `Pindahkan ${localHistoryCount} riwayat lokal ke ${activeProviderLabel}`
                    : 'Aktifkan dan simpan konfigurasi cloud terlebih dahulu sebelum migrasi'
                }
              >
                <HardDriveUpload className="h-4 w-4 mr-1.5" />
                {migrating
                  ? 'Memigrasikan...'
                  : `Migrasi ${localHistoryCount} Riwayat Lokal ke Cloud`}
              </Button>
            )}
          </div>

          <Button type="submit" disabled={saving || migrating}>
            <Save className="h-4 w-4 mr-1.5" />
            {saving ? 'Menyimpan...' : 'Simpan Konfigurasi'}
          </Button>
        </div>
      </form>
    </section>
  )
}
