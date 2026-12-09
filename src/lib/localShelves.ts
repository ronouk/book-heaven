import { useEffect, useState } from 'react'

export type ShelfStatus = 'WANT_TO_READ' | 'CURRENTLY_READING' | 'FINISHED_READING'

export const SHELF_LABELS: Record<ShelfStatus, string> = {
  WANT_TO_READ: 'Want to Read',
  CURRENTLY_READING: 'Currently Reading',
  FINISHED_READING: 'Finished Reading',
}

export interface StoredBook {
  identifier: string
  title: string
  author: string
  coverUrl: string
  status: ShelfStatus
  genres: string[]
  // Display name stored when the book was shelved; absent on older entries.
  language?: string | null
  totalChapters: number
  updatedAt: string
}

const STORAGE_KEY = 'book-heaven:shelves:v1'
const CHANGE_EVENT = 'book-heaven-shelves-changed'

type ShelfMap = Record<string, StoredBook>

function loadShelves(): ShelfMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as ShelfMap) : {}
  } catch {
    return {}
  }
}

function saveShelves(shelves: ShelfMap) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(shelves))
  } catch {
    // Storage unavailable; shelf changes apply to this session only.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT))
}

export function getShelf(identifier: string): StoredBook | null {
  return loadShelves()[identifier] ?? null
}

export function getAllShelves(): StoredBook[] {
  return Object.values(loadShelves()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export function setShelf(book: Omit<StoredBook, 'status' | 'updatedAt'>, status: ShelfStatus | null) {
  const shelves = loadShelves()
  if (status === null) {
    delete shelves[book.identifier]
  } else {
    shelves[book.identifier] = { ...book, status, updatedAt: new Date().toISOString() }
  }
  saveShelves(shelves)
}

/** Replace the whole local shelf map (used after a server merge on sign-in). */
export function replaceAllShelves(books: StoredBook[]) {
  const shelves: ShelfMap = {}
  for (const book of books) shelves[book.identifier] = book
  saveShelves(shelves)
}

export function useAllShelves(): StoredBook[] {
  const [shelves, setShelves] = useState<StoredBook[]>(() => getAllShelves())
  useEffect(() => {
    const refresh = () => setShelves(getAllShelves())
    refresh()
    window.addEventListener(CHANGE_EVENT, refresh)
    window.addEventListener('storage', refresh)
    return () => {
      window.removeEventListener(CHANGE_EVENT, refresh)
      window.removeEventListener('storage', refresh)
    }
  }, [])
  return shelves
}

export function useShelf(identifier: string): StoredBook | null {
  const [stored, setStored] = useState<StoredBook | null>(() => getShelf(identifier))
  useEffect(() => {
    setStored(getShelf(identifier))
    const refresh = () => setStored(getShelf(identifier))
    window.addEventListener(CHANGE_EVENT, refresh)
    window.addEventListener('storage', refresh)
    return () => {
      window.removeEventListener(CHANGE_EVENT, refresh)
      window.removeEventListener('storage', refresh)
    }
  }, [identifier])
  return stored
}
