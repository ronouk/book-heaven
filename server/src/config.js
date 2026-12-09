import 'dotenv/config'

export const config = {
  port: Number.parseInt(process.env.PORT ?? '4000', 10),
  // Firebase project ID (same value as projectId in src/lib/firebaseConfig.ts).
  // Used to verify Firebase ID tokens; must match the web app's Firebase project.
  firebaseProjectId: process.env.FIREBASE_PROJECT_ID || '',
  // Browser origin allowed to call the API cross-origin (the static site).
  // Defaults to '*' for local dev; set CLIENT_ORIGIN on the API host in production.
  clientOrigin: process.env.CLIENT_ORIGIN || '*',
}

export const firebaseConfigured = Boolean(config.firebaseProjectId)
