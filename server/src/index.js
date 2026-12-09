import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { optionalAuth } from './auth.js'
import { config, firebaseConfigured } from './config.js'
import { authRouter } from './routes/auth.js'
import { catalogRouter } from './routes/catalog.js'
import { libraryRouter } from './routes/library.js'
import { statsRouter } from './routes/stats.js'

const app = express()
const srcDir = path.dirname(fileURLToPath(import.meta.url))
const distDir = path.resolve(srcDir, '../../dist')

app.use(express.json({ limit: '1mb' }))

// Cross-origin calls from the static frontend (bearer-token auth, no cookies).
app.use((req, res, next) => {
  const origin = req.get('origin')
  if (origin && (config.clientOrigin === '*' || origin === config.clientOrigin)) {
    res.header('Access-Control-Allow-Origin', config.clientOrigin === '*' ? '*' : origin)
  }
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  res.header('Access-Control-Allow-Methods', 'GET,POST,PATCH,OPTIONS')
  if (req.method === 'OPTIONS') return res.sendStatus(204)
  next()
})
app.use(optionalAuth)

app.get('/api/health', (req, res) => {
  res.json({ ok: true, firebaseConfigured, signedIn: Boolean(req.user) })
})
app.use('/api/auth', authRouter)
app.use('/api/catalog', catalogRouter)
app.use('/api/library', libraryRouter)
app.use('/api/stats', statsRouter)

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Not found' })
})

// Production: serve the built frontend with SPA fallback.
if (fs.existsSync(path.join(distDir, 'index.html'))) {
  app.use(express.static(distDir))
  app.use((req, res, next) => {
    if (req.method !== 'GET') return next()
    res.sendFile(path.join(distDir, 'index.html'))
  })
}

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err)
  console.error(err)
  res.status(500).json({ error: 'Internal server error' })
})

app.listen(config.port, config.host, () => {
  console.log(`Book Heaven API listening on http://${config.host ?? 'localhost'}:${config.port}`)
  if (!firebaseConfigured) {
    console.log('Firebase token verification disabled: set FIREBASE_PROJECT_ID in server/.env to enable.')
  }
})
