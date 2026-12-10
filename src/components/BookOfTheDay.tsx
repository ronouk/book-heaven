import { useEffect, useState } from 'react'
import { ArrowRight, Clock, Download, Pause, Play, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import { fetchTopDownloadedBooks, sourceLabel, type BookSummary } from '../lib/archive'
import { formatCount } from '../lib/format'
import { prefetchBookDetail, prefetchRoute } from '../lib/prefetch'
import { usePlayer } from '../player/PlayerContext'
import BookCover from './BookCover'

function dayKeyOf(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`
}

/** Same book for everyone on the same local day; changes at local midnight. */
function dailyIndex(length: number, key: string): number {
  let hash = 5381
  for (let i = 0; i < key.length; i += 1) {
    hash = ((hash << 5) + hash + key.charCodeAt(i)) >>> 0
  }
  return hash % length
}

export default function BookOfTheDay() {
  const player = usePlayer()
  const [books, setBooks] = useState<BookSummary[]>([])
  const [failed, setFailed] = useState(false)
  const [dayKey, setDayKey] = useState(() => dayKeyOf(new Date()))

  useEffect(() => {
    let cancelled = false
    fetchTopDownloadedBooks(100)
      .then((fetched) => {
        if (cancelled) return
        if (fetched.length === 0) {
          setFailed(true)
          return
        }
        setBooks(fetched)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Roll over at local midnight even while the app stays open; refocusing
  // covers timers throttled in a background tab.
  useEffect(() => {
    let timer = 0
    function schedule() {
      const now = new Date()
      const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
      timer = window.setTimeout(() => {
        setDayKey(dayKeyOf(new Date()))
        schedule()
      }, nextMidnight.getTime() - now.getTime())
    }
    const refreshDay = () => setDayKey(dayKeyOf(new Date()))
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refreshDay()
    }
    schedule()
    window.addEventListener('focus', refreshDay)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('focus', refreshDay)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  const book = books.length > 0 ? (books[dailyIndex(books.length, dayKey)] ?? null) : null

  if (failed) return null

  if (!book) {
    return (
      <section aria-label="Book of the day" aria-busy="true" className="w-full">
        <div className="rounded-2xl border border-subtle bg-surface p-4 sm:p-5">
          <div className="h-4 w-32 animate-pulse rounded bg-elevated" />
          <div className="mt-4 flex gap-4">
            <div className="aspect-[2/3] w-28 shrink-0 animate-pulse rounded-xl bg-elevated sm:w-32" />
            <div className="min-w-0 flex-1">
              <div className="h-5 w-3/4 animate-pulse rounded bg-elevated" />
              <div className="mt-2 h-4 w-1/2 animate-pulse rounded bg-elevated" />
              <div className="mt-3 h-3 w-2/3 animate-pulse rounded bg-elevated" />
              <div className="mt-5 flex gap-2">
                <div className="h-10 w-24 animate-pulse rounded-full bg-elevated sm:h-11" />
                <div className="h-10 w-28 animate-pulse rounded-full bg-elevated sm:h-11" />
              </div>
            </div>
          </div>
        </div>
      </section>
    )
  }

  const href = `/book/${encodeURIComponent(book.identifier)}`
  const isCurrent = player.book?.identifier === book.identifier
  const showPause = isCurrent && player.isPlaying

  return (
    <section aria-label="Book of the day" className="w-full">
      <div className="rounded-2xl border border-subtle bg-surface p-4 sm:p-5">
        <p className="flex items-center gap-2 text-xs font-semibold tracking-wide text-accent uppercase">
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          Book of the Day
        </p>
        <div className="mt-4 flex gap-4">
          <Link
            to={href}
            onMouseEnter={() => {
              prefetchBookDetail(book.identifier)
              prefetchRoute('book')
            }}
            onFocus={() => {
              prefetchBookDetail(book.identifier)
              prefetchRoute('book')
            }}
            aria-label={`View details for ${book.title}`}
            className="w-28 shrink-0 self-start sm:w-32"
          >
            <BookCover identifier={book.identifier} title={book.title} author={book.author} className="rounded-xl" eager />
          </Link>
          <div className="flex min-w-0 flex-1 flex-col">
            <Link
              to={href}
              onMouseEnter={() => {
                prefetchBookDetail(book.identifier)
                prefetchRoute('book')
              }}
              onFocus={() => {
                prefetchBookDetail(book.identifier)
                prefetchRoute('book')
              }}
              className="font-serif text-lg leading-snug font-bold text-primary transition line-clamp-3 hover:text-accent sm:text-xl"
            >
              {book.title}
            </Link>
            <p className="mt-1 truncate text-sm text-secondary">{book.author}</p>
            <p className="tabular mt-2 flex flex-wrap items-center gap-2 text-[11px] text-muted">
              <span className="rounded-full border border-subtle px-1.5 py-0.5 font-medium">{sourceLabel(book)}</span>
              {book.language && (
                <span className="rounded-full border border-subtle px-1.5 py-0.5 font-medium">{book.language}</span>
              )}
              {book.runtime ? (
                <span className="flex items-center gap-1">
                  <Clock className="h-3 w-3" aria-hidden="true" /> {book.runtime}
                </span>
              ) : null}
              <span className="flex items-center gap-1">
                <Download className="h-3 w-3" aria-hidden="true" /> {formatCount(book.downloads)} downloads
              </span>
            </p>
            <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
              <button
                type="button"
                onClick={() => {
                  if (isCurrent) player.toggle()
                  else void player.playIdentifier(book.identifier).catch(() => {})
                }}
                aria-label={showPause ? `Pause ${book.title}` : `Play ${book.title}`}
                className="flex min-h-10 items-center gap-2 rounded-full bg-accent px-4 text-sm font-semibold text-white transition hover:bg-accent-hover sm:min-h-11 sm:px-5"
              >
                {showPause ? (
                  <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
                ) : (
                  <Play className="ml-0.5 h-4 w-4 fill-current" aria-hidden="true" />
                )}
                {showPause ? 'Pause' : 'Play'}
              </button>
              <Link
                to={href}
                onMouseEnter={() => {
                  prefetchBookDetail(book.identifier)
                  prefetchRoute('book')
                }}
                onFocus={() => {
                  prefetchBookDetail(book.identifier)
                  prefetchRoute('book')
                }}
                className="flex min-h-10 items-center gap-1 rounded-full border border-subtle bg-surface px-4 text-sm font-medium text-primary transition hover:bg-elevated sm:min-h-11 sm:px-5"
              >
                View details <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
