import { useEffect, useMemo, useState } from 'react'
import { Check, ChevronDown, Clock, Download, Loader2, Pause, Play, Search, Trash2 } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { coverUrl, fetchBook, type BookDetail, type Chapter } from '../lib/archive'
import { formatDuration, formatDurationLong } from '../lib/format'
import { isChapterCompleted, useProgress } from '../lib/listening'
import { setShelf, useShelf, type ShelfStatus } from '../lib/localShelves'
import { useOfflineChapter, useOfflineCount } from '../lib/offlineAudio'
import { usePlayer } from '../player/PlayerContext'
import { cn } from '../lib/cn'
import BookCover from '../components/BookCover'

function ChapterOfflineButton({ book, chapter }: { book: BookDetail; chapter: Chapter }) {
  const player = usePlayer()
  const downloaded = useOfflineChapter(book.identifier, chapter.index)
  const downloadingThis =
    player.downloadState !== null && player.downloadState.current === chapter.index + 1

  if (downloaded) {
    return (
      <button
        type="button"
        onClick={() => void player.deleteChapterDownload(book.identifier, chapter.index)}
        aria-label={`Remove ${chapter.title} offline copy`}
        title="Saved offline — tap to delete"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-success transition hover:bg-elevated"
      >
        <Trash2 className="h-5 w-5" />
      </button>
    )
  }

  return (
    <button
      type="button"
      disabled={player.downloadState !== null}
      onClick={() => void player.downloadChapter(book, chapter.index)}
      aria-label={`Download ${chapter.title} offline`}
      title="Download this chapter offline"
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-elevated hover:text-primary disabled:opacity-50"
    >
      {downloadingThis ? <Loader2 className="h-5 w-5 animate-spin" /> : <Download className="h-5 w-5" />}
    </button>
  )
}

function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-6 md:flex-row" role="status" aria-label="Loading book">
      <div className="aspect-[2/3] w-[220px] max-w-[60vw] shrink-0 animate-pulse rounded-xl bg-elevated" />
      <div className="flex flex-1 flex-col gap-3">
        <div className="h-9 w-3/4 animate-pulse rounded bg-elevated" />
        <div className="h-4 w-1/3 animate-pulse rounded bg-elevated" />
        <div className="h-4 w-1/2 animate-pulse rounded bg-elevated" />
        <div className="mt-4 h-12 w-64 animate-pulse rounded-full bg-elevated" />
        <div className="mt-6 h-4 w-full animate-pulse rounded bg-elevated" />
        <div className="h-4 w-5/6 animate-pulse rounded bg-elevated" />
      </div>
    </div>
  )
}

