import { useEffect, useState } from 'react'
import { openDB, type IDBPDatabase } from 'idb'

const DB_NAME = 'book-heaven-audio'
const BLOB_STORE = 'chapter-audio'
const INDEX_STORE = 'chapter-index'
export const OFFLINE_CHANGED_EVENT = 'book-heaven-offline-changed'

interface ChapterIndexEntry {
  key: string
  identifier: string
  chapterIndex: number
  size: number
  savedAt: string
}

/** Book facts recorded at download time, so downloads can be listed by title. */
export interface DownloadedBookMeta {
  title: string
  author: string
  language: string | null
  totalChapters: number
}

export interface OfflineBookSummary {
  identifier: string
  chapterCount: number
  totalSize: number
  lastSavedAt: string | null
}

const DOWNLOAD_META_KEY = 'book-heaven:download-meta:v1'

function loadDownloadMeta(): Record<string, DownloadedBookMeta> {
  try {
    const raw = localStorage.getItem(DOWNLOAD_META_KEY)
    return raw ? (JSON.parse(raw) as Record<string, DownloadedBookMeta>) : {}
  } catch {
    return {}
  }
}

function saveDownloadMeta(meta: Record<string, DownloadedBookMeta>): void {
  try {
    localStorage.setItem(DOWNLOAD_META_KEY, JSON.stringify(meta))
  } catch {
    // Storage unavailable; the download still lists via shelf metadata.
  }
}

export function getDownloadMeta(identifier: string): DownloadedBookMeta | null {
  return loadDownloadMeta()[identifier] ?? null
}

function recordDownloadMeta(identifier: string, meta: DownloadedBookMeta): void {
  const all = loadDownloadMeta()
  all[identifier] = meta
  saveDownloadMeta(all)
}

function removeDownloadMeta(identifier: string): void {
  const all = loadDownloadMeta()
  if (!(identifier in all)) return
  delete all[identifier]
  saveDownloadMeta(all)
}

async function getAllIndexEntries(): Promise<ChapterIndexEntry[]> {
  const database = await db()
  return (await database.getAll(INDEX_STORE)) as ChapterIndexEntry[]
}

let dbPromise: Promise<IDBPDatabase> | null = null

function db(): Promise<IDBPDatabase> {
  dbPromise ??= openDB(DB_NAME, 1, {
    upgrade(database) {
      database.createObjectStore(BLOB_STORE)
      database.createObjectStore(INDEX_STORE, { keyPath: 'key' })
    },
  })
  return dbPromise
}

export function chapterKey(identifier: string, chapterIndex: number): string {
  return `${identifier}_${chapterIndex}`
}

export async function saveChapterAudio(
  identifier: string,
  chapterIndex: number,
  blob: Blob,
  meta?: DownloadedBookMeta,
): Promise<void> {
  const database = await db()
  const key = chapterKey(identifier, chapterIndex)
  const tx = database.transaction([BLOB_STORE, INDEX_STORE], 'readwrite')
  await tx.objectStore(BLOB_STORE).put(blob, key)
  await tx.objectStore(INDEX_STORE).put({
    key,
    identifier,
    chapterIndex,
    size: blob.size,
    savedAt: new Date().toISOString(),
  } satisfies ChapterIndexEntry)
  await tx.done
  if (meta) recordDownloadMeta(identifier, meta)
  window.dispatchEvent(new Event(OFFLINE_CHANGED_EVENT))
}

export async function getChapterAudio(identifier: string, chapterIndex: number): Promise<Blob | null> {
  const database = await db()
  const blob = (await database.get(BLOB_STORE, chapterKey(identifier, chapterIndex))) as Blob | undefined
  return blob ?? null
}

// Downloads themselves live only in IndexedDB (their IA server-host URL is
// outside the service-worker cache patterns), but the streaming fallback
// (archive.org/download/<identifier>/...) can leave a Cache Storage copy —
// purge it too, so deleting truly frees the space.
async function purgeStreamCache(identifier: string): Promise<void> {
  if (!('caches' in window)) return
  try {
    const names = await caches.keys()
    await Promise.all(
      names.map(async (name) => {
        const cache = await caches.open(name)
        const requests = await cache.keys()
        await Promise.all(
          requests
            .filter((request) => request.url.includes(`/${identifier}/`))
            .map((request) => cache.delete(request)),
        )
      }),
    )
  } catch {
    // Best-effort: the IndexedDB copy is already gone and any Cache Storage
    // entry expires within 24h.
  }
}

export async function deleteChapterAudio(identifier: string, chapterIndex: number): Promise<void> {
  const database = await db()
  const key = chapterKey(identifier, chapterIndex)
  const tx = database.transaction([BLOB_STORE, INDEX_STORE], 'readwrite')
  await tx.objectStore(BLOB_STORE).delete(key)
  await tx.objectStore(INDEX_STORE).delete(key)
  await tx.done
  await purgeStreamCache(identifier)
  if ((await countOfflineChapters(identifier)) === 0) removeDownloadMeta(identifier)
  window.dispatchEvent(new Event(OFFLINE_CHANGED_EVENT))
}

