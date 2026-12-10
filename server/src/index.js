import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { optionalAuth } from './auth.js'
import { config, firebaseConfigured } from './config.js'
import { authRouter } from './routes/auth.js'
import { libraryRouter } from './routes/library.js'
import { statsRouter } from './routes/stats.js'

const app = express()
// Behind the Plesk/nginx reverse proxy on the same host: trust loopback
// proxies so req.ip reflects the real client (used by the rate limiters).
app.set('trust proxy', 'loopback')
const srcDir = path.dirname(fileURLToPath(import.meta.url))
const distDir = path.resolve(srcDir, '../../dist')

app.use(express.json({ limit: '1mb' }))

// Security headers. The strict CSP is scoped to /api (JSON only); applying
// it to the statically served frontend would block its own scripts.
app.use((req, res, next) => {
  res.header('X-Content-Type-Options', 'nosniff')
  res.header('X-Frame-Options', 'DENY')
  res.header('Referrer-Policy', 'no-referrer')
  res.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
  if (req.path.startsWith('/api')) {
    res.header('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'")
    // Authenticated library/stats payloads must never sit in shared caches.
    res.header('Cache-Control', 'no-store')
  }
  next()
})

// Cross-origin calls from the static frontend (bearer-token auth, no cookies).
app.use((req, res, next) => {
  const origin = req.get('origin')
  if (origin && config.clientOrigins.includes('*')) {
    res.header('Access-Control-Allow-Origin', '*')
  } else if (origin && config.clientOrigins.includes(origin)) {
    res.header('Access-Control-Allow-Origin', origin)
  }
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  res.header('Access-Control-Allow-Methods', 'GET,POST,PATCH,OPTIONS')
  if (req.method === 'OPTIONS') return res.sendStatus(204)
  next()
})
// Per-IP fixed-window rate limits (in-memory; generous enough that normal
// app bursts — login merges, shelf writes — never trip them).
function createRateLimiter({ windowMs, max, methods }) {
  const hits = new Map()
  return (req, res, next) => {
    if (methods && !methods.includes(req.method)) return next()
    const key = req.ip || req.socket.remoteAddress || 'unknown'
    const now = Date.now()
    let entry = hits.get(key)
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs }
      hits.set(key, entry)
    }
    entry.count++
    if (hits.size > 10000) {
      for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k)
    }
    if (entry.count > max) {
      res.set('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)))
      return res.status(429).json({ error: 'Too many requests' })
    }
    next()
  }
}
app.use('/api', createRateLimiter({ windowMs: 60000, max: 600 }))
app.use('/api', createRateLimiter({ windowMs: 60000, max: 180, methods: ['POST', 'PATCH', 'PUT', 'DELETE'] }))

app.use(optionalAuth)

app.get('/api/health', (req, res) => {
  res.json({ ok: true, firebaseConfigured, signedIn: Boolean(req.user) })
})
app.use('/api/auth', authRouter)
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
