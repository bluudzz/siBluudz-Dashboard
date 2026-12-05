import * as React from 'react'
import { Check, Cloud, Copy, HardDriveUpload, PlugZap, Save } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import type { RelightR2Config } from './types'

interface RelightR2StorageCardProps {
  r2Storage?: RelightR2Config
  relightUrl: string
  localHistoryCount: number
  r2HistoryCount: number
  onSaved: () => Promise<void>
  onNotify: (type: 'success' | 'error', message: string) => void
}

export function RelightR2StorageCard({
  r2Storage,
  relightUrl,
  localHistoryCount,
  r2HistoryCount,
  onSaved,
  onNotify,
}: RelightR2StorageCardProps) {
  const [enabledDraft, setEnabledDraft] = React.useState<boolean | null>(null)
  const [accountIdDraft, setAccountIdDraft] = React.useState<string | null>(null)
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

  const enabled = enabledDraft ?? Boolean(r2Storage?.enabled)
  const accountId = accountIdDraft ?? (r2Storage?.accountId || '')
  const bucketName = bucketNameDraft ?? (r2Storage?.bucketName || '')
  const accessKeyId = accessKeyIdDraft ?? (r2Storage?.accessKeyId || '')
  const publicBaseUrl = publicBaseUrlDraft ?? (r2Storage?.publicBaseUrl || '')
  const prefix = prefixDraft ?? (r2Storage?.prefix || 'relight-history')

  const resetDrafts = () => {
    setEnabledDraft(null)
    setAccountIdDraft(null)
    setBucketNameDraft(null)
    setAccessKeyIdDraft(null)
    setPublicBaseUrlDraft(null)
    setPrefixDraft(null)
    setSecretAccessKey('')
  }

  const buildPayload = () => ({
    enabled,
    accountId: accountId.trim(),
    bucketName: bucketName.trim(),
    accessKeyId: accessKeyId.trim(),
    ...(secretAccessKey.trim() ? { secretAccessKey: secretAccessKey.trim() } : {}),
    publicBaseUrl: publicBaseUrl.trim(),
    prefix: prefix.trim() || 'relight-history',
  })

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
      if (!res.ok) throw new Error(data?.error || 'Uji koneksi Cloudflare R2 gagal.')
      const msg = data?.message || 'Koneksi Cloudflare R2 berhasil.'
      setStatusMessage(msg)
      onNotify('success', msg)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Uji koneksi Cloudflare R2 gagal.'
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
      if (!res.ok) throw new Error(data?.error || 'Gagal menyimpan pengaturan Cloudflare R2.')
      resetDrafts()
      const msg = enabled
        ? 'Cloudflare R2 disimpan dan aktif untuk seluruh hasil Relight baru.'
        : 'Pengaturan Cloudflare R2 disimpan (mode penyimpanan saat ini: Lokal VPS).'
      setStatusMessage(msg)
      onNotify('success', msg)
      await onSaved()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan pengaturan Cloudflare R2.'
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
      if (!res.ok) throw new Error(data?.error || 'Gagal memigrasikan riwayat lokal ke R2.')
      const msg =
        data.failed > 0
          ? `${data.migrated} foto dipindahkan ke R2, ${data.failed} gagal.`
          : `${data.migrated} foto riwayat lokal berhasil dipindahkan ke Cloudflare R2.`
      setStatusMessage(msg)
      onNotify(data.failed > 0 ? 'error' : 'success', msg)
      await onSaved()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memigrasikan riwayat lokal ke R2.'
      setStatusError(msg)
      onNotify('error', msg)
    } finally {
      setMigrating(false)
    }
  }

  const originForCors = (relightUrl || 'https://relight.sibluudz.my.id').replace(/\/+$/, '')
  const corsJson = JSON.stringify(
    [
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

  return (
    <section className="rounded-lg border border-border/80 bg-card/60 overflow-hidden">
      <div className="px-5 py-4 border-b border-border/70 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Cloud className="h-4 w-4 text-foreground" />
            <h2 className="text-sm font-semibold text-foreground">
              Penyimpanan Cloud Cloudflare R2 (Riwayat &amp; Hasil Foto)
            </h2>
          </div>
          <p className="text-xs text-muted-foreground">
            Simpan foto Before / After langsung di Cloudflare R2 agar tab Riwayat &amp; unduhan dimuat cepat lewat jaringan CDN Cloudflare tanpa membebani VPS.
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
            ? `R2 Aktif (${r2Storage?.deliveryMode === 'public' ? 'Public CDN' : 'Presigned Privat'})`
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

          <label className="flex items-start justify-between gap-4 rounded-lg border border-border/80 bg-background/40 p-3.5 cursor-pointer hover:bg-muted/30 transition-colors">
            <div>
              <div className="text-sm font-semibold text-foreground">
                Aktifkan Penyimpanan Cloudflare R2
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Saat aktif, hasil Relight baru langsung diunggah ke bucket R2. Riwayat lama yang masih di VPS tetap bisa diakses atau dipindahkan lewat tombol migrasi.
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
            <div className="grid gap-1.5">
              <label className="text-xs font-semibold text-foreground">Cloudflare Account ID</label>
              <Input
                value={accountId}
                onChange={(e) => setAccountIdDraft(e.target.value)}
                placeholder="contoh: 9f8a7b6c5d4e3f2a1b0c9d8e7f6a5b4c"
                className="font-mono text-xs"
              />
            </div>

            <div className="grid gap-1.5">
              <label className="text-xs font-semibold text-foreground">Nama Bucket R2</label>
              <Input
                value={bucketName}
                onChange={(e) => setBucketNameDraft(e.target.value)}
                placeholder="contoh: sibluudz-relight"
                className="font-mono text-xs"
              />
            </div>

            <div className="grid gap-1.5">
              <label className="text-xs font-semibold text-foreground">Access Key ID (R2 API Token)</label>
              <Input
                value={accessKeyId}
                onChange={(e) => setAccessKeyIdDraft(e.target.value)}
                placeholder="Masukkan Access Key ID"
                className="font-mono text-xs"
              />
            </div>

            <div className="grid gap-1.5">
              <label className="text-xs font-semibold text-foreground">
                Secret Access Key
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
                    : 'Masukkan Secret Access Key'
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
                placeholder="https://cdn.sibluudz.my.id atau https://pub-xxx.r2.dev"
                className="font-mono text-xs"
              />
              <span className="text-[11px] text-muted-foreground">
                Kosongkan bila bucket privat — sistem otomatis membuat Presigned URL langsung ke R2 (berlaku 1 jam).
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
                Arsip saat ini: {r2HistoryCount} di R2 · {localHistoryCount} di VPS lokal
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
                {corsOpen ? '▾' : '▸'} Aturan CORS Bucket R2 (Disarankan agar tombol Unduh &amp; Buka di Studio langsung dari R2)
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
                  Tempel JSON ini di dashboard Cloudflare R2 &rarr; Bucket &rarr; <strong>Settings &rarr; CORS Policy</strong> (jika tidak dipasang, tampilan gambar tetap langsung lewat R2 dan tombol Unduh otomatis fallback ke server):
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
              {testing ? 'Menguji Koneksi...' : 'Uji Koneksi R2'}
            </Button>

            {localHistoryCount > 0 && (
              <Button
                type="button"
                variant="outline"
                disabled={!isActive || migrating || saving || testing}
                onClick={() => void handleMigrate()}
                title={
                  isActive
                    ? `Pindahkan ${localHistoryCount} riwayat lokal ke Cloudflare R2`
                    : 'Aktifkan dan simpan R2 terlebih dahulu sebelum migrasi'
                }
              >
                <HardDriveUpload className="h-4 w-4 mr-1.5" />
                {migrating
                  ? 'Memigrasikan...'
                  : `Migrasi ${localHistoryCount} Riwayat Lokal ke R2`}
              </Button>
            )}
          </div>

          <Button type="submit" disabled={saving || migrating}>
            <Save className="h-4 w-4 mr-1.5" />
            {saving ? 'Menyimpan...' : 'Simpan Konfigurasi R2'}
          </Button>
        </div>
      </form>
    </section>
  )
}
