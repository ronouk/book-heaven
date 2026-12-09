// Firebase project config for the "Book Heaven" web app.
//
// HOW TO FILL THIS IN:
// 1. Firebase Console -> Project overview -> gear icon (Project settings)
//    -> "Your apps" -> your Web app (book-heaven) -> "Firebase SDK snippet"
//    -> Config. Copy each value below exactly as shown there.
// 2. Authentication -> Sign-in method -> Google -> Enable (required for
//    the "Continue with Google" button). "localhost" is an authorized
//    domain by default, so local dev works as-is.
// 3. Paste the values here, save, and tell Claude the file is filled.
//    This config is loaded by src/lib/firebase.ts and used for Google
//    sign-in via Firebase Auth.
//
// NOTE: these web config values are identifiers, not secrets — Firebase
// protects access with Auth rules and authorized domains, not by hiding
// the apiKey. Still, never paste service-account keys or secrets here.

export const firebaseConfig = {
  // Web API key (starts with "AIza...")
  apiKey: 'AIzaSyAAFHb2Ql-uUmiLTdZhiaNhLQD1mGPBGBk',
  // e.g. "book-heaven-12345.firebaseapp.com"
  authDomain: 'book-heaven-3d973.firebaseapp.com',
  // e.g. "book-heaven-12345"
  projectId: 'book-heaven-3d973',
  // e.g. "book-heaven-12345.appspot.com"
  storageBucket: 'book-heaven-3d973.firebasestorage.app',
  // Numeric sender ID as a string
  messagingSenderId: '984223186303',
  // e.g. "1:123456789012:web:abcdef1234567890abcdef"
  appId: '1:984223186303:web:bfb704929e8c130006ee4a',
  // Only present if Google Analytics is enabled on the web app; may stay empty.
  measurementId: 'G-V099Z464VV',
}

export function isFirebaseConfigured(): boolean {
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.authDomain &&
      firebaseConfig.projectId &&
      firebaseConfig.appId,
  )
}
