import fs from 'node:fs'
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
        description: 'Free public-domain audiobooks with listening streaks and offline playback.',
        theme_color: '#4F46E5',
        background_color: '#090D16',
        display: 'standalone',
        start_url: base,
        scope: base,
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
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
            urlPattern: /^https:\/\/archive\.org\/(advancedsearch|metadata|download)\//,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'archive-metadata',
              expiration: { maxAgeSeconds: 60 * 60 * 24, maxEntries: 200 },
            },
          },
          {
            urlPattern: /^https:\/\/openlibrary\.org\/search\.json/,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'openlibrary-search',
              expiration: { maxAgeSeconds: 60 * 60 * 24 * 7, maxEntries: 300 },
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
      '/api': 'http://localhost:4000',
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
      '/api': 'http://localhost:4000',
    },
  },
})
