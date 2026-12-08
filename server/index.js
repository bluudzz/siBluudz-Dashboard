import './env.js'
import express from 'express'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { dataDirectory } from './db.js'
import authRoutes, { googleEnabled } from './routes/auth.routes.js'
import invoiceRoutes from './routes/invoice.routes.js'
import mailRoutes from './routes/mail.routes.js'
import outlookRoutes from './outlook/outlook.routes.js'
import gmailRoutes from './gmail/gmail.routes.js'
import aiRoutes, { syncNineRouterCatalogIfStale } from './routes/ai.routes.js'
import adminRoutes from './routes/admin.routes.js'
import sibluudzHubRoutes from './routes/sibluudz-hub.routes.js'
import automationRoutes from './routes/automation.routes.js'
import { workflowMediaRouter } from './workflow-media.js'
import instagramRoutes from './routes/instagram.routes.js'
import downloaderRoutes from './routes/downloader.routes.js'
import { relightAdminRouter, relightPublicRouter } from './routes/relight.routes.js'
import { petGardenAdminRouter, petGardenGameRouter } from './routes/pet-garden.routes.js'
import { googleDriveRouter } from './workflow-drive.js'
import { workflowChannelsRouter } from './workflow-notify.js'
import { isLocalWorkflowEnvironment } from './middleware/local-workflow.js'
import { blockExploitProbesMiddleware, securityHeadersMiddleware } from './security.js'
import { startWorkflowScheduler } from './workflow-scheduler.js'
import { startGeneratedFilesCleanup } from './generated-cleanup.js'

const app = express()
const port = Number(process.env.API_PORT || 3001)
const __dirname = path.dirname(fileURLToPath(import.meta.url))

app.disable('x-powered-by')
app.set('trust proxy', process.env.TRUST_PROXY === 'true' ? 1 : false)
app.use(securityHeadersMiddleware)
app.use(blockExploitProbesMiddleware)
app.use(express.json({ limit: '32mb' }))

// Mount modular feature routes
app.use('/api', authRoutes)
app.use('/api/invoices', invoiceRoutes)
app.use('/api/mail', mailRoutes)
app.use('/api/outlook', outlookRoutes)
app.use('/api/gmail', gmailRoutes)
app.use('/api/ai', aiRoutes)
app.use('/api/admin', adminRoutes)
app.use('/api/admin/sibluudz-hub', sibluudzHubRoutes)
app.use('/api/admin/relight', relightAdminRouter)
app.use('/api/admin/pet-garden', petGardenAdminRouter)
app.use('/api/pet-garden/game', petGardenGameRouter)
app.use('/api/relight', relightPublicRouter)
app.use('/api/workflows', automationRoutes)
app.use('/api/workflow-media', workflowMediaRouter)
app.use('/api/workflow-channels', workflowChannelsRouter)
app.use('/api/instagram', instagramRoutes)
app.use('/api/downloader', downloaderRoutes)
app.use('/api/google-drive', googleDriveRouter)

// Error handler
app.use('/api', (error, _req, res, _next) => {
  console.error('API request failed:', error)
  res.status(500).json({ error: 'Terjadi kesalahan server. Periksa log backend.' })
})

// Static serve in production
if (process.env.NODE_ENV === 'production') {
  const distPath = path.resolve(__dirname, '..', 'dist')
  app.use(express.static(distPath))
  app.get(/.*/, (_req, res) => res.sendFile(path.join(distPath, 'index.html')))
}

const server = app.listen(port, '127.0.0.1', () => {
  console.log(`Local API running at http://127.0.0.1:${port}`)
  console.log(`SQLite database: ${path.join(dataDirectory, 'sibluudz.sqlite')}`)
  console.log(`Google OAuth: ${googleEnabled ? 'configured' : 'not configured'}`)
  if (isLocalWorkflowEnvironment()) {
    startWorkflowScheduler()
  } else {
    console.log('Workflow scheduler: locked (local-only mode)')
  }
  startGeneratedFilesCleanup()
  if (process.env.NODE_ENV !== 'test') {
    void syncNineRouterCatalogIfStale({ force: true }).catch((err) => {
      console.warn('Initial 9router model sync skipped:', err.message)
    })
  }
})
server.requestTimeout = 0
server.keepAliveTimeout = 65_000
server.headersTimeout = 70_000
