import { useEffect, useState } from 'react'
import { localDateKey, type BookProgress } from './listening'
import { useAllShelves, type StoredBook } from './localShelves'

export interface UserGoals {
  dailyMinutes: number
  yearlyBooks: number
}

export const DEFAULT_GOALS: UserGoals = { dailyMinutes: 15, yearlyBooks: 12 }

/** A day counts toward the streak once at least 10 minutes were listened. */
export const STREAK_THRESHOLD_SECONDS = 600

const GOALS_KEY = 'book-heaven:goals:v1'
export const GOALS_CHANGED_EVENT = 'book-heaven-goals-changed'

export function getGoals(): UserGoals {
  try {
    const raw = localStorage.getItem(GOALS_KEY)
    if (!raw) return DEFAULT_GOALS
    const parsed = JSON.parse(raw) as Partial<UserGoals>
    return {
      dailyMinutes: parsed.dailyMinutes && parsed.dailyMinutes > 0 ? parsed.dailyMinutes : DEFAULT_GOALS.dailyMinutes,
      yearlyBooks: parsed.yearlyBooks && parsed.yearlyBooks > 0 ? parsed.yearlyBooks : DEFAULT_GOALS.yearlyBooks,
    }
  } catch {
    return DEFAULT_GOALS
  }
}

export function setGoals(goals: UserGoals) {
  try {
    localStorage.setItem(GOALS_KEY, JSON.stringify(goals))
  } catch {
    // Goals still apply for this session via the event-driven hook below.
  }
  window.dispatchEvent(new Event(GOALS_CHANGED_EVENT))
}

export function useGoals(): UserGoals {
  const [goals, setGoalsState] = useState<UserGoals>(() => getGoals())
  useEffect(() => {
    const refresh = () => setGoalsState(getGoals())
    refresh()
    window.addEventListener(GOALS_CHANGED_EVENT, refresh)
    window.addEventListener('storage', refresh)
    return () => {
      window.removeEventListener(GOALS_CHANGED_EVENT, refresh)
      window.removeEventListener('storage', refresh)
    }
  }, [])
  return goals
}

/** Shift a YYYY-MM-DD local key by whole days. */
export function addDaysToKey(dateKey: string, deltaDays: number): string {
  const [year, month, day] = dateKey.split('-').map(Number)
  const date = new Date(year, (month ?? 1) - 1, day ?? 1)
  date.setDate(date.getDate() + deltaDays)
  return localDateKey(date)
}

export function dateKeyDaysAgo(daysAgo: number): string {
  return addDaysToKey(localDateKey(), -daysAgo)
}

function qualifies(logs: Record<string, number>, dateKey: string): boolean {
  return (logs[dateKey] ?? 0) >= STREAK_THRESHOLD_SECONDS
}

export function computeStreaks(logs: Record<string, number>): { current: number; longest: number } {
  const today = localDateKey()
  // The streak stays alive until end of today: start at yesterday when today is not yet at the threshold.
  let cursor = qualifies(logs, today) ? today : addDaysToKey(today, -1)
  let current = 0
  while (qualifies(logs, cursor)) {
    current += 1
    cursor = addDaysToKey(cursor, -1)
  }

  const qualifyingDays = Object.keys(logs).filter((key) => qualifies(logs, key)).sort()
  let longest = 0
  for (const day of qualifyingDays) {
    if (qualifies(logs, addDaysToKey(day, -1))) continue
    let run = 0
    let walker = day
    while (qualifies(logs, walker)) {
      run += 1
      walker = addDaysToKey(walker, 1)
    }
    longest = Math.max(longest, run)
  }
  return { current, longest: Math.max(longest, current) }
}

export function totalListenedSeconds(logs: Record<string, number>): number {
  return Object.values(logs).reduce((sum, seconds) => sum + seconds, 0)
}

export function averageDailyMinutesLast30(logs: Record<string, number>): number {
  let total = 0
  for (let i = 0; i < 30; i += 1) total += logs[dateKeyDaysAgo(i)] ?? 0
  return total / 30 / 60
}

export interface MonthlyMinutes {
  key: string
  label: string
  minutes: number
}

export function monthlyMinutes(logs: Record<string, number>, months = 12): MonthlyMinutes[] {
  const now = new Date()
  const result: MonthlyMinutes[] = []
  for (let offset = months - 1; offset >= 0; offset -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - offset, 1)
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
    let seconds = 0
    for (const [logKey, value] of Object.entries(logs)) {
      if (logKey.startsWith(key)) seconds += value
    }
    result.push({
      key,
      label: date.toLocaleDateString(undefined, { month: 'short' }),
      minutes: Math.round(seconds / 60),
    })
  }
  return result
}

export interface YearCount {
  year: number
  count: number
}

export function booksFinishedByYear(shelves: StoredBook[]): YearCount[] {
  const counts = new Map<number, number>()
  for (const book of shelves) {
    if (book.status !== 'FINISHED_READING') continue
    const year = new Date(book.updatedAt).getFullYear()
    if (Number.isFinite(year)) counts.set(year, (counts.get(year) ?? 0) + 1)
  }
  const currentYear = new Date().getFullYear()
  if (!counts.has(currentYear)) counts.set(currentYear, 0)
  return [...counts.entries()]
    .map(([year, count]) => ({ year, count }))
    .sort((a, b) => a.year - b.year)
}

export interface HeatmapDay {
  dateKey: string
  seconds: number
}

export function heatmapDays(logs: Record<string, number>, days = 365): HeatmapDay[] {
  const result: HeatmapDay[] = []
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const dateKey = dateKeyDaysAgo(offset)
    result.push({ dateKey, seconds: logs[dateKey] ?? 0 })
  }
  return result
}

export interface TopCount {
  label: string
  count: number
}

export function topCounts(values: string[], limit = 5): TopCount[] {
  const counts = new Map<string, number>()
  for (const value of values) {
    const label = value.trim()
    if (label) counts.set(label, (counts.get(label) ?? 0) + 1)
  }
  return [...counts.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, limit)
}

/** Seconds listened to a book, approximated by the furthest-watched watermark per chapter. */
export function watchedSeconds(progress: BookProgress | null | undefined): number {
  if (!progress) return 0
  return Object.values(progress.chapterWatched).reduce((sum, seconds) => sum + seconds, 0)
}

export function progressPercent(progress: BookProgress | null | undefined): number {
  if (!progress || progress.totalDurationSeconds <= 0) return 0
  return Math.min(100, Math.max(0, Math.round((watchedSeconds(progress) / progress.totalDurationSeconds) * 100)))
}

export function formatDateLong(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

export function useFinishedShelves(): StoredBook[] {
  return useAllShelves().filter((book) => book.status === 'FINISHED_READING')
}
