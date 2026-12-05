import { Router } from 'express'
import { requireAdmin, requireSameOrigin } from '../middleware/auth.js'

const router = Router()

function getHubConnectionConfig() {
  const defaultUrl = process.env.NODE_ENV === 'production' ? 'http://127.0.0.1:3005' : 'https://api.sibluudz.my.id'
  const baseUrl = String(process.env.SIBLUUDZ_HUB_API_URL || defaultUrl).trim().replace(/\/+$/, '')
  const token = String(process.env.SIBLUUDZ_HUB_ADMIN_TOKEN || '').trim()
  return { baseUrl, token }
}

async function forwardToHub(req, res, targetPath, method = 'GET', body = undefined) {
  const { baseUrl, token } = getHubConnectionConfig()
  if (!token) {
    return res.status(503).json({
      error: 'SIBLUUDZ_HUB_ADMIN_TOKEN belum dikonfigurasi di backend dashboard.',
    })
  }

  try {
    const response = await fetch(`${baseUrl}${targetPath}`, {
      method,
      headers: {
        'x-sibluudz-admin-token': token,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(12_000),
    })

    const rawText = await response.text()
    let data = null
    try {
      data = rawText ? JSON.parse(rawText) : {}
    } catch {
      data = { error: rawText || `Respon non-JSON dari server Hub (${response.status})` }
    }

    if (!response.ok) {
      return res.status(response.status).json({
        error: data?.error || data?.message || `Server Hub mengembalikan status ${response.status}.`,
      })
    }

    return res.status(response.status).json(data)
  } catch (error) {
    const message = error?.name === 'TimeoutError'
      ? 'Koneksi ke server siBluudz Hub timeout (12 detik).'
      : `Tidak dapat terhubung ke server siBluudz Hub (${error?.message || 'network error'}).`
    return res.status(503).json({ error: message })
  }
}

router.use(requireAdmin)

router.get('/overview', (req, res) => forwardToHub(req, res, '/api/admin/overview', 'GET'))

router.get('/licenses', (req, res) => forwardToHub(req, res, '/api/admin/licenses', 'GET'))
router.post('/licenses', requireSameOrigin, (req, res) => forwardToHub(req, res, '/api/admin/licenses', 'POST', req.body || {}))
router.post('/licenses/:key/reset-hwid', requireSameOrigin, (req, res) =>
  forwardToHub(req, res, `/api/admin/licenses/${encodeURIComponent(req.params.key)}/reset-hwid`, 'POST', {
    ...(req.body || {}),
    resetBy: 'admin-web',
    actorName: req.user?.username || req.user?.name || req.user?.email || 'Admin Web',
  })
)
router.post('/licenses/:key/ban', requireSameOrigin, (req, res) =>
  forwardToHub(req, res, `/api/admin/licenses/${encodeURIComponent(req.params.key)}/ban`, 'POST', req.body || {})
)
router.post('/licenses/:key/unban', requireSameOrigin, (req, res) =>
  forwardToHub(req, res, `/api/admin/licenses/${encodeURIComponent(req.params.key)}/unban`, 'POST', req.body || {})
)
router.post('/licenses/:key/extend', requireSameOrigin, (req, res) =>
  forwardToHub(req, res, `/api/admin/licenses/${encodeURIComponent(req.params.key)}/extend`, 'POST', req.body || {})
)
router.delete('/licenses/:key', requireSameOrigin, (req, res) =>
  forwardToHub(req, res, `/api/admin/licenses/${encodeURIComponent(req.params.key)}`, 'DELETE')
)
router.delete('/free-claims/:discordId', requireSameOrigin, (req, res) =>
  forwardToHub(req, res, `/api/admin/free-claims/${encodeURIComponent(req.params.discordId)}`, 'DELETE')
)

router.get('/games', (req, res) => forwardToHub(req, res, '/api/admin/games', 'GET'))
router.post('/games', requireSameOrigin, (req, res) => forwardToHub(req, res, '/api/admin/games', 'POST', req.body || {}))
router.delete('/games/:id', requireSameOrigin, (req, res) =>
  forwardToHub(req, res, `/api/admin/games/${encodeURIComponent(req.params.id)}`, 'DELETE')
)
router.post('/games/sync-discord', requireSameOrigin, (req, res) =>
  forwardToHub(req, res, '/api/admin/games/sync-discord', 'POST', req.body || {})
)

router.get('/fleet', (req, res) => forwardToHub(req, res, '/api/admin/fleet', 'GET'))
router.post('/fleet/global', requireSameOrigin, (req, res) =>
  forwardToHub(req, res, '/api/admin/fleet/global', 'POST', req.body || {})
)

router.get('/configs/:key', (req, res) => {
  const userId = req.query.userId ? `?userId=${encodeURIComponent(String(req.query.userId))}` : ''
  return forwardToHub(req, res, `/api/admin/configs/${encodeURIComponent(req.params.key)}${userId}`, 'GET')
})
router.post('/configs/:key', requireSameOrigin, (req, res) =>
  forwardToHub(req, res, `/api/admin/configs/${encodeURIComponent(req.params.key)}`, 'POST', req.body || {})
)

router.get('/discord', (req, res) => forwardToHub(req, res, '/api/admin/discord', 'GET'))
router.patch('/discord/automod', requireSameOrigin, (req, res) =>
  forwardToHub(req, res, '/api/admin/discord/automod', 'PATCH', req.body || {})
)
router.post('/discord/announce', requireSameOrigin, (req, res) =>
  forwardToHub(req, res, '/api/admin/discord/announce', 'POST', req.body || {})
)

router.get('/settings', (req, res) => forwardToHub(req, res, '/api/admin/settings', 'GET'))
router.patch('/settings', requireSameOrigin, (req, res) =>
  forwardToHub(req, res, '/api/admin/settings', 'PATCH', req.body || {})
)

export default router
