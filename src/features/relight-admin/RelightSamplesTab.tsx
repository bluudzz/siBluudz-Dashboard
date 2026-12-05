import * as React from 'react'
import { RefreshCw, RotateCcw, Sparkles, Upload } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { BeforeAfterSlider } from '@/features/relight-app/BeforeAfterSlider'
import { resolvePresetSamples } from '@/features/relight-app/relight-sample-art'
import '@/features/relight-app/relight-app.css'
import type { RelightSampleItem } from './types'

interface RelightSamplesTabProps {
  samples: RelightSampleItem[]
  onRefresh: () => Promise<void>
  onNotify: (type: 'success' | 'error', message: string) => void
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

export function RelightSamplesTab({ samples, onRefresh, onNotify }: RelightSamplesTabProps) {
  const [sampleBusyKey, setSampleBusyKey] = React.useState<string | null>(null)
  const [sampleStatus, setSampleStatus] = React.useState<{
    type: 'info' | 'success' | 'error'
    text: string
  } | null>(null)
  const [batchProgress, setBatchProgress] = React.useState('')

  const handleGenerateSample = async (presetId: string, presetLabel: string, file?: File) => {
    if (file && file.size > 8 * 1024 * 1024) {
      const msg = 'Ukuran foto contoh maksimal 8 MB.'
      setSampleStatus({ type: 'error', text: msg })
      onNotify('error', msg)
      return
    }
    setSampleBusyKey(`${presetId}:generate`)
    setSampleStatus({
      type: 'info',
      text: file
        ? `Mengunggah foto & men-generate efek ${presetLabel}...`
        : `Men-generate ulang efek ${presetLabel}...`,
    })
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
      const msg = `Contoh Before / After untuk ${presetLabel} berhasil di-generate (${data.model || '9router'}).`
      setSampleStatus({ type: 'success', text: msg })
      onNotify('success', msg)
      await onRefresh()
    } catch (err) {
      const msg = err instanceof Error ? err.message : `Gagal men-generate contoh ${presetLabel}.`
      setSampleStatus({ type: 'error', text: msg })
      onNotify('error', msg)
    } finally {
      setSampleBusyKey(null)
    }
  }

  const handleGenerateAllFromSinglePhoto = async (file: File | undefined) => {
    if (!file) return
    if (file.size > 8 * 1024 * 1024) {
      const msg = 'Ukuran foto contoh maksimal 8 MB.'
      setSampleStatus({ type: 'error', text: msg })
      onNotify('error', msg)
      return
    }
    setSampleBusyKey('batch:all')
    setSampleStatus(null)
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
        await onRefresh()
      }
      const msg = `Berhasil men-generate Before / After untuk semua ${okCount} fitur dari 1 foto.`
      setSampleStatus({ type: 'success', text: msg })
      onNotify('success', msg)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Proses generate massal terhenti.'
      setSampleStatus({ type: 'error', text: msg })
      onNotify('error', msg)
    } finally {
      setBatchProgress('')
      setSampleBusyKey(null)
    }
  }

  const handleResetSample = async (presetId: string) => {
    setSampleBusyKey(`${presetId}:reset`)
    setSampleStatus(null)
    try {
      const res = await fetch(`/api/admin/relight/samples/${presetId}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      })
      if (!res.ok) throw new Error('Gagal mereset foto contoh.')
      const msg = 'Foto contoh dikembalikan ke ilustrasi bawaan.'
      setSampleStatus({ type: 'success', text: msg })
      onNotify('success', msg)
      await onRefresh()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mereset foto contoh.'
      setSampleStatus({ type: 'error', text: msg })
      onNotify('error', msg)
    } finally {
      setSampleBusyKey(null)
    }
  }

  return (
    <section className="rounded-lg border border-border/80 bg-card/60 overflow-hidden">
      <div className="px-5 py-4 border-b border-border/70 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-foreground">
            Foto Contoh Before / After ({samples.length} Fitur Relight)
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Unggah <strong>1 foto asli</strong> per fitur (atau 1 foto untuk semua fitur sekaligus). Server menyimpan foto asli di kiri (Before) dan men-generate hasil AI-nya di kanan (After).
          </p>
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
      </div>

      <div className="p-5 space-y-4">
        {sampleStatus && (
          <p
            className={
              sampleStatus.type === 'error'
                ? 'text-xs font-medium text-destructive'
                : sampleStatus.type === 'success'
                  ? 'text-xs font-medium text-emerald-600 dark:text-emerald-400'
                  : 'text-xs font-medium text-muted-foreground'
            }
          >
            {sampleStatus.text}
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {samples.map((preset) => {
            const resolved = resolvePresetSamples(preset)
            const isGeneratingThis = sampleBusyKey === `${preset.id}:generate`
            const hasCustom = preset.hasCustomBefore || preset.hasCustomAfter
            return (
              <div key={preset.id} className="rounded-lg border border-border/80 bg-card/60 p-3.5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-foreground">{preset.label}</span>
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

                <div className="aspect-[4/5] rounded-lg overflow-hidden border border-border/80 bg-black/80 relative">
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
      </div>
    </section>
  )
}
