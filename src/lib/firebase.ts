import { initializeApp, type FirebaseApp } from 'firebase/app'
import { getAuth, type Auth } from 'firebase/auth'
import { firebaseConfig, isFirebaseConfigured } from './firebaseConfig'

// Null when the config file has not been filled in yet: the app then stays
// in guest mode instead of crashing on Firebase init.
export const firebaseApp: FirebaseApp | null = isFirebaseConfigured()
  ? initializeApp(firebaseConfig)
  : null

export const firebaseAuth: Auth | null = firebaseApp ? getAuth(firebaseApp) : null