/** Delete every downloaded chapter of a book (shelf and progress are kept). */
export async function deleteAllChapterAudio(identifier: string): Promise<void> {
  const entries = (await getAllIndexEntries()).filter((entry) => entry.identifier === identifier)
  if (entries.length > 0) {
    const database = await db()
    const tx = database.transaction([BLOB_STORE, INDEX_STORE], 'readwrite')
    for (const entry of entries) {
      await tx.objectStore(BLOB_STORE).delete(entry.key)
      await tx.objectStore(INDEX_STORE).delete(entry.key)
    }
    await tx.done
  }
  await purgeStreamCache(identifier)
  removeDownloadMeta(identifier)
  window.dispatchEvent(new Event(OFFLINE_CHANGED_EVENT))
}

/** Presence check against the small index store only — never loads audio blobs. */
export async function hasChapterAudio(identifier: string, chapterIndex: number): Promise<boolean> {
  const database = await db()
  const entry = await database.get(INDEX_STORE, chapterKey(identifier, chapterIndex))
  return entry !== undefined
}

export async function countOfflineChapters(identifier: string): Promise<number> {
  const entries = await getAllIndexEntries()
  return entries.filter((entry) => entry.identifier === identifier).length
}

/** One summary per book with downloaded chapters, most recently saved first. */
export async function listOfflineBooks(): Promise<OfflineBookSummary[]> {
  const entries = await getAllIndexEntries()
  const byIdentifier = new Map<string, OfflineBookSummary>()
  for (const entry of entries) {
    const existing = byIdentifier.get(entry.identifier)
    if (existing) {
      existing.chapterCount += 1
      existing.totalSize += entry.size
      if (entry.savedAt > (existing.lastSavedAt ?? '')) existing.lastSavedAt = entry.savedAt
    } else {
      byIdentifier.set(entry.identifier, {
        identifier: entry.identifier,
        chapterCount: 1,
        totalSize: entry.size,
        lastSavedAt: entry.savedAt,
      })
    }
  }
  return [...byIdentifier.values()].sort((a, b) =>
    (b.lastSavedAt ?? '').localeCompare(a.lastSavedAt ?? ''),
  )
}

/** Fetch an MP3 with byte-count progress (used for offline downloads). */
export async function fetchAudioBlob(
  url: string,
  onProgress?: (loadedBytes: number, totalBytes: number | null) => void,
  signal?: AbortSignal,
): Promise<Blob> {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error(`Download failed (${response.status})`)
  const totalBytes = Number(response.headers.get('content-length')) || null
  if (!response.body || !onProgress) return response.blob()

  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let loaded = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    loaded += value.byteLength
    onProgress(loaded, totalBytes)
  }
  return new Blob(chunks as BlobPart[], { type: response.headers.get('content-type') ?? 'audio/mpeg' })
}

export function useOfflineChapter(identifier: string, chapterIndex: number): boolean {
  const [downloaded, setDownloaded] = useState(false)
  useEffect(() => {
    let cancelled = false
    const refresh = () => {
      hasChapterAudio(identifier, chapterIndex)
        .then((found) => {
          if (!cancelled) setDownloaded(found)
        })
        .catch(() => {
          if (!cancelled) setDownloaded(false)
        })
    }
    refresh()
    window.addEventListener(OFFLINE_CHANGED_EVENT, refresh)
    return () => {
      cancelled = true
      window.removeEventListener(OFFLINE_CHANGED_EVENT, refresh)
    }
  }, [identifier, chapterIndex])
  return downloaded
}

export function useOfflineBooks(): OfflineBookSummary[] {
  const [books, setBooks] = useState<OfflineBookSummary[]>([])
  useEffect(() => {
    let cancelled = false
    const refresh = () => {
      listOfflineBooks()
        .then((found) => {
          if (!cancelled) setBooks(found)
        })
        .catch(() => {
          if (!cancelled) setBooks([])
        })
    }
    refresh()
    window.addEventListener(OFFLINE_CHANGED_EVENT, refresh)
    return () => {
      cancelled = true
      window.removeEventListener(OFFLINE_CHANGED_EVENT, refresh)
    }
  }, [])
  return books
}

export function useOfflineCount(identifier: string): number {
  const [count, setCount] = useState(0)
  useEffect(() => {
    let cancelled = false
    const refresh = () => {
      countOfflineChapters(identifier)
        .then((found) => {
          if (!cancelled) setCount(found)
        })
        .catch(() => {
          if (!cancelled) setCount(0)
        })
    }
    refresh()
    window.addEventListener(OFFLINE_CHANGED_EVENT, refresh)
    return () => {
      cancelled = true
      window.removeEventListener(OFFLINE_CHANGED_EVENT, refresh)
    }
  }, [identifier])
  return count
}
