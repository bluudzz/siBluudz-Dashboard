import * as React from 'react'
import {
  AlertTriangle,
  Clock,
  Download,
  Loader2,
  Maximize2,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react'
import { relightOptions, type RelightSettings } from '../../../shared/relight.js'
import { BeforeAfterSlider } from './BeforeAfterSlider'

export interface RelightHistoryItem {
  id: string
  preset: string
  presetLabel: string
  settings: Partial<RelightSettings>
  instructions: string
  resolution: string
  model: string
  sourceName: string
  width: number | null
  height: number | null
  beforeUrl: string
  afterUrl: string
  beforeFallbackUrl?: string
  afterFallbackUrl?: string
  storageProvider?: 'local' | 'r2'
  afterFormat: 'png' | 'jpeg' | 'webp'
  createdAt: string
  expiresAt: string
  daysRemaining: number
}

interface RelightHistoryViewProps {
  items: RelightHistoryItem[]
  loading: boolean
  error: string
  retentionDays: number
  deletingId: string | null
  openingId: string | null
  downloadingId: string | null
  onRefresh: () => void
  onBackToStudio: () => void
  onOpenInEditor: (item: RelightHistoryItem) => void
  onDownload: (item: RelightHistoryItem) => void
  onDelete: (id: string) => void
}

function formatTimestamp(iso: string) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

const HISTORY_PAGE_SIZE = 6

export function RelightHistoryView({
  items,
  loading,
  error,
  retentionDays,
  deletingId,
  openingId,
  downloadingId,
  onRefresh,
  onBackToStudio,
  onOpenInEditor,
  onDownload,
  onDelete,
}: RelightHistoryViewProps) {
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(null)
  const [previewId, setPreviewId] = React.useState<string | null>(null)
  const [visibleCount, setVisibleCount] = React.useState(HISTORY_PAGE_SIZE)
  const visibleItems = React.useMemo(
    () => items.slice(0, visibleCount),
    [items, visibleCount]
  )
  const previewItem = React.useMemo(
    () => (previewId ? items.find((item) => item.id === previewId) ?? null : null),
    [items, previewId]
  )

  React.useEffect(() => {
    if (!confirmDeleteId) return
    const timer = window.setTimeout(() => setConfirmDeleteId(null), 4000)
    return () => window.clearTimeout(timer)
  }, [confirmDeleteId])

  React.useEffect(() => {
    if (!previewItem) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPreviewId(null)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [previewItem])

  return (
    <section className="rs-history-stage" aria-label="Riwayat Relight Studio">
      <div className="rs-page-head">
        <div>
          <h1>Riwayat Relight</h1>
          <p>
            Arsip perbandingan Before / After Anda tersimpan selama {retentionDays} hari dan terhapus otomatis setelahnya.
          </p>
        </div>

        <div className="rs-page-head-actions">
          <span className="rs-retention-pill rs-num">
            <Clock size={14} />
            <span>Masa simpan {retentionDays} hari</span>
          </span>

          <button
            type="button"
            className="rs-secondary-btn"
            onClick={onRefresh}
            disabled={loading}
            aria-label="Muat ulang riwayat"
          >
            {loading ? <Loader2 size={15} className="rs-spin" /> : <RefreshCw size={15} />}
            <span>Muat Ulang</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rs-alert" role="alert">
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}

      {loading && items.length === 0 ? (
        <div className="rs-history-empty">
          <Loader2 size={22} className="rs-spin" />
          <strong>Memuat arsip foto...</strong>
        </div>
      ) : items.length === 0 ? (
        <div className="rs-history-empty">
          <strong>Belum ada hasil yang tersimpan</strong>
          <p>
            Setiap foto yang selesai diproses di Studio akan muncul di sini lengkap dengan perbandingan Before / After selama {retentionDays} hari.
          </p>
          <button type="button" className="rs-primary-btn" onClick={onBackToStudio}>
            <span>Buka Gaya Cahaya</span>
          </button>
        </div>
      ) : (
        <>
          <div className="rs-history-grid">
            {visibleItems.map((item) => {
              const isDeleting = deletingId === item.id
              const isOpening = openingId === item.id
              const isDownloading = downloadingId === item.id
              const confirming = confirmDeleteId === item.id

              return (
                <article key={item.id} className="rs-history-card">
                <div className="rs-history-media">
                  {item.beforeUrl ? (
                    <BeforeAfterSlider
                      beforeSrc={item.beforeUrl}
                      afterSrc={item.afterUrl}
                      beforeFallbackSrc={item.beforeFallbackUrl}
                      afterFallbackSrc={item.afterFallbackUrl}
                      beforeLabel="Asli"
                      afterLabel={item.presetLabel}
                      interactiveCard
                      lazy
                      ariaLabel={`Perbandingan Before After ${item.presetLabel}`}
                    />
                  ) : (
                    <img
                      src={item.afterUrl}
                      alt={item.sourceName || item.presetLabel}
                      loading="lazy"
                      decoding="async"
                      className="rs-history-single-img"
                      onError={(e) => {
                        if (item.afterFallbackUrl && e.currentTarget.src !== item.afterFallbackUrl) {
                          e.currentTarget.src = item.afterFallbackUrl
                        }
                      }}
                    />
                  )}

                  <span className="rs-history-expiry-badge rs-num">
                    Sisa {item.daysRemaining} hari
                  </span>
                </div>

                <div className="rs-history-body">
                  <div className="rs-history-meta">
                    <div className="rs-history-meta-top">
                      <strong title={item.sourceName || 'Foto Relight'}>
                        {item.sourceName || 'Foto Relight'}
                      </strong>
                      <span className="rs-history-preset-chip">{item.presetLabel}</span>
                    </div>
                    <div className="rs-history-subline rs-num">
                      <span>{formatTimestamp(item.createdAt)}</span>
                      {item.resolution && <span>· {item.resolution}</span>}
                      {item.width && item.height && (
                        <span>
                          · {item.width}×{item.height}
                        </span>
                      )}
                    </div>
                  </div>

                  {item.instructions && (
                    <p className="rs-history-note" title={item.instructions}>
                      {item.instructions}
                    </p>
                  )}

                  <div className="rs-history-actions">
                    <button
                      type="button"
                      className="rs-primary-btn rs-history-open-btn"
                      onClick={() => onOpenInEditor(item)}
                      disabled={isDeleting || isOpening}
                    >
                      {isOpening ? <Loader2 size={15} className="rs-spin" /> : <SlidersHorizontal size={15} />}
                      <span>Buka di Studio</span>
                    </button>

                    <div className="rs-history-secondary-row">
                      <button
                        type="button"
                        className="rs-secondary-btn"
                        onClick={() => setPreviewId(item.id)}
                        disabled={isDeleting}
                      >
                        <Maximize2 size={14} />
                        <span>Layar Penuh</span>
                      </button>

                      <button
                        type="button"
                        className="rs-secondary-btn"
                        onClick={() => onDownload(item)}
                        disabled={isDeleting || isDownloading}
                      >
                        {isDownloading ? <Loader2 size={14} className="rs-spin" /> : <Download size={14} />}
                        <span>Unduh</span>
                      </button>

                      <button
                        type="button"
                        className={`rs-history-delete-btn${confirming ? ' is-confirm' : ''}`}
                        disabled={isDeleting}
                        onClick={() => {
                          if (confirming) {
                            setConfirmDeleteId(null)
                            onDelete(item.id)
                          } else {
                            setConfirmDeleteId(item.id)
                          }
                        }}
                        aria-label={confirming ? 'Konfirmasi hapus riwayat' : 'Hapus riwayat'}
                      >
                        {isDeleting ? (
                          <Loader2 size={14} className="rs-spin" />
                        ) : (
                          <>
                            <Trash2 size={14} />
                            {confirming && <span>Hapus?</span>}
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            )
          })}
          </div>

          {visibleCount < items.length && (
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: '8px' }}>
              <button
                type="button"
                className="rs-secondary-btn"
                onClick={() => setVisibleCount((prev) => prev + HISTORY_PAGE_SIZE)}
              >
                <span>Muat Lebih Banyak (tersisa {items.length - visibleCount} foto)</span>
              </button>
            </div>
          )}
        </>
      )}

      {previewItem && (
        <div
          className="rs-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Pratinjau ${previewItem.presetLabel}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewId(null)
          }}
        >
          <div className="rs-modal rs-history-modal">
            <div className="rs-modal-head">
              <div>
                <strong>
                  {previewItem.presetLabel} · {previewItem.sourceName || 'Foto Relight'}
                </strong>
                <div className="rs-modal-meta rs-num">
                  {formatTimestamp(previewItem.createdAt)} · Sisa {previewItem.daysRemaining} hari
                  {previewItem.resolution ? ` · ${previewItem.resolution}` : ''}
                </div>
              </div>
              <button
                type="button"
                className="rs-icon-btn"
                aria-label="Tutup pratinjau"
                onClick={() => setPreviewId(null)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="rs-history-modal-viewer">
              {previewItem.beforeUrl ? (
                <BeforeAfterSlider
                  beforeSrc={previewItem.beforeUrl}
                  afterSrc={previewItem.afterUrl}
                  beforeFallbackSrc={previewItem.beforeFallbackUrl}
                  afterFallbackSrc={previewItem.afterFallbackUrl}
                  beforeLabel="Asli"
                  afterLabel={previewItem.presetLabel}
                  objectFit="contain"
                  ariaLabel={`Pratinjau Before After ${previewItem.presetLabel}`}
                />
              ) : (
                <img
                  src={previewItem.afterUrl}
                  alt={previewItem.sourceName || previewItem.presetLabel}
                  decoding="async"
                  className="rs-history-modal-single"
                  onError={(e) => {
                    if (
                      previewItem.afterFallbackUrl &&
                      e.currentTarget.src !== previewItem.afterFallbackUrl
                    ) {
                      e.currentTarget.src = previewItem.afterFallbackUrl
                    }
                  }}
                />
              )}
            </div>

            {(() => {
              const s = previewItem.settings || {}
              const lookup = (group: keyof typeof relightOptions, id?: string) =>
                relightOptions[group].find((opt) => opt.id === id)?.label
              const chips = [
                lookup('intensity', s.intensity) ? `Intensitas: ${lookup('intensity', s.intensity)}` : null,
                lookup('temperature', s.temperature) ? `Suhu: ${lookup('temperature', s.temperature)}` : null,
                lookup('direction', s.direction) ? `Arah: ${lookup('direction', s.direction)}` : null,
                lookup('shadows', s.shadows) ? `Bayangan: ${lookup('shadows', s.shadows)}` : null,
                s.pattern && s.pattern !== 'none' && lookup('pattern', s.pattern)
                  ? `Pola: ${lookup('pattern', s.pattern)}`
                  : null,
                previewItem.resolution ? `Resolusi: ${previewItem.resolution}` : null,
              ].filter((val): val is string => Boolean(val))
              return chips.length > 0 ? (
                <div className="rs-history-recipe-chips" aria-label="Pengaturan generate tersimpan">
                  {chips.map((label) => (
                    <span key={label} className="rs-history-recipe-chip rs-num">
                      {label}
                    </span>
                  ))}
                </div>
              ) : null
            })()}

            {previewItem.instructions && (
              <p className="rs-history-modal-note">
                <strong>Catatan arahan:</strong> {previewItem.instructions}
              </p>
            )}

            <div className="rs-result-actions">
              <button
                type="button"
                className="rs-secondary-btn"
                style={{ flex: 1 }}
                disabled={downloadingId === previewItem.id}
                onClick={() => onDownload(previewItem)}
              >
                {downloadingId === previewItem.id ? <Loader2 size={15} className="rs-spin" /> : <Download size={15} />}
                <span>Unduh Hasil</span>
              </button>
              <button
                type="button"
                className="rs-primary-btn"
                style={{ flex: 1 }}
                disabled={openingId === previewItem.id}
                onClick={() => {
                  const target = previewItem
                  setPreviewId(null)
                  onOpenInEditor(target)
                }}
              >
                {openingId === previewItem.id ? (
                  <Loader2 size={15} className="rs-spin" />
                ) : (
                  <SlidersHorizontal size={15} />
                )}
                <span>Buka di Studio</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
