import 'dotenv/config'

export const config = {
  port: Number.parseInt(process.env.PORT ?? '4000', 10),
  // Firebase project ID (same value as projectId in src/lib/firebaseConfig.ts).
  // Used to verify Firebase ID tokens; must match the web app's Firebase project.
  firebaseProjectId: process.env.FIREBASE_PROJECT_ID || '',
}

export const firebaseConfigured = Boolean(config.firebaseProjectId)
