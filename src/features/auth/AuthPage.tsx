import * as React from 'react'
import { Eye, EyeOff, LockKeyhole, RefreshCw, ShieldAlert, ShieldCheck, UserRound } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { useUser } from '@/context/UserContext'

interface CaptchaState {
  challengeId: string
  imageDataUrl: string
}

function readInitialAuthQueryError() {
  if (typeof window === 'undefined') return ''
  const authError = new URLSearchParams(window.location.search).get('authError')
  if (authError === 'unauthorized') {
    return 'Akses ditolak: Akun Google tersebut bukan Administrator terdaftar.'
  }
  if (authError === 'google') {
    return 'Login Google gagal atau dibatalkan. Silakan coba kembali.'
  }
  return ''
}

export function AuthPage({ startupError = '' }: { startupError?: string }) {
  const { refreshAccount } = useUser()
  const [identifier, setIdentifier] = React.useState('')
  const [password, setPassword] = React.useState('')
  const [showPassword, setShowPassword] = React.useState(false)
  const [captchaAnswer, setCaptchaAnswer] = React.useState('')
  const [honeypot, setHoneypot] = React.useState('')
  const [captcha, setCaptcha] = React.useState<CaptchaState | null>(null)
  const [captchaLoading, setCaptchaLoading] = React.useState(true)
  const [error, setError] = React.useState(readInitialAuthQueryError)
  const [isBusy, setIsBusy] = React.useState(false)
  const [googleEnabled, setGoogleEnabled] = React.useState(false)
  const [googleConfigLoading, setGoogleConfigLoading] = React.useState(true)

  const fetchCaptchaChallenge = React.useCallback(async () => {
    try {
      const res = await fetch('/api/auth/captcha', {
        credentials: 'same-origin',
        cache: 'no-store',
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.challengeId || !data?.imageDataUrl) {
        throw new Error(data?.error || 'Gagal memuat kode keamanan CAPTCHA.')
      }
      setCaptcha({
        challengeId: data.challengeId,
        imageDataUrl: data.imageDataUrl,
      })
      setCaptchaAnswer('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat CAPTCHA.')
    } finally {
      setCaptchaLoading(false)
    }
  }, [])

  const reloadCaptcha = React.useCallback(async () => {
    setCaptchaLoading(true)
    await fetchCaptchaChallenge()
  }, [fetchCaptchaChallenge])

  React.useEffect(() => {
    void fetchCaptchaChallenge()
    fetch('/api/config', { credentials: 'same-origin', cache: 'no-store' })
      .then((response) => {
        if (!response.ok) throw new Error('Tidak dapat memuat konfigurasi backend.')
        return response.json() as Promise<{ googleEnabled: boolean }>
      })
      .then((config) => setGoogleEnabled(Boolean(config.googleEnabled)))
      .catch((cause: unknown) => {
        console.error('Failed to load authentication options:', cause)
      })
      .finally(() => setGoogleConfigLoading(false))
  }, [fetchCaptchaChallenge])

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isBusy) return
    setError('')
    setIsBusy(true)
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: identifier.trim(),
          password,
          captchaId: captcha?.challengeId || '',
          captchaAnswer: captchaAnswer.trim().toUpperCase(),
          website: honeypot,
        }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) {
        void reloadCaptcha()
        throw new Error(result.error || 'Autentikasi gagal. Periksa kredensial dan kode CAPTCHA.')
      }
      await refreshAccount()
      window.history.replaceState({}, '', window.location.pathname)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Autentikasi gagal. Silakan coba lagi.')
    } finally {
      setIsBusy(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10 text-foreground">
      <Card className="w-full max-w-md border-border/80 shadow-xl">
        <CardHeader className="space-y-2.5 text-center">
          <div className="mx-auto flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Akses Terbatas · Khusus Administrator</span>
          </div>
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
            <LockKeyhole className="h-6 w-6" />
          </div>
          <CardTitle className="text-2xl">siBluudz Dashboard</CardTitle>
          <CardDescription>
            Masuk menggunakan kredensial Administrator yang terdaftar. Pendaftaran publik dinonaktifkan.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {startupError && (
            <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{startupError}</span>
            </div>
          )}

          <form className="space-y-3.5" onSubmit={submit} autoComplete="on">
            <div className="hidden" aria-hidden="true">
              <label htmlFor="auth-website-trap">Website</label>
              <input
                id="auth-website-trap"
                name="website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
              />
            </div>

            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Email atau Username Admin</span>
              <Input
                type="text"
                autoComplete="username"
                required
                value={identifier}
                onChange={(event) => setIdentifier(event.target.value)}
                placeholder="admin@domain.com atau username"
              />
            </label>

            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Kata Sandi</span>
              <div className="relative">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Masukkan kata sandi"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground"
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </label>

            <div className="space-y-1.5 text-sm">
              <div className="flex items-center justify-between">
                <label htmlFor="auth-captcha-input" className="font-medium">
                  Verifikasi Keamanan (CAPTCHA)
                </label>
                <button
                  type="button"
                  onClick={() => void reloadCaptcha()}
                  disabled={captchaLoading || isBusy}
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${captchaLoading ? 'animate-spin' : ''}`} />
                  <span>Ganti kode</span>
                </button>
              </div>

              <div className="flex items-center gap-2.5">
                <div className="flex h-14 w-[180px] shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-slate-950">
                  {captcha?.imageDataUrl ? (
                    <img
                      src={captcha.imageDataUrl}
                      alt="Kode CAPTCHA"
                      className="h-full w-full select-none object-cover"
                      draggable={false}
                    />
                  ) : (
                    <span className="text-xs text-muted-foreground">Memuat kode...</span>
                  )}
                </div>
                <Input
                  id="auth-captcha-input"
                  type="text"
                  inputMode="text"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  maxLength={6}
                  required
                  value={captchaAnswer}
                  onChange={(e) => setCaptchaAnswer(e.target.value.toUpperCase())}
                  placeholder="5 KARAKTER"
                  className="h-14 text-center font-mono text-base font-semibold tracking-[0.22em] uppercase"
                />
              </div>
            </div>

            {error && (
              <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <Button
              className="w-full"
              type="submit"
              disabled={isBusy || captchaLoading || !captcha?.challengeId || captchaAnswer.trim().length < 5}
            >
              <LockKeyhole className="h-4 w-4" />
              {isBusy ? 'Memverifikasi...' : 'Masuk ke Panel Admin'}
            </Button>
          </form>

          {googleEnabled && (
            <>
              <div className="relative py-1 text-center text-xs text-muted-foreground">
                <span className="bg-card px-2">atau khusus email Admin terdaftar</span>
              </div>
              <Button
                className="w-full"
                variant="outline"
                disabled={isBusy || googleConfigLoading}
                onClick={() => {
                  window.location.href = '/api/auth/google'
                }}
              >
                <UserRound className="h-4 w-4" />
                <span>Masuk dengan Google (Admin)</span>
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </main>
  )
}