export default function BookDetailPage() {
  const { identifier: rawIdentifier } = useParams()
  const identifier = decodeURIComponent(rawIdentifier ?? '')
  const [book, setBook] = useState<BookDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [retryNonce, setRetryNonce] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const [chapterQuery, setChapterQuery] = useState('')
  const shelf = useShelf(identifier)
  const player = usePlayer()
  const progress = useProgress(identifier)
  const offlineCount = useOfflineCount(identifier)

  useEffect(() => {
    let cancelled = false
    setBook(null)
    setError(null)
    setExpanded(false)
    setChapterQuery('')
    fetchBook(identifier)
      .then((result) => {
        if (!cancelled) setBook(result)
      })
      .catch((err: unknown) => {
        if (!cancelled) setError((err as Error).message === 'Book not found' ? 'not-found' : 'load-failed')
      })
    return () => {
      cancelled = true
    }
  }, [identifier, retryNonce])

  const visibleChapters = useMemo(() => {
    if (!book) return []
    const q = chapterQuery.trim().toLowerCase()
    if (!q) return book.chapters
    return book.chapters.filter((chapter) => chapter.title.toLowerCase().includes(q))
  }, [book, chapterQuery])

  if (error === 'not-found') {
    return (
      <section className="mx-auto flex max-w-xl flex-col items-start gap-3 py-16">
        <h1 className="font-serif text-3xl font-bold">Book not found</h1>
        <p className="text-secondary">This title is no longer available in the free catalog.</p>
        <Link
          to="/browse"
          className="flex min-h-12 items-center rounded-full bg-accent px-6 text-sm font-semibold text-white transition hover:bg-accent-hover"
        >
          Browse Free Catalog
        </Link>
      </section>
    )
  }

  if (!book) {
    if (error) {
      return (
        <section className="mx-auto flex max-w-xl flex-col items-start gap-3 py-16" role="alert">
          <h1 className="font-serif text-3xl font-bold">Could not load this book</h1>
          <p className="text-secondary">Check your connection and try again.</p>
          <button
            type="button"
            onClick={() => setRetryNonce((n) => n + 1)}
            className="min-h-12 rounded-full bg-accent px-6 text-sm font-semibold text-white transition hover:bg-accent-hover"
          >
            Try again
          </button>
        </section>
      )
    }
    return <DetailSkeleton />
  }

  const onShelfChange = (value: string) => {
    const meta = {
      identifier: book.identifier,
      title: book.title,
      author: book.author,
      coverUrl: coverUrl(book.identifier),
      genres: book.subjects,
      totalChapters: book.chapters.length,
    }
    setShelf(meta, value === '' ? null : (value as ShelfStatus))
  }

  const isCurrentBook = player.book?.identifier === book.identifier
  const allDownloaded = book.chapters.length > 0 && offlineCount >= book.chapters.length

  return (
    <>
      <div className="flex flex-col gap-6 md:flex-row">
        <div className="w-[220px] max-w-[60vw] shrink-0">
          <BookCover
            identifier={book.identifier}
            title={book.title}
            author={book.author}
            eager
            className="rounded-xl shadow-lg"
          />
        </div>

        <div className="min-w-0 flex-1">
          <h1 className="font-serif text-3xl leading-tight font-bold md:text-4xl">{book.title}</h1>
          <p className="mt-2 text-sm text-secondary">
            by{' '}
            <Link to={`/browse?q=${encodeURIComponent(book.author)}`} className="font-medium text-accent hover:underline">
              {book.author}
            </Link>
            {book.narrator && (
              <>
                {' · Narrated by '}
                <span className="text-primary">{book.narrator}</span>
              </>
            )}
          </p>
          <p className="tabular mt-1 flex flex-wrap items-center gap-x-2 text-sm text-muted">
            {book.year && <span>{book.year}</span>}
            {book.chapters.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" /> {formatDurationLong(book.totalDurationSeconds)}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {book.chapters.length} {book.chapters.length === 1 ? 'chapter' : 'chapters'}
                </span>
              </>
            )}
          </p>

          {book.subjects.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {book.subjects.slice(0, 8).map((subject) => (
                <Link
                  key={subject}
                  to={`/browse?genre=${encodeURIComponent(subject)}`}
                  className="flex min-h-9 items-center rounded-full border border-subtle bg-surface px-3 text-xs font-medium text-secondary transition hover:border-accent hover:text-accent"
                >
                  {subject}
                </Link>
              ))}
            </div>
          )}

          <div className="mt-6 max-w-xs">
            <label htmlFor="shelf-status" className="text-xs font-medium text-secondary">
              My Bookshelf
            </label>
            <select
              id="shelf-status"
              value={shelf?.status ?? ''}
              onChange={(e) => onShelfChange(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-full border border-subtle bg-surface px-3 text-sm text-primary focus:border-accent focus:ring-2 focus:ring-accent/30 focus:outline-none"
            >
              <option value="">Not in my library</option>
              <option value="WANT_TO_READ">Want to Read</option>
              <option value="CURRENTLY_READING">Currently Reading</option>
              <option value="FINISHED_READING">Finished Reading</option>
            </select>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => (isCurrentBook ? player.toggle() : player.playBook(book))}
              className="flex min-h-12 items-center gap-2 rounded-full bg-accent px-6 text-sm font-semibold text-white transition hover:bg-accent-hover"
            >
              {isCurrentBook && player.isPlaying ? (
                <Pause className="h-5 w-5 fill-current" />
              ) : (
                <Play className="h-5 w-5 fill-current" />
              )}
              {isCurrentBook && player.isPlaying
                ? 'Pause'
                : shelf?.status === 'FINISHED_READING'
                  ? 'Listen Again'
                  : 'Play / Resume'}
            </button>
            <button
              type="button"
              disabled={player.downloadState !== null || book.chapters.length === 0}
              onClick={() => void player.downloadAll(book)}
              className="flex min-h-12 items-center gap-2 rounded-full border border-subtle bg-surface px-5 text-sm font-semibold text-primary transition hover:bg-elevated disabled:opacity-60"
            >
              {allDownloaded ? <Check className="h-5 w-5 text-success" /> : <Download className="h-5 w-5" />}
              {player.downloadState
                ? `Downloading… ${player.downloadState.percent}%`
                : allDownloaded
                  ? 'Offline Copy Saved'
                  : offlineCount > 0
                    ? `Download Offline (${offlineCount}/${book.chapters.length})`
                    : 'Download Offline (PWA)'}
            </button>
            {player.downloadError && (
              <p className="w-full text-sm text-streak" role="alert">
                {player.downloadError}
              </p>
            )}
            <a
              href={`https://archive.org/download/${encodeURIComponent(book.identifier)}/${encodeURIComponent(book.identifier)}_files.zip`}
              target="_blank"
              rel="noreferrer"
              className="flex min-h-12 items-center rounded-full px-3 text-sm font-medium text-accent transition hover:bg-elevated"
            >
              Download ZIP
            </a>
          </div>

          {book.description && (
            <div className="mt-6 max-w-2xl">
              <p
                className={cn('text-sm leading-relaxed whitespace-pre-line text-secondary', !expanded && 'line-clamp-4')}
              >
                {book.description}
              </p>
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                aria-expanded={expanded}
                className="mt-1 flex min-h-11 items-center gap-1 text-sm font-medium text-accent"
              >
                {expanded ? 'Show less' : 'Show more'}
                <ChevronDown className={cn('h-4 w-4 transition-transform', expanded && 'rotate-180')} />
              </button>
            </div>
          )}
        </div>
      </div>

      <section id="chapters" className="mt-12 scroll-mt-24">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-serif text-2xl font-bold">
            Chapters{' '}
            <span className="tabular text-base font-normal text-muted">
              ({visibleChapters.length}
              {visibleChapters.length !== book.chapters.length ? ` of ${book.chapters.length}` : ''})
            </span>
          </h2>
          {book.chapters.length > 8 && (
            <div className="relative w-full max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                type="search"
                value={chapterQuery}
                onChange={(e) => setChapterQuery(e.target.value)}
                placeholder="Filter chapters…"
                aria-label="Filter chapters"
                className="h-11 w-full rounded-full border border-subtle bg-surface pr-3 pl-9 text-sm text-primary placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent/30 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
              />
            </div>
          )}
        </div>

        <ol className="mt-4 overflow-hidden rounded-xl border border-subtle bg-surface">
          {visibleChapters.map((chapter) => {
            const isActive = isCurrentBook && player.chapterIndex === chapter.index
            const completed = isChapterCompleted(progress, chapter.index, chapter.durationSeconds)
            return (
              <li
                key={chapter.fileName}
                className={cn(
                  'flex min-h-14 items-center gap-3 border-b border-subtle px-4 py-1.5 last:border-b-0',
                  isActive && 'bg-elevated',
                )}
              >
                {isActive && player.isPlaying ? (
                  <span className="flex h-5 w-8 shrink-0 items-end justify-center gap-[2.5px]" aria-hidden="true">
                    <span className="eq-bar w-[3px] rounded bg-accent" style={{ height: '100%' }} />
                    <span className="eq-bar w-[3px] rounded bg-accent" style={{ height: '100%' }} />
                    <span className="eq-bar w-[3px] rounded bg-accent" style={{ height: '100%' }} />
                  </span>
                ) : (
                  <span className={cn('tabular w-8 shrink-0 text-center text-sm', isActive ? 'text-accent' : 'text-muted')}>
                    {chapter.index + 1}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => player.playChapter(book, chapter.index)}
                  aria-label={`Play chapter ${chapter.index + 1}: ${chapter.title}`}
                  className="flex min-h-11 min-w-0 flex-1 items-center text-left"
                >
                  <span className={cn('truncate text-sm', isActive ? 'font-semibold text-primary' : 'text-primary')} title={chapter.title}>
                    {chapter.title}
                  </span>
                </button>
                {completed && <Check className="h-4 w-4 shrink-0 text-success" aria-label="Completed" />}
                <span className="tabular shrink-0 text-sm text-secondary">{formatDuration(chapter.durationSeconds)}</span>
                <ChapterOfflineButton book={book} chapter={chapter} />
              </li>
            )
          })}
          {visibleChapters.length === 0 && (
            <li className="px-4 py-8 text-sm text-secondary">No chapters match “{chapterQuery}”.</li>
          )}
        </ol>
      </section>
    </>
  )
}
