import { useEffect, useState } from 'react'

export interface BookProgress {
  identifier: string
  title: string
  author: string
  coverUrl: string
  genres: string[]
  totalChapters: number
  totalDurationSeconds: number
  currentChapter: number
  currentSeconds: number
  /** Furthest position reached (seconds) per chapter index. */
  chapterWatched: Record<number, number>
  updatedAt: string
}

const PROGRESS_KEY = 'book-heaven:progress:v1'
const LOGS_KEY = 'book-heaven:logs:v1'
export const PROGRESS_CHANGED_EVENT = 'book-heaven-progress-changed'

export function localDateKey(date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

type ProgressMap = Record<string, BookProgress>
type LogMap = Record<string, number>

function readJson<T extends object>(key: string): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : ({} as T)
  } catch {
    return {} as T
  }
}

function writeJson(key: string, value: object) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage unavailable; progress still tracked in memory by the player.
  }
}

export function getProgress(identifier: string): BookProgress | null {
  return readJson<ProgressMap>(PROGRESS_KEY)[identifier] ?? null
}

export function getAllProgress(): BookProgress[] {
  return Object.values(readJson<ProgressMap>(PROGRESS_KEY)).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  )
}

export function saveProgress(progress: BookProgress) {
  const all = readJson<ProgressMap>(PROGRESS_KEY)
  all[progress.identifier] = { ...progress, updatedAt: new Date().toISOString() }
  writeJson(PROGRESS_KEY, all)
  window.dispatchEvent(new Event(PROGRESS_CHANGED_EVENT))
}

export function deleteProgress(identifier: string) {
  const all = readJson<ProgressMap>(PROGRESS_KEY)
  if (!(identifier in all)) return
  delete all[identifier]
  writeJson(PROGRESS_KEY, all)
  window.dispatchEvent(new Event(PROGRESS_CHANGED_EVENT))
}

export function addListenedSeconds(seconds: number, dateKey = localDateKey()) {
  if (!Number.isFinite(seconds) || seconds <= 0) return
  const logs = readJson<LogMap>(LOGS_KEY)
  logs[dateKey] = (logs[dateKey] ?? 0) + Math.round(seconds)
  writeJson(LOGS_KEY, logs)
  window.dispatchEvent(new Event(PROGRESS_CHANGED_EVENT))
}

export function getListeningLogs(): LogMap {
  return readJson<LogMap>(LOGS_KEY)
}

/** Replace the whole local progress map (used after a server merge on sign-in). */
export function replaceAllProgress(list: BookProgress[]) {
  const all: ProgressMap = {}
  for (const progress of list) all[progress.identifier] = progress
  writeJson(PROGRESS_KEY, all)
  window.dispatchEvent(new Event(PROGRESS_CHANGED_EVENT))
}

/** Replace the whole local listening-log map (used after a server merge on sign-in). */
export function replaceListeningLogs(logs: LogMap) {
  writeJson(LOGS_KEY, logs)
  window.dispatchEvent(new Event(PROGRESS_CHANGED_EVENT))
}

export function useAllProgress(): BookProgress[] {
  const [all, setAll] = useState<BookProgress[]>(() => getAllProgress())
  useEffect(() => {
    const refresh = () => setAll(getAllProgress())
    refresh()
    window.addEventListener(PROGRESS_CHANGED_EVENT, refresh)
    window.addEventListener('storage', refresh)
    return () => {
      window.removeEventListener(PROGRESS_CHANGED_EVENT, refresh)
      window.removeEventListener('storage', refresh)
    }
  }, [])
  return all
}

export function useListeningLogs(): LogMap {
  const [logs, setLogs] = useState<LogMap>(() => getListeningLogs())
  useEffect(() => {
    const refresh = () => setLogs(getListeningLogs())
    refresh()
    window.addEventListener(PROGRESS_CHANGED_EVENT, refresh)
    window.addEventListener('storage', refresh)
    return () => {
      window.removeEventListener(PROGRESS_CHANGED_EVENT, refresh)
      window.removeEventListener('storage', refresh)
    }
  }, [])
  return logs
}

export function useProgress(identifier: string): BookProgress | null {
  const [progress, setProgress] = useState<BookProgress | null>(() => getProgress(identifier))
  useEffect(() => {
    const refresh = () => setProgress(getProgress(identifier))
    refresh()
    window.addEventListener(PROGRESS_CHANGED_EVENT, refresh)
    window.addEventListener('storage', refresh)
    return () => {
      window.removeEventListener(PROGRESS_CHANGED_EVENT, refresh)
      window.removeEventListener('storage', refresh)
    }
  }, [identifier])
  return progress
}

export function isChapterCompleted(progress: BookProgress | null, chapterIndex: number, durationSeconds: number): boolean {
  if (!progress || durationSeconds <= 0) return false
  return (progress.chapterWatched[chapterIndex] ?? 0) >= durationSeconds * 0.9
}
