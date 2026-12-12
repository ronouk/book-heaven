import { useMemo, useState } from 'react'
import { ArrowRight, Flame, Play } from 'lucide-react'
import { Link } from 'react-router-dom'
import { localDateKey, useAllProgress, useListeningLogs } from '../lib/listening'
import { useAuth } from '../lib/auth'
import { computeStreaks, progressPercent, useGoals } from '../lib/stats'
import { usePlayer } from '../player/PlayerContext'
import { localCoverUrl } from '../lib/archive'
import BookCover from './BookCover'

const RING_RADIUS = 15
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS

export default function HomeStatsStrip() {
  const { user } = useAuth()
  const logs = useListeningLogs()
  const allProgress = useAllProgress()
  const goals = useGoals()
  const player = usePlayer()
  const [error, setError] = useState<string | null>(null)

  const streak = useMemo(() => computeStreaks(logs), [logs])
  const todaySeconds = logs[localDateKey()] ?? 0
  const goalSeconds = goals.dailyMinutes * 60
  const ringPercent = Math.min(100, Math.round((todaySeconds / goalSeconds) * 100))

  const continueBook = useMemo(
    () => allProgress.find((progress) => progressPercent(progress) < 100) ?? null,
    [allProgress],
  )

  // Streak/continue data belongs to the account library; guests sign in first.
  if (!user) return null

  if (Object.keys(logs).length === 0 && allProgress.length === 0) return null

  const resume = () => {
    if (!continueBook) return
    setError(null)
    void player.playIdentifier(continueBook.identifier).catch(() => {
      setError('Could not resume playback. Check your connection and try again.')
    })
  }

  return (
    <section className="mt-8 grid grid-cols-1 gap-3 md:grid-cols-[auto_1fr] md:items-stretch" aria-label="Your listening">
      {user && (
      <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-subtle bg-surface px-4 py-3">
        <span className="relative flex h-10 w-10 shrink-0 items-center justify-center" aria-hidden="true">
          <svg viewBox="0 0 36 36" className="absolute inset-0 h-10 w-10 -rotate-90">
            <circle cx="18" cy="18" r={RING_RADIUS} fill="none" strokeWidth="3" className="stroke-elevated" />
            <circle
              cx="18"
              cy="18"
              r={RING_RADIUS}
              fill="none"
              strokeWidth="3"
              strokeLinecap="round"
              className="stroke-streak"
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={RING_CIRCUMFERENCE - (ringPercent / 100) * RING_CIRCUMFERENCE}
            />
          </svg>
          <Flame className="h-5 w-5 text-streak" />
        </span>
        <div className="min-w-0">
          <p className="tabular text-sm font-semibold">
            {streak.current} day{streak.current === 1 ? '' : 's'} streak
          </p>
          <p className="tabular text-xs text-muted">
            {Math.round(todaySeconds / 60)} of {goals.dailyMinutes} mins today
          </p>
        </div>
        <Link
          to="/stats"
          className="btn-light ml-2 flex min-h-10 sm:min-h-11 shrink-0 items-center gap-1 rounded-full px-2 text-sm font-medium whitespace-nowrap text-accent hover:text-accent-hover"
        >
          Stats <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
      )}

      {continueBook && (
        <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-subtle bg-surface px-4 py-3">
          <Link
            to={`/book/${encodeURIComponent(continueBook.identifier)}`}
            className="w-11 shrink-0 overflow-hidden rounded-md"
            aria-label={`View ${continueBook.title}`}
          >
            <BookCover
              identifier={continueBook.identifier}
              title={continueBook.title}
              author={continueBook.author}
              localCover={localCoverUrl(continueBook.identifier)}
            />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold" title={continueBook.title}>
              {continueBook.title}
            </p>
            <p className="tabular truncate text-xs text-muted">
              Chapter {continueBook.currentChapter + 1} of {continueBook.totalChapters} • {progressPercent(continueBook)}%
            </p>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-elevated" aria-hidden="true">
              <div className="h-full rounded-full bg-accent" style={{ width: `${progressPercent(continueBook)}%` }} />
            </div>
            {error && (
              <p className="mt-1 text-xs text-streak" role="alert">
                {error}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={resume}
            className="btn-light flex min-h-10 sm:min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-accent px-4 text-sm font-semibold text-white transition hover:bg-accent-hover"
          >
            <Play className="h-4 w-4 fill-current" /> Resume
          </button>
        </div>
      )}
    </section>
  )
}
