import { useCallback, useEffect, useState } from 'react'
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth'
import { firebaseAuth } from './firebase'
import { isFirebaseConfigured } from './firebaseConfig'
import { getAllProgress, getListeningLogs, replaceAllProgress, replaceListeningLogs, type BookProgress } from './listening'
import { getAllShelves, replaceAllShelves, type ShelfStatus, type StoredBook } from './localShelves'
import { getGoals, type UserGoals } from './stats'

export interface AuthUser {
  id: string
  email: string | null
  name: string | null
  avatarUrl: string | null
  preferences: UserGoals
}

interface MeResponse {
  user: AuthUser | null
  firebaseConfigured: boolean
}

const AUTH_CHANGED_EVENT = 'book-heaven-auth-changed'

export async function getIdToken(): Promise<string | null> {
  const firebaseUser = firebaseAuth?.currentUser
  if (!firebaseUser) return null
  try {
    return await firebaseUser.getIdToken()
  } catch {
    return null
  }
}

async function authedFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = await getIdToken()
  const headers = new Headers(init.headers)
  if (token) headers.set('Authorization', `Bearer ${token}`)
  return fetch(path, { ...init, headers })
}

export async function fetchMe(token?: string | null, signal?: AbortSignal): Promise<MeResponse> {
  const configured = isFirebaseConfigured()
  try {
    const headers = token ? { Authorization: `Bearer ${token}` } : undefined
    const res = await fetch('/api/auth/me', { headers, signal })
    if (!res.ok) return { user: null, firebaseConfigured: configured }
    const data = (await res.json()) as MeResponse
    return { user: data.user ?? null, firebaseConfigured: configured }
  } catch {
    // Backend unreachable (e.g. preview without the API server): treat as signed-out guest.
    return { user: null, firebaseConfigured: configured }
  }
}

export function useAuth(): MeResponse & { loading: boolean; refresh: () => void } {
  const [state, setState] = useState<MeResponse & { loading: boolean }>({
    user: null,
    firebaseConfigured: isFirebaseConfigured(),
    loading: true,
  })

  const refresh = useCallback(() => {
    void (async () => {
      const firebaseUser = firebaseAuth?.currentUser
      if (!firebaseUser) {
        setState({ user: null, firebaseConfigured: isFirebaseConfigured(), loading: false })
        return
      }
      const me = await fetchMe(await getIdToken())
      setState({
        user: me.user ?? {
          id: firebaseUser.uid,
          email: firebaseUser.email,
          name: firebaseUser.displayName,
          avatarUrl: firebaseUser.photoURL,
          preferences: getGoals(),
        },
        firebaseConfigured: isFirebaseConfigured(),
        loading: false,
      })
    })()
  }, [])

  useEffect(() => {
    if (!firebaseAuth) {
      setState({ user: null, firebaseConfigured: false, loading: false })
      return
    }
    let cancelled = false
    const unsubscribe = onAuthStateChanged(firebaseAuth, async (firebaseUser) => {
      if (cancelled) return
      if (!firebaseUser) {
        setState({ user: null, firebaseConfigured: true, loading: false })
        return
      }
      const me = await fetchMe(await getIdToken())
      if (cancelled) return
      setState({
        user: me.user ?? {
          id: firebaseUser.uid,
          email: firebaseUser.email,
          name: firebaseUser.displayName,
          avatarUrl: firebaseUser.photoURL,
          preferences: getGoals(),
        },
        firebaseConfigured: true,
        loading: false,
      })
    })
    window.addEventListener(AUTH_CHANGED_EVENT, refresh)
    return () => {
      cancelled = true
      unsubscribe()
      window.removeEventListener(AUTH_CHANGED_EVENT, refresh)
    }
  }, [refresh])

  return { ...state, refresh }
}

export function notifyAuthChanged() {
  window.dispatchEvent(new Event(AUTH_CHANGED_EVENT))
}

