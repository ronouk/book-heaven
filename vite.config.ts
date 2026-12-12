import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import os from 'node:os'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const certDir = path.join(os.homedir(), 'AppData', 'Local', 'Local-SSL-Certificates')
const keyPath = path.join(certDir, 'localhost+2-key.pem')
const certPath = path.join(certDir, 'localhost+2.pem')
const hasCerts = fs.existsSync(keyPath) && fs.existsSync(certPath)

// Subpath deploys (e.g. GitHub Pages project sites) set VITE_BASE=/book-heaven/.
const base = loadEnv(process.env.NODE_ENV ?? 'development', process.cwd(), '').VITE_BASE ?? '/'

// The API server (port 4000) is optional in dev: the frontend's guest mode
// works without it, and on GitHub Pages there is no API at all. Probing before
// proxying lets a missing backend answer 404 quietly (every API caller treats
// non-OK as guest mode) instead of logging ECONNREFUSED traces per request.
// The result is cached for 5s so a backend started/stopped mid-session is
// picked up quickly without a probe per request.
let apiUp: boolean | null = null
let apiCheckedAt = 0
async function isApiUp(): Promise<boolean> {
  if (apiUp !== null && Date.now() - apiCheckedAt < 5000) return apiUp
  apiUp = await new Promise<boolean>((resolve) => {
    const socket = net.connect(4000, '127.0.0.1')
    socket.once('connect', () => {
      socket.destroy()
      resolve(true)
    })
    socket.once('error', () => resolve(false))
    socket.setTimeout(500, () => {
      socket.destroy()
      resolve(false)
    })
  })
  apiCheckedAt = Date.now()
  return apiUp
}

const apiProxy = {
  target: 'http://localhost:4000',
  bypass: async () => ((await isApiUp()) ? undefined : false),
}

// https://vite.dev/config/
export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Book Heaven',
        short_name: 'Book Heaven',
        id: base,
        description: 'Free public-domain audiobooks with listening streaks and offline playback.',
        theme_color: '#22C55E',
        background_color: '#090D16',
        display: 'standalone',
        orientation: 'portrait',
        start_url: base,
        scope: base,
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          {
            src: 'icons/maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        runtimeCaching: [
          {
            // Search results and book metadata change slowly; serving the
            // cached copy instantly (and refreshing it in the background)
            // makes repeat searches/refinements feel immediate.
            urlPattern: /^https:\/\/archive\.org\/(advancedsearch|metadata)\//,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'archive-metadata',
              expiration: { maxAgeSeconds: 60 * 60 * 24, maxEntries: 300 },
            },
          },
          {
            // Webfont CSS changes rarely. (No runtime rule for
            // archive.org/download/: downloaded chapters live in IndexedDB,
            // and caching streamed audio would only duplicate that copy —
            // range responses aren't cacheable anyway.)
            urlPattern: /^https:\/\/fonts\.googleapis\.com\//,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'google-fonts-css',
              expiration: { maxAgeSeconds: 60 * 60 * 24 * 7, maxEntries: 10 },
            },
          },
          {
            // Font files are served under hashed, immutable URLs.
            urlPattern: /^https:\/\/fonts\.gstatic\.com\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-files',
              expiration: { maxAgeSeconds: 60 * 60 * 24 * 365, maxEntries: 100 },
            },
          },
          {
            urlPattern: /^https:\/\/openlibrary\.org\/search\.json/,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'openlibrary-search',
              expiration: { maxAgeSeconds: 60 * 60 * 24 * 7, maxEntries: 300 },
            },
          },
          {
            // Bundled snapshot covers (public/covers, same-origin, generated
            // daily): cache-first so repeat visits never refetch them.
            urlPattern: ({ url }) => url.pathname.includes('/covers/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'bundled-covers',
              expiration: { maxAgeSeconds: 60 * 60 * 24 * 30, maxEntries: 300 },
            },
          },
          {
            // Book covers served by Archive.org itself (the grid thumbnails):
            // cache-first so homepage grids paint instantly on repeat visits.
            urlPattern: /^https:\/\/archive\.org\/services\/img\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'archive-covers',
              expiration: { maxAgeSeconds: 60 * 60 * 24 * 30, maxEntries: 500 },
            },
          },
          {
            urlPattern: /^https:\/\/covers\.openlibrary\.org\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'covers',
              expiration: { maxAgeSeconds: 60 * 60 * 24 * 30, maxEntries: 500 },
            },
          },
        ],
      },
    }),
  ],
  server: {
    port: 5173,
    proxy: {
      '/api': apiProxy,
    },
    ...(hasCerts && {
      https: {
        key: fs.readFileSync(keyPath),
        cert: fs.readFileSync(certPath),
      },
    }),
  },
  preview: {
    proxy: {
      '/api': apiProxy,
    },
  },
})
