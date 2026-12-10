import 'dotenv/config'

export const config = {
  port: Number.parseInt(process.env.PORT ?? '4000', 10),
  // Bind host; set HOST=127.0.0.1 when behind a reverse proxy (see deploy/).
  host: process.env.HOST || undefined,
  // Firebase project ID (same value as projectId in src/lib/firebaseConfig.ts).
  // Used to verify Firebase ID tokens; must match the web app's Firebase project.
  firebaseProjectId: process.env.FIREBASE_PROJECT_ID || '',
  // Browser origins allowed to call the API cross-origin (comma-separated).
  // Defaults to '*' for local dev; set CLIENT_ORIGIN on the API host in production
  // (include dev origins like https://localhost:5173 to test against it).
  clientOrigins: (process.env.CLIENT_ORIGIN || '*')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
}

export const firebaseConfigured = Boolean(config.firebaseProjectId)