export async function logout(): Promise<boolean> {
  try {
    if (firebaseAuth?.currentUser) await signOut(firebaseAuth)
    notifyAuthChanged()
    return true
  } catch {
    notifyAuthChanged()
    return false
  }
}

export async function startGoogleSignIn(): Promise<{ ok: boolean; error: string | null }> {
  if (!firebaseAuth) {
    return { ok: false, error: 'Firebase is not configured yet. Fill in src/lib/firebaseConfig.ts.' }
  }
  try {
    const provider = new GoogleAuthProvider()
    provider.addScope('profile')
    provider.addScope('email')
    await signInWithPopup(firebaseAuth, provider)
    return { ok: true, error: null }
  } catch (err) {
    const code =
      err instanceof Error && 'code' in err ? String((err as { code?: unknown }).code ?? '') : ''
    // Closing the popup is not an error worth showing.
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return { ok: false, error: null }
    }
    return { ok: false, error: err instanceof Error ? err.message : 'Sign-in failed. Please try again.' }
  }
}

export async function savePreferences(goals: UserGoals): Promise<boolean> {
  try {
    const res = await authedFetch('/api/auth/preferences', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(goals),
    })
    return res.ok
  } catch {
    return false
  }
}

interface ServerBook {
  identifier: string
  title: string
  author: string
  coverUrl: string
  genres: string[]
  status: ShelfStatus
  totalChapters: number
  totalDurationSeconds: number
  currentChapter: number
  currentSeconds: number
  chapterWatched: Record<string, number>
  updatedAt: string
}

function toStoredBook(book: ServerBook): StoredBook {
  return {
    identifier: book.identifier,
    title: book.title,
    author: book.author,
    coverUrl: book.coverUrl ?? '',
    status: book.status,
    genres: Array.isArray(book.genres) ? book.genres : [],
    totalChapters: book.totalChapters ?? 0,
    updatedAt: typeof book.updatedAt === 'string' ? book.updatedAt : new Date().toISOString(),
  }
}

function toProgress(book: ServerBook): BookProgress {
  const chapterWatched: Record<number, number> = {}
  for (const [key, value] of Object.entries(book.chapterWatched ?? {})) {
    const index = Number.parseInt(key, 10)
    if (Number.isInteger(index) && typeof value === 'number' && value > 0) chapterWatched[index] = value
  }
  return {
    identifier: book.identifier,
    title: book.title,
    author: book.author,
    coverUrl: book.coverUrl ?? '',
    genres: Array.isArray(book.genres) ? book.genres : [],
    totalChapters: book.totalChapters ?? 0,
    totalDurationSeconds: book.totalDurationSeconds ?? 0,
    currentChapter: book.currentChapter ?? 0,
    currentSeconds: book.currentSeconds ?? 0,
    chapterWatched,
    updatedAt: typeof book.updatedAt === 'string' ? book.updatedAt : new Date().toISOString(),
  }
}

function hasProgressData(book: ServerBook): boolean {
  return (
    (book.currentSeconds ?? 0) > 0 ||
    Object.values(book.chapterWatched ?? {}).some((seconds) => typeof seconds === 'number' && seconds > 0)
  )
}

/**
 * Uploads this device's guest library/logs to the server and applies the merged
 * server state locally. Returns false (without marking anything) when the API is unreachable.
 */
export async function mergeGuestData(): Promise<boolean> {
  try {
    const res = await authedFetch('/api/library/merge', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        shelves: getAllShelves(),
        progress: getAllProgress(),
        logs: getListeningLogs(),
      }),
    })
    if (!res.ok) return false
    const data = (await res.json()) as { books?: ServerBook[]; logs?: Record<string, number> }
    const books = Array.isArray(data.books) ? data.books : []
    replaceAllShelves(books.map(toStoredBook))
    replaceAllProgress(books.filter(hasProgressData).map(toProgress))
    if (data.logs && typeof data.logs === 'object') replaceListeningLogs(data.logs)
    return true
  } catch {
    return false
  }
}
