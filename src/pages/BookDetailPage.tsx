import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Clock, Download, Pause, Play, Plus, Search, Trash2, X } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import {
  categoryIdForSubject,
  coverUrl,
  fetchBook,
  findBookSummary,
  localCoverUrl,
  sourceLabel,
  type BookDetail,
  type BookSummary,
  type Chapter,
} from '../lib/archive'
import { formatDuration, formatDurationLong } from '../lib/format'
import { deleteProgress, isChapterCompleted, useProgress } from '../lib/listening'
import { syncShelfToServer, useAuth } from '../lib/auth'
import { setShelf, useShelf, type ShelfStatus } from '../lib/localShelves'
import { useOfflineChapter, useOfflineCount } from '../lib/offlineAudio'
import { usePlayer } from '../player/PlayerContext'
import { cn } from '../lib/cn'
import { SignInDialog } from '../components/AuthGate'
import BookCover from '../components/BookCover'
import ConfirmDialog from '../components/ConfirmDialog'
import Select from '../components/Select'

const CHAPTER_RING_RADIUS = 19
const CHAPTER_RING_CIRCUMFERENCE = 2 * Math.PI * CHAPTER_RING_RADIUS

function ChapterOfflineButton({ book, chapter }: { book: BookDetail; chapter: Chapter }) {
  const player = usePlayer()
  const downloaded = useOfflineChapter(book.identifier, chapter.index)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const downloadingThis =
    player.downloadState !== null &&
    player.downloadState.identifier === book.identifier &&
    player.downloadState.current === chapter.index + 1
  const chapterPercent = downloadingThis
    ? Math.min(100, Math.max(0, player.downloadState?.chapterPercent ?? 0))
    : 0

  if (downloaded) {
    return (
      <>
        <button
          type="button"
          onClick={() => setConfirmOpen(true)}
          aria-label={`Remove ${chapter.title} offline copy`}
          title="Saved offline — tap to delete"
          className="btn-light flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-full text-success transition hover:bg-elevated"
        >
          <Trash2 className="h-5 w-5" />
        </button>
        <ConfirmDialog
          open={confirmOpen}
          title="Delete offline copy?"
          message={`Delete “${chapter.title}” from this device? You'll need to download it again to listen offline.`}
          confirmLabel="Delete"
          destructive
          onConfirm={() => {
            setConfirmOpen(false)
            void player.deleteChapterDownload(book.identifier, chapter.index)
          }}
          onClose={() => setConfirmOpen(false)}
        />
      </>
    )
  }

  if (downloadingThis) {
    return (
      <button
        type="button"
        onClick={() =>
          player.downloadState?.kind === 'all'
            ? player.cancelAllDownloads(book.identifier)
            : player.cancelChapterDownload(book.identifier, chapter.index)
        }
        aria-label={`Cancel download of ${chapter.title} (${chapterPercent}%)`}
        title={`Downloading ${chapterPercent}% — tap to cancel`}
        className="btn-light relative flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-full transition hover:bg-elevated"
      >
        <svg viewBox="0 0 44 44" className="absolute inset-0 h-10 w-10 sm:h-11 sm:w-11 -rotate-90" aria-hidden="true">
          <circle cx="22" cy="22" r={CHAPTER_RING_RADIUS} fill="none" strokeWidth="3" className="stroke-elevated" />
          <circle
            cx="22"
            cy="22"
            r={CHAPTER_RING_RADIUS}
            fill="none"
            strokeWidth="3"
            strokeLinecap="round"
            className="stroke-accent transition-[stroke-dashoffset] duration-200 ease-out"
            strokeDasharray={CHAPTER_RING_CIRCUMFERENCE}
            strokeDashoffset={CHAPTER_RING_CIRCUMFERENCE - (chapterPercent / 100) * CHAPTER_RING_CIRCUMFERENCE}
          />
        </svg>
        <X className="relative h-4 w-4 text-streak" />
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
      className="btn-light flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-elevated hover:text-primary disabled:opacity-50"
    >
      <Download className="h-5 w-5" />
    </button>
  )
}

/**
 * Header painted from the already-known summary (snapshot pool or cached
 * search result) while the /metadata/ fetch for chapters and description is
 * still in flight — the fetch takes seconds, this data is already in hand.
 */
function KnownBookHeader({ summary }: { summary: BookSummary }) {
  return (
    <div role="status" aria-label={`Loading details for ${summary.title}`}>
      <div className="flex flex-col gap-6 md:flex-row">
        <div className="w-[220px] max-w-[60vw] shrink-0">
          <BookCover
            identifier={summary.identifier}
            title={summary.title}
            author={summary.author}
            eager
            className="rounded-xl shadow-lg"
            localCover={localCoverUrl(summary.identifier)}
            isLibrivox={sourceLabel(summary) === 'LibriVox'}
          />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="font-serif text-xl sm:text-2xl sm:text-3xl leading-tight font-bold md:text-4xl">{summary.title}</h1>
          <p className="mt-2 text-sm text-secondary">
            by{' '}
            <Link to={`/browse?q=${encodeURIComponent(summary.author)}`} className="font-medium text-accent hover:underline">
              {summary.author}
            </Link>
          </p>
          {summary.runtime && (
            <p className="tabular mt-1 flex flex-wrap items-center gap-x-2 text-sm text-muted">
              <span className="flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" /> {summary.runtime}
              </span>
            </p>
          )}
          {summary.subjects.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {summary.subjects.slice(0, 8).map((subject) => (
                <Link
                  key={subject}
                  to={`/browse?genre=${encodeURIComponent(categoryIdForSubject(subject) ?? subject)}`}
                  className="btn-light flex min-h-9 items-center rounded-full border border-subtle bg-surface px-3 text-xs font-medium text-secondary transition hover:border-accent hover:text-accent"
                >
                  {subject}
                </Link>
              ))}
            </div>
          )}
          <div className="mt-6 max-w-2xl flex flex-col gap-3" aria-hidden="true">
            <div className="h-12 w-56 animate-pulse rounded-full bg-elevated" />
            <div className="h-4 w-full animate-pulse rounded bg-elevated" />
            <div className="h-4 w-5/6 animate-pulse rounded bg-elevated" />
            <div className="h-4 w-2/3 animate-pulse rounded bg-elevated" />
          </div>
        </div>
      </div>
      <div className="mt-12 flex flex-col gap-3" aria-hidden="true">
        <div className="h-7 w-40 animate-pulse rounded bg-elevated" />
        <div className="h-14 w-full animate-pulse rounded-xl bg-elevated" />
        <div className="h-14 w-full animate-pulse rounded-xl bg-elevated" />
        <div className="h-14 w-full animate-pulse rounded-xl bg-elevated" />
      </div>
    </div>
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
  const [descOverflow, setDescOverflow] = useState(false)
  const descRef = useRef<HTMLParagraphElement | null>(null)
  const [pendingShelf, setPendingShelf] = useState('')
  const [shelfSignInOpen, setShelfSignInOpen] = useState(false)
  const [removeConfirmOpen, setRemoveConfirmOpen] = useState(false)
  const { user, loading: authLoading } = useAuth()
  const [chapterQuery, setChapterQuery] = useState('')
  const shelf = useShelf(identifier)
  const known = useMemo(() => findBookSummary(identifier), [identifier])

  // The dropdown only stages a choice; the + button beside it commits it.
  useEffect(() => {
    setPendingShelf(shelf?.status ?? '')
  }, [identifier, shelf?.status])

  // "Show more" only makes sense when the clamped text is actually cut off.
  useEffect(() => {
    const el = descRef.current
    if (el && !expanded) setDescOverflow(el.scrollHeight > el.clientHeight + 4)
  }, [book, expanded])
  const player = usePlayer()
  const progress = useProgress(identifier)
  const offlineCount = useOfflineCount(identifier)

  useEffect(() => {
    let cancelled = false
    setBook(null)
    setError(null)
    setExpanded(false)
    setDescOverflow(false)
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
        <h1 className="font-serif text-xl sm:text-2xl sm:text-3xl font-bold">Book not found</h1>
        <p className="text-secondary">This title is no longer available in the catalog.</p>
        <Link
          to="/browse"
          className="btn-light flex min-h-10 sm:min-h-11 md:min-h-12 items-center rounded-full bg-accent px-4 sm:px-6 text-sm font-semibold text-white transition hover:bg-accent-hover"
        >
          Browse Catalog
        </Link>
      </section>
    )
  }

  if (!book) {
    if (error) {
      return (
        <section className="mx-auto flex max-w-xl flex-col items-start gap-3 py-16" role="alert">
          <h1 className="font-serif text-xl sm:text-2xl sm:text-3xl font-bold">Could not load this book</h1>
          <p className="text-secondary">Check your connection and try again.</p>
          <button
            type="button"
            onClick={() => setRetryNonce((n) => n + 1)}
            className="btn-light min-h-10 sm:min-h-11 md:min-h-12 rounded-full bg-accent px-4 sm:px-6 text-sm font-semibold text-white transition hover:bg-accent-hover"
          >
            Try again
          </button>
        </section>
      )
    }
    return known ? <KnownBookHeader summary={known} /> : <DetailSkeleton />
  }

  const onShelfChange = (value: string) => {
    const meta = {
      identifier: book.identifier,
      title: book.title,
      author: book.author,
      coverUrl: coverUrl(book.identifier),
      genres: book.subjects,
      language: book.language,
      totalChapters: book.chapters.length,
    }
    const status = value === '' ? null : (value as ShelfStatus)
    if (status === null) {
      // Removal wipes the book's progress and stats too. Stop playback first:
      // stop() flushes progress (and may re-shelf), so deletion must run after it.
      if (player.book?.identifier === book.identifier) player.stop()
      setShelf(meta, null)
      deleteProgress(book.identifier)
    } else {
      setShelf(meta, status)
    }
    void syncShelfToServer(meta, status)
  }

  const isCurrentBook = player.book?.identifier === book.identifier
  const allDownloaded = book.chapters.length > 0 && offlineCount >= book.chapters.length
  const activeDownload =
    player.downloadState && player.downloadState.identifier === book.identifier
      ? player.downloadState
      : null
  // The hero fill tracks the whole book: a full download uses its overall
  // percent, while a single-chapter download scales that chapter's progress
  // into the book total instead of filling the button for one chapter.
  const activeDownloadPercent = activeDownload
    ? activeDownload.kind === 'all'
      ? activeDownload.percent
      : Math.round(
          ((offlineCount + activeDownload.chapterPercent / 100) / Math.max(1, book.chapters.length)) * 100,
        )
    : 0
  const currentShelfValue = shelf?.status ?? ''
  const shelfDirty = pendingShelf !== currentShelfValue
  // The confirm button mirrors the pending choice: trash (destructive) when
  // the staged action is removal, plus otherwise.
  const removingShelf = shelfDirty && pendingShelf === ''

  const detailRows: Array<{ label: string; value: string }> = []
  if (book.collections.length > 0) detailRows.push({ label: 'Source', value: sourceLabel(book) })
  if (book.isbn) detailRows.push({ label: 'ISBN', value: book.isbn })
  if (book.publisher) detailRows.push({ label: 'Publisher', value: book.publisher })
  if (book.year) detailRows.push({ label: 'Publication year', value: book.year })
  if (book.language) detailRows.push({ label: 'Language', value: book.language })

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
            localCover={localCoverUrl(book.identifier)}
            isLibrivox={sourceLabel(book) === 'LibriVox'}
          />
        </div>

        <div className="min-w-0 flex-1">
          <h1 className="font-serif text-xl sm:text-2xl sm:text-3xl leading-tight font-bold md:text-4xl">{book.title}</h1>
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
          {book.chapters.length > 0 && (
            <p className="tabular mt-1 flex flex-wrap items-center gap-x-2 text-sm text-muted">
              <span className="flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" /> {formatDurationLong(book.totalDurationSeconds)}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {book.chapters.length} {book.chapters.length === 1 ? 'chapter' : 'chapters'}
              </span>
            </p>
          )}

          {book.subjects.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {book.subjects.slice(0, 8).map((subject) => (
                <Link
                  key={subject}
                  to={`/browse?genre=${encodeURIComponent(categoryIdForSubject(subject) ?? subject)}`}
                  className="btn-light flex min-h-9 items-center rounded-full border border-subtle bg-surface px-3 text-xs font-medium text-secondary transition hover:border-accent hover:text-accent"
                >
                  {subject}
                </Link>
              ))}
            </div>
          )}

          {detailRows.length > 0 && (
            <dl className="mt-5 grid max-w-xl grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-xl border border-subtle bg-surface px-4 py-3 text-sm">
              {detailRows.map((row) => (
                <div key={row.label} className="contents">
                  <dt className="text-muted">{row.label}</dt>
                  <dd className="tabular break-words text-primary">{row.value}</dd>
                </div>
              ))}
            </dl>
          )}

          <div className="mt-6 max-w-xs">
            <label htmlFor="shelf-status" className="text-xs font-medium text-secondary">
              My Bookshelf
            </label>
            <div className="mt-1.5 flex items-center gap-2">
              <Select
                id="shelf-status"
                ariaLabel="My Bookshelf"
                value={pendingShelf}
                onChange={(value) => {
                  // Shelves live in the account; guests get the sign-in prompt instead of a local-only save.
                  if (!user) {
                    if (!authLoading) setShelfSignInOpen(true)
                    return
                  }
                  setPendingShelf(value)
                }}
                options={[
                  { value: '', label: user && currentShelfValue ? 'Remove from Library' : 'Not in my library' },
                  { value: 'WANT_TO_READ', label: 'Want to Read' },
                  { value: 'CURRENTLY_READING', label: 'Currently Reading' },
                  { value: 'FINISHED_READING', label: 'Finished Reading' },
                ]}
                className="min-w-0 flex-1"
              />
              <button
                type="button"
                disabled={!shelfDirty}
                onClick={() => (removingShelf ? setRemoveConfirmOpen(true) : onShelfChange(pendingShelf))}
                aria-label={
                  removingShelf ? 'Remove from my library' : currentShelfValue ? 'Update bookshelf' : 'Add to my bookshelf'
                }
                title={shelfDirty ? (removingShelf ? 'Remove from my library' : 'Confirm bookshelf choice') : 'Choose a shelf first'}
                className={cn(
                  'btn-light flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-full shadow transition focus-visible:ring-2 focus-visible:outline-none disabled:opacity-40 cursor-pointer',
                  removingShelf
                    ? 'bg-streak text-black hover:opacity-90 focus-visible:ring-streak'
                    : 'bg-accent text-white hover:bg-accent-hover focus-visible:ring-accent',
                )}
              >
                {removingShelf ? <Trash2 className="h-5 w-5" /> : <Plus className="h-5 w-5" />}
              </button>
            </div>
            {shelfDirty && (
              <p className="mt-1.5 text-xs text-muted">
                {removingShelf ? 'Tap the trash icon to remove this book from your library.' : 'Tap + to save to your bookshelf.'}
              </p>
            )}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => (isCurrentBook ? player.toggle() : player.playBook(book))}
              className="btn-light flex min-h-10 sm:min-h-11 md:min-h-12 items-center gap-2 rounded-full bg-accent px-4 sm:px-6 text-sm font-semibold text-white transition hover:bg-accent-hover"
            >
              {isCurrentBook && player.isPlaying ? (
                <Pause className="h-5 w-5 fill-current" />
              ) : (
                <Play className="h-5 w-5 fill-current" />
              )}
              {isCurrentBook && player.isPlaying ? 'Pause' : 'Play'}
            </button>
            <span className={cn('relative inline-flex rounded-full', activeDownload && 'download-glow')}>
            <button
              type="button"
              disabled={!activeDownload && (player.downloadState !== null || book.chapters.length === 0)}
              onClick={() =>
                activeDownload
                  ? activeDownload.kind === 'all'
                    ? player.cancelAllDownloads(book.identifier)
                    : player.cancelChapterDownload(book.identifier, activeDownload.chapterIndex ?? 0)
                  : void player.downloadAll(book)
              }
              aria-label={activeDownload ? `Cancel download (${activeDownloadPercent}%)` : undefined}
              title={
                activeDownload
                  ? `Downloading ${activeDownloadPercent}% — tap to cancel`
                  : 'Save the full audiobook on this device for offline listening in the app'
              }
              className="btn-light relative flex min-h-10 sm:min-h-11 md:min-h-12 items-center overflow-hidden rounded-full border border-subtle bg-surface px-4 sm:px-5 text-sm font-semibold text-primary transition hover:bg-elevated disabled:opacity-60"
            >
              {activeDownload && (
                <span
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 bg-accent/20 transition-[width] duration-200 ease-out"
                  style={{ width: `${Math.min(100, Math.max(0, activeDownloadPercent))}%` }}
                />
              )}
              <span className="relative flex items-center gap-2">
                {activeDownload ? (
                  <X className="h-5 w-5 text-streak" />
                ) : allDownloaded ? (
                  <Check className="h-5 w-5 text-success" />
                ) : (
                  <Download className="h-5 w-5" />
                )}
                {activeDownload
                  ? `Cancel Download (${activeDownloadPercent}%)`
                  : player.downloadState
                    ? 'Downloading…'
                    : allDownloaded
                      ? 'Offline Copy Saved'
                      : offlineCount > 0
                        ? `Download Offline (${offlineCount}/${book.chapters.length})`
                        : 'Download Offline'}
              </span>
            </button>
            </span>
            {player.downloadError && (
              <p className="w-full text-sm text-streak" role="alert">
                {player.downloadError}
              </p>
            )}
          </div>

          {book.description && (
            <div className="mt-6 max-w-2xl">
              <p
                ref={descRef}
                className={cn('text-sm leading-relaxed whitespace-pre-line text-secondary', !expanded && 'line-clamp-4')}
              >
                {book.description}
              </p>
              {(expanded || descOverflow) && (
                <button
                  type="button"
                  onClick={() => setExpanded((v) => !v)}
                  aria-expanded={expanded}
                  className="btn-light -ml-3 mt-1 flex min-h-10 sm:min-h-11 items-center gap-1 rounded-full px-3 text-sm font-medium text-accent"
                >
                  {expanded ? 'Show less' : 'Show more'}
                  <ChevronDown className={cn('h-4 w-4 transition-transform', expanded && 'rotate-180')} />
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <section id="chapters" className="mt-12 scroll-mt-24">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-serif text-xl sm:text-2xl font-bold">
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
                className="btn-light h-11 w-full rounded-full border border-subtle bg-surface pr-3 pl-9 text-sm text-primary placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent/30 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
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
                  'group/chapter flex min-h-14 items-center gap-3 border-b border-subtle px-4 py-1.5 last:border-b-0',
                  isActive && 'bg-elevated',
                )}
              >
                <span className="relative flex h-9 w-9 shrink-0 items-center justify-center">
                  {isActive && player.isPlaying ? (
                    <span className="flex h-5 items-end justify-center gap-[2.5px]" aria-hidden="true">
                      <span className="eq-bar w-[3px] rounded bg-accent" style={{ height: '100%' }} />
                      <span className="eq-bar w-[3px] rounded bg-accent" style={{ height: '100%' }} />
                      <span className="eq-bar w-[3px] rounded bg-accent" style={{ height: '100%' }} />
                    </span>
                  ) : (
                    <span className={cn('tabular text-sm', isActive ? 'text-accent' : 'text-muted')}>{chapter.index + 1}</span>
                  )}
                  <button
                    type="button"
                    onClick={() => (isActive ? player.toggle() : player.playChapter(book, chapter.index))}
                    aria-label={
                      isActive
                        ? `${player.isPlaying ? 'Pause' : 'Play'} chapter ${chapter.index + 1}: ${chapter.title}`
                        : `Play chapter ${chapter.index + 1}: ${chapter.title}`
                    }
                    title={isActive && player.isPlaying ? 'Pause' : 'Play'}
                    className="btn-light absolute inset-0 flex items-center justify-center rounded-full bg-accent text-white opacity-0 shadow transition group-hover/chapter:opacity-100 focus-visible:opacity-100"
                  >
                    {isActive && player.isPlaying ? (
                      <Pause className="h-4 w-4 fill-current" />
                    ) : (
                      <Play className="ml-0.5 h-4 w-4 fill-current" />
                    )}
                  </button>
                </span>
                <button
                  type="button"
                  onClick={() => player.playChapter(book, chapter.index)}
                  aria-label={`Play chapter ${chapter.index + 1}: ${chapter.title}`}
                  className="btn-light btn-light-flat flex min-h-10 sm:min-h-11 min-w-0 flex-1 items-center rounded-xl text-left"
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

      <SignInDialog kind="shelf" open={shelfSignInOpen} onClose={() => setShelfSignInOpen(false)} />

      <ConfirmDialog
        open={removeConfirmOpen}
        title="Remove from library?"
        message={`Remove “${book.title}” from your library? Its listening progress and stats will also be removed. This cannot be undone.`}
        confirmLabel="Remove"
        destructive
        onConfirm={() => {
          setRemoveConfirmOpen(false)
          onShelfChange('')
        }}
        onClose={() => {
          setRemoveConfirmOpen(false)
          setPendingShelf(currentShelfValue)
        }}
      />
    </>
  )
}
