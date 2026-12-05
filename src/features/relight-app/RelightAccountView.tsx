import * as React from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogOut,
  Moon,
  Save,
  Sun,
  User,
} from 'lucide-react'

export interface RelightSiteConfig {
  studioTitle: string
  studioSubtitle: string
  loginHeadline: string
  announcement: string
  supportUrl: string
  supportLabel: string
  defaultResolution: 'auto' | '2K' | '4K'
  allow4k: boolean
  allowSelfPasswordChange: boolean
  maintenanceMode: boolean
}

export interface RelightAccountUser {
  id: string
  username: string
  email: string
  name: string
  isActive: boolean
  dailyLimit: number
  quotaLimit?: number
  usageToday: number
  usageTotal?: number
  remaining: number
  isUnlimited: boolean
  canChangePassword?: boolean
  note?: string
  lastLoginAt?: string
  createdAt?: string
}

interface RelightAccountViewProps {
  user: RelightAccountUser
  siteConfig: RelightSiteConfig
  historyCount: number
  retentionDays: number
  theme: 'light' | 'dark'
  onChangeTheme: (theme: 'light' | 'dark') => void
  onUserUpdated: (user: RelightAccountUser) => void
  onOpenHistory: () => void
  onLogout: () => void
}

export function RelightAccountView({
  user,
  siteConfig,
  historyCount,
  retentionDays,
  theme,
  onChangeTheme,
  onUserUpdated,
  onOpenHistory,
  onLogout,
}: RelightAccountViewProps) {
  const [nameDraft, setNameDraft] = React.useState<string | null>(null)
  const [emailDraft, setEmailDraft] = React.useState<string | null>(null)
  const [profileBusy, setProfileBusy] = React.useState(false)
  const [profileError, setProfileError] = React.useState('')
  const [profileMessage, setProfileMessage] = React.useState('')

  const [currentPassword, setCurrentPassword] = React.useState('')
  const [newPassword, setNewPassword] = React.useState('')
  const [confirmPassword, setConfirmPassword] = React.useState('')
  const [showPasswords, setShowPasswords] = React.useState(false)
  const [passwordBusy, setPasswordBusy] = React.useState(false)
  const [passwordError, setPasswordError] = React.useState('')
  const [passwordMessage, setPasswordMessage] = React.useState('')

  const nameValue = nameDraft ?? (user.name || '')
  const emailValue = emailDraft ?? (user.email || '')
  const isPasswordLocked =
    user.canChangePassword === false || user.username.trim().toLowerCase() === 'test'

  const quotaLimit = user.quotaLimit ?? user.dailyLimit
  const usageTotal = user.usageTotal ?? Math.max(0, quotaLimit - user.remaining)
  const usedRatio = user.isUnlimited || quotaLimit <= 0
    ? 0
    : Math.min(100, Math.round((usageTotal / quotaLimit) * 100))

  const handleSaveProfile = async (event: React.FormEvent) => {
    event.preventDefault()
    if (profileBusy) return
    setProfileBusy(true)
    setProfileError('')
    setProfileMessage('')
    try {
      const res = await fetch('/api/relight/account/profile', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: nameValue.trim(),
          email: emailValue.trim(),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data?.error || 'Gagal menyimpan profil akun.')
      }
      if (data?.user) {
        onUserUpdated(data.user as RelightAccountUser)
      }
      setNameDraft(null)
      setEmailDraft(null)
      setProfileMessage('Profil akun berhasil diperbarui.')
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Gagal menyimpan profil akun.')
    } finally {
      setProfileBusy(false)
    }
  }

  const handleSavePassword = async (event: React.FormEvent) => {
    event.preventDefault()
    if (passwordBusy || isPasswordLocked) return
    setPasswordError('')
    setPasswordMessage('')

    if (!currentPassword) {
      setPasswordError('Masukkan kata sandi saat ini.')
      return
    }
    if (newPassword.length < 6) {
      setPasswordError('Kata sandi baru minimal 6 karakter.')
      return
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Konfirmasi kata sandi baru belum cocok.')
      return
    }

    setPasswordBusy(true)
    try {
      const res = await fetch('/api/relight/account/password', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data?.error || 'Gagal memperbarui kata sandi.')
      }
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setPasswordMessage(data?.message || 'Kata sandi berhasil diperbarui.')
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : 'Gagal memperbarui kata sandi.')
    } finally {
      setPasswordBusy(false)
    }
  }

  return (
    <section className="rs-account-stage" aria-label="Pengaturan Akun dan Kuota">
      <div className="rs-page-head">
        <div>
          <h1>Akun &amp; Kuota</h1>
          <p>Informasi saldo pencahayaan, preferensi ruang kerja, dan pengaturan profil Anda.</p>
        </div>
      </div>

      {/* Ringkasan Kuota & Identitas */}
      <div className="rs-account-overview">
        <div className="rs-account-identity">
          <div className="rs-account-avatar" aria-hidden="true">
            {(user.name || user.username || 'R').trim().charAt(0).toUpperCase()}
          </div>
          <div className="rs-account-id-copy">
            <strong>{user.name || user.username}</strong>
            <span className="rs-mono">@{user.username}</span>
            {user.note && <span className="rs-account-note">{user.note}</span>}
          </div>
        </div>

        <div className="rs-kpi-strip" role="group" aria-label="Ringkasan kuota dan riwayat">
          <div className="rs-kpi-cell">
            <span className="rs-kpi-label">Sisa Kuota</span>
            <strong className="rs-kpi-value rs-num">
              {user.isUnlimited ? 'Unlimited' : `${user.remaining} foto`}
            </strong>
            <span className="rs-kpi-sub rs-num">
              {user.isUnlimited ? 'Tanpa batas pemakaian' : `Dari total ${quotaLimit} foto`}
            </span>
          </div>

          <div className="rs-kpi-cell">
            <span className="rs-kpi-label">Terpakai</span>
            <strong className="rs-kpi-value rs-num">{usageTotal}</strong>
            <span className="rs-kpi-sub rs-num">Hari ini: {user.usageToday} foto</span>
          </div>

          <div className="rs-kpi-cell">
            <span className="rs-kpi-label">Riwayat Tersimpan</span>
            <strong className="rs-kpi-value rs-num">{historyCount}</strong>
            <button type="button" className="rs-text-link" onClick={onOpenHistory}>
              Lihat arsip {retentionDays} hari
            </button>
          </div>
        </div>

        {!user.isUnlimited && (
          <div className="rs-quota-meter">
            <div className="rs-quota-meter-head rs-num">
              <span>Pemakaian saldo kuota</span>
              <span>
                {usageTotal} / {quotaLimit} foto ({usedRatio}%)
              </span>
            </div>
            <div className="rs-quota-track" aria-hidden="true">
              <div
                className={`rs-quota-fill${user.remaining <= 0 ? ' is-depleted' : ''}`}
                style={{ width: `${usedRatio}%` }}
              />
            </div>
          </div>
        )}

        {siteConfig.supportUrl && (
          <div className="rs-support-bar">
            <span>Butuh tambahan kuota atau bantuan akun?</span>
            <a
              href={siteConfig.supportUrl}
              target="_blank"
              rel="noreferrer"
              className="rs-secondary-btn"
            >
              <ExternalLink size={15} />
              <span>{siteConfig.supportLabel || 'Hubungi Admin'}</span>
            </a>
          </div>
        )}
      </div>

      {/* Pengaturan dalam 2 Kolom (Desktop) / Stack (Mobile) */}
      <div className="rs-settings-rows">
        <div className="rs-settings-row">
          <div className="rs-settings-label-col">
            <h2>Tema Ruang Kerja</h2>
            <p>Pilih tampilan terang ala studio siang hari atau mode ruang gelap (darkroom) saat mengedit foto kontras tinggi.</p>
          </div>
          <div className="rs-settings-panel">
            <div className="rs-seg-grid is-two">
              <button
                type="button"
                className={`rs-seg-btn${theme === 'light' ? ' is-active' : ''}`}
                onClick={() => onChangeTheme('light')}
              >
                <Sun size={15} />
                <span>Terang Studio</span>
              </button>
              <button
                type="button"
                className={`rs-seg-btn${theme === 'dark' ? ' is-active' : ''}`}
                onClick={() => onChangeTheme('dark')}
              >
                <Moon size={15} />
                <span>Gelap Darkroom</span>
              </button>
            </div>
          </div>
        </div>

        <form className="rs-settings-row" onSubmit={(e) => void handleSaveProfile(e)}>
          <div className="rs-settings-label-col">
            <h2>Profil Tampilan</h2>
            <p>Perbarui nama tampilan dan alamat email akun Relight Studio Anda. Username login dikelola oleh administrator.</p>
          </div>
          <div className="rs-settings-panel">
            {profileError && (
              <div className="rs-alert" role="alert">
                <AlertTriangle size={16} />
                <span>{profileError}</span>
              </div>
            )}
            {profileMessage && (
              <div className="rs-alert is-ok" role="status">
                <CheckCircle2 size={16} />
                <span>{profileMessage}</span>
              </div>
            )}

            <div className="rs-field">
              <label htmlFor="rs-acc-username">Username Login</label>
              <input
                id="rs-acc-username"
                className="rs-input rs-mono"
                value={`@${user.username}`}
                disabled
              />
            </div>

            <div className="rs-field">
              <label htmlFor="rs-acc-name">Nama Tampilan</label>
              <input
                id="rs-acc-name"
                className="rs-input"
                maxLength={120}
                value={nameValue}
                onChange={(e) => setNameDraft(e.target.value)}
                placeholder="Nama studio atau fotografer"
              />
            </div>

            <div className="rs-field">
              <label htmlFor="rs-acc-email">Email (Opsional)</label>
              <input
                id="rs-acc-email"
                type="email"
                className="rs-input"
                value={emailValue}
                onChange={(e) => setEmailDraft(e.target.value)}
                placeholder="nama@studio.id"
              />
            </div>

            <div className="rs-settings-actions">
              <button type="submit" className="rs-primary-btn" disabled={profileBusy}>
                {profileBusy ? <Loader2 size={15} className="rs-spin" /> : <Save size={15} />}
                <span>{profileBusy ? 'Menyimpan...' : 'Simpan Profil'}</span>
              </button>
            </div>
          </div>
        </form>

        {siteConfig.allowSelfPasswordChange && !isPasswordLocked && (
          <form className="rs-settings-row" onSubmit={(e) => void handleSavePassword(e)}>
            <div className="rs-settings-label-col">
              <h2>Keamanan &amp; Kata Sandi</h2>
              <p>Ganti kata sandi login Anda kapan saja. Sesi di perangkat lain akan otomatis dikeluarkan demi keamanan.</p>
            </div>
            <div className="rs-settings-panel">
              {passwordError && (
                <div className="rs-alert" role="alert">
                  <AlertTriangle size={16} />
                  <span>{passwordError}</span>
                </div>
              )}
              {passwordMessage && (
                <div className="rs-alert is-ok" role="status">
                  <CheckCircle2 size={16} />
                  <span>{passwordMessage}</span>
                </div>
              )}

              <div className="rs-field">
                <label htmlFor="rs-cur-pw">Kata Sandi Saat Ini</label>
                <div className="rs-password-wrap">
                  <input
                    id="rs-cur-pw"
                    type={showPasswords ? 'text' : 'password'}
                    autoComplete="current-password"
                    className="rs-input"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Masukkan kata sandi lama"
                  />
                  <button
                    type="button"
                    className="rs-password-toggle"
                    aria-label={showPasswords ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    onClick={() => setShowPasswords((prev) => !prev)}
                  >
                    {showPasswords ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div className="rs-field-grid">
                <div className="rs-field">
                  <label htmlFor="rs-new-pw">Kata Sandi Baru</label>
                  <input
                    id="rs-new-pw"
                    type={showPasswords ? 'text' : 'password'}
                    autoComplete="new-password"
                    minLength={6}
                    className="rs-input"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                  />
                </div>
                <div className="rs-field">
                  <label htmlFor="rs-conf-pw">Ulangi Kata Sandi Baru</label>
                  <input
                    id="rs-conf-pw"
                    type={showPasswords ? 'text' : 'password'}
                    autoComplete="new-password"
                    minLength={6}
                    className="rs-input"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ketik ulang sandi baru"
                  />
                </div>
              </div>

              <div className="rs-settings-actions">
                <button type="submit" className="rs-primary-btn" disabled={passwordBusy}>
                  {passwordBusy ? <Loader2 size={15} className="rs-spin" /> : <KeyRound size={15} />}
                  <span>{passwordBusy ? 'Memperbarui...' : 'Perbarui Kata Sandi'}</span>
                </button>
              </div>
            </div>
          </form>
        )}

        <div className="rs-settings-row">
          <div className="rs-settings-label-col">
            <h2>Sesi Perangkat</h2>
            <p>Keluar dari sesi Relight Studio pada browser ini.</p>
          </div>
          <div className="rs-settings-panel rs-logout-panel">
            <div className="rs-logout-info">
              <User size={16} />
              <span>Masuk sebagai <strong>@{user.username}</strong></span>
            </div>
            <button type="button" className="rs-secondary-btn is-danger" onClick={onLogout}>
              <LogOut size={15} />
              <span>Keluar dari Akun</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}
