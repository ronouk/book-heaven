import { useMemo, useState } from 'react'
import { Check, Clock, Download, Play, RotateCcw, Search, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatDurationLong } from '../lib/format'
import { deleteProgress, useAllProgress } from '../lib/listening'
import { syncShelfToServer } from '../lib/auth'
import { deleteAllChapterAudio, getDownloadMeta, useOfflineBooks } from '../lib/offlineAudio'
import {
  setShelf,
  SHELF_LABELS,
  useAllShelves,
  type ShelfStatus,
  type StoredBook,
} from '../lib/localShelves'
import { formatDateLong, progressPercent, watchedSeconds } from '../lib/stats'
import { localCoverUrl } from '../lib/archive'
import { usePlayer } from '../player/PlayerContext'
import { cn } from '../lib/cn'
import BookCover from '../components/BookCover'
import ConfirmDialog from '../components/ConfirmDialog'
import Select from '../components/Select'

const TABS: Array<{ status: ShelfStatus; label: string }> = [
  { status: 'CURRENTLY_READING', label: 'Currently Reading' },
  { status: 'WANT_TO_READ', label: 'Want to Read' },
  { status: 'FINISHED_READING', label: 'Finished Reading' },
]

type SortMode = 'recent' | 'title' | 'author'

type LibraryTab = ShelfStatus | 'DOWNLOADS'

interface DownloadItem {
  identifier: string
  title: string
  author: string
  language: string | null
  totalChapters: number | null
  shelfStatus: ShelfStatus | null
  chapterCount: number
  totalSize: number
  lastSavedAt: string | null
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB']
  let value = bytes
  let unitIndex = -1
  do {
    value /= 1024
    unitIndex += 1
  } while (value >= 1024 && unitIndex < units.length - 1)
  const rounded = value < 10 ? String(Math.round(value * 10) / 10) : String(Math.round(value))
  return `${rounded} ${units[unitIndex]}`
}

/** Fallback title for downloads saved before book metadata was recorded. */
function humanizeIdentifier(identifier: string): string {
  const words = identifier.replace(/[_-]+/g, ' ').trim()
  return words ? words.replace(/\b\w/g, (c) => c.toUpperCase()) : identifier
}

function shelfMeta(book: StoredBook) {
  return {
    identifier: book.identifier,
    title: book.title,
    author: book.author,
    coverUrl: book.coverUrl,
    genres: book.genres,
    language: book.language ?? null,
    totalChapters: book.totalChapters,
  }
}

export default function LibraryPage() {
  const shelves = useAllShelves()
  const allProgress = useAllProgress()
  const offlineBooks = useOfflineBooks()
  const player = usePlayer()
  const [tab, setTab] = useState<LibraryTab>('CURRENTLY_READING')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<SortMode>('recent')
  const [playError, setPlayError] = useState<string | null>(null)
  const [pendingRemove, setPendingRemove] = useState<StoredBook | null>(null)
  const [pendingDeleteDownload, setPendingDeleteDownload] = useState<DownloadItem | null>(null)

  const progressById = useMemo(
    () => new Map(allProgress.map((progress) => [progress.identifier, progress])),
    [allProgress],
  )

  const counts = useMemo(() => {
    const result: Record<ShelfStatus, number> = {
      CURRENTLY_READING: 0,
      WANT_TO_READ: 0,
      FINISHED_READING: 0,
    }
    for (const book of shelves) result[book.status] += 1
    return result
  }, [shelves])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    const filtered = shelves.filter(
      (book) =>
        book.status === tab &&
        (!q || book.title.toLowerCase().includes(q) || book.author.toLowerCase().includes(q)),
    )
    if (sort === 'title') return [...filtered].sort((a, b) => a.title.localeCompare(b.title))
    if (sort === 'author') return [...filtered].sort((a, b) => a.author.localeCompare(b.author) || a.title.localeCompare(b.title))
    return filtered
  }, [shelves, tab, query, sort])

  const shelfById = useMemo(
    () => new Map(shelves.map((book) => [book.identifier, book])),
    [shelves],
  )

  const offlineById = useMemo(
    () => new Map(offlineBooks.map((book) => [book.identifier, book])),
    [offlineBooks],
  )

  const downloadItems = useMemo<DownloadItem[]>(() => {
    const q = query.trim().toLowerCase()
    const items = offlineBooks
      .map((offline) => {
        const shelf = shelfById.get(offline.identifier)
        const meta = getDownloadMeta(offline.identifier)
        return {
          identifier: offline.identifier,
          title: shelf?.title ?? meta?.title ?? humanizeIdentifier(offline.identifier),
          author: shelf?.author ?? meta?.author ?? '',
          language: shelf?.language ?? meta?.language ?? null,
          totalChapters: meta?.totalChapters ?? shelf?.totalChapters ?? null,
          shelfStatus: shelf?.status ?? null,
          chapterCount: offline.chapterCount,
          totalSize: offline.totalSize,
          lastSavedAt: offline.lastSavedAt,
        }
      })
      .filter(
        (item) =>
          !q || item.title.toLowerCase().includes(q) || item.author.toLowerCase().includes(q),
      )
    if (sort === 'title') return [...items].sort((a, b) => a.title.localeCompare(b.title))
    if (sort === 'author')
      return [...items].sort((a, b) => a.author.localeCompare(b.author) || a.title.localeCompare(b.title))
    return items
  }, [offlineBooks, shelfById, query, sort])

  const isDownloads = tab === 'DOWNLOADS'
  const isEmpty = isDownloads ? downloadItems.length === 0 : visible.length === 0

  const play = (identifier: string) => {
    setPlayError(null)
    void player.playIdentifier(identifier).catch(() => {
      setPlayError('Could not start playback. Check your connection and try again.')
    })
  }

  const updateShelf = (book: StoredBook, status: ShelfStatus | null) => {
    const meta = shelfMeta(book)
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

  const bookUrl = (identifier: string) => `/book/${encodeURIComponent(identifier)}`

  return (
    <>
      <section className="pt-4 md:pt-8">
        <h1 className="font-serif text-2xl sm:text-3xl font-bold md:text-4xl">My Library</h1>
        <p className="mt-2 text-sm text-secondary">
          Your shelves are saved on this device, and sync to your account when you're signed in.
        </p>
      </section>

      {playError && (
        <p className="mt-4 rounded-xl border border-subtle bg-surface px-4 py-3 text-sm text-streak" role="alert">
          {playError}
        </p>
      )}

      <div className="mt-6 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="grid grid-cols-2 gap-2 md:flex md:flex-wrap" role="tablist" aria-label="Library shelves">
          {TABS.map(({ status, label }) => (
            <button
              key={status}
              type="button"
              role="tab"
              aria-selected={tab === status}
              onClick={() => setTab(status)}
              className={cn(
                'btn-light tabular flex min-h-11 w-full shrink-0 items-center justify-center gap-1.5 rounded-full border px-4 text-sm font-medium transition md:w-auto',
                tab === status
                  ? 'border-accent bg-accent text-white'
                  : 'border-subtle bg-surface text-secondary hover:text-primary',
              )}
            >
              {label}
              <span className={cn('rounded-full px-1.5 text-xs', tab === status ? 'bg-white/20' : 'bg-elevated')}>
                {counts[status]}
              </span>
            </button>
          ))}
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'DOWNLOADS'}
            onClick={() => setTab('DOWNLOADS')}
            className={cn(
              'btn-light tabular flex min-h-11 w-full shrink-0 items-center justify-center gap-1.5 rounded-full border px-4 text-sm font-medium transition md:w-auto',
              tab === 'DOWNLOADS'
                ? 'border-accent bg-accent text-white'
                : 'border-subtle bg-surface text-secondary hover:text-primary',
            )}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Downloads
            <span
              className={cn(
                'rounded-full px-1.5 text-xs',
                tab === 'DOWNLOADS' ? 'bg-white/20' : 'bg-elevated',
              )}
            >
              {offlineBooks.length}
            </span>
          </button>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative min-w-0 max-w-xl flex-1 xl:w-56 xl:max-w-none xl:flex-none">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search my library…"
              aria-label="Search my library"
              className="btn-light h-11 w-full rounded-full border border-subtle bg-surface pr-3 pl-9 text-sm text-primary placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent/30 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
            />
          </div>
          <Select
            id="library-sort"
            ariaLabel="Sort library"
            value={sort}
            onChange={(v) => setSort(v as SortMode)}
            options={[
              { value: 'recent', label: 'Recently updated' },
              { value: 'title', label: 'Title A–Z' },
              { value: 'author', label: 'Author A–Z' },
            ]}
            align="right"
            className="w-full shrink-0 sm:w-auto"
          />
        </div>
      </div>

      {isEmpty ? (
        <div className="mt-8 flex flex-col items-start gap-3 rounded-2xl border border-subtle bg-surface px-5 py-8">
          <h2 className="font-serif text-xl font-bold">
            {query.trim() ? 'No books match your search' : isDownloads ? 'No downloads yet' : 'Nothing here yet'}
          </h2>
          <p className="text-sm text-secondary">
            {query.trim()
              ? 'Try a different title or author.'
              : isDownloads
                ? 'Download chapters from a book page and they will appear here for offline listening.'
                : tab === 'CURRENTLY_READING'
                  ? 'Press play on any book and it will land here automatically.'
                  : tab === 'WANT_TO_READ'
                    ? 'Add books to Want to Read from their book page.'
                    : 'Finished books will appear here with their listening time.'}
          </p>
          {!query.trim() && (
            <Link
              to="/browse"
              className="btn-light flex min-h-10 sm:min-h-11 md:min-h-12 items-center rounded-full bg-accent px-4 sm:px-6 text-sm font-semibold text-white transition hover:bg-accent-hover"
            >
              Browse Catalog
            </Link>
          )}
        </div>
      ) : isDownloads ? (
        <ul className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {downloadItems.map((item) => {
            const downloadedOn = item.lastSavedAt ? formatDateLong(item.lastSavedAt) : null
            return (
              <li
                key={item.identifier}
                className="relative flex min-w-0 gap-4 rounded-2xl border border-subtle bg-surface p-4"
              >
                <div className="relative w-16 shrink-0 sm:w-24">
                  <Link to={bookUrl(item.identifier)} className="block overflow-hidden rounded-lg">
                    <BookCover
                      identifier={item.identifier}
                      title={item.title}
                      author={item.author}
                      localCover={localCoverUrl(item.identifier)}
                    />
                  </Link>
                  {item.language && (
                    <span className="absolute top-1 right-1 rounded-full bg-black/55 px-1.5 py-px text-[0.625rem] font-semibold text-white shadow backdrop-blur-sm">
                      {item.language}
                    </span>
                  )}
                </div>
                <div className="flex min-w-0 flex-1 flex-col">
                  <Link to={bookUrl(item.identifier)} className="min-w-0 pr-10 sm:pr-0">
                    <span className="block truncate font-serif text-base leading-snug font-bold sm:text-lg">{item.title}</span>
                    {item.author && <span className="block truncate text-xs text-secondary">{item.author}</span>}
                  </Link>
                  {item.shelfStatus && (
                    <p className="mt-2">
                      <span className="inline-flex items-center rounded-full bg-elevated px-2 py-0.5 text-[0.6875rem] font-medium text-secondary">
                        {SHELF_LABELS[item.shelfStatus]}
                      </span>
                    </p>
                  )}
                  <p className="tabular mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                    <span className="flex items-center gap-1">
                      <Download className="h-3 w-3" aria-hidden="true" />
                      {item.chapterCount}
                      {item.totalChapters ? ` of ${item.totalChapters}` : ''} chapters downloaded
                    </span>
                    <span aria-hidden="true">•</span>
                    <span>{formatBytes(item.totalSize)}</span>
                    {downloadedOn && (
                      <>
                        <span aria-hidden="true">•</span>
                        <span>Downloaded {downloadedOn}</span>
                      </>
                    )}
                  </p>
                  <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">
                    <button
                      type="button"
                      onClick={() => play(item.identifier)}
                      className="btn-light flex min-h-10 items-center gap-1.5 rounded-full bg-accent px-3 text-sm font-semibold whitespace-nowrap text-white transition hover:bg-accent-hover sm:min-h-11 sm:px-4"
                    >
                      <Play className="h-4 w-4 fill-current" aria-hidden="true" /> Play
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDeleteDownload(item)}
                      aria-label={`Delete download of ${item.title}`}
                      title="Delete download"
                      className="btn-light absolute top-3 right-3 flex h-10 w-10 items-center justify-center rounded-full text-muted transition hover:bg-elevated hover:text-streak sm:static sm:ml-auto sm:h-11 sm:w-11"
                    >
                      <Trash2 className="h-5 w-5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <ul className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {visible.map((book) => {
            const progress = progressById.get(book.identifier) ?? null
            const percent = progressPercent(progress)
            const listened = watchedSeconds(progress)
            const downloaded = offlineById.get(book.identifier) ?? null
            return (
              <li
                key={book.identifier}
                className="relative flex min-w-0 gap-4 rounded-2xl border border-subtle bg-surface p-4"
              >
                <div className="relative w-16 shrink-0 sm:w-24">
                  <Link to={bookUrl(book.identifier)} className="block overflow-hidden rounded-lg">
                    <BookCover
                      identifier={book.identifier}
                      title={book.title}
                      author={book.author}
                      localCover={localCoverUrl(book.identifier)}
                    />
                  </Link>
                  {book.language && (
                    <span className="absolute top-1 right-1 rounded-full bg-black/55 px-1.5 py-px text-[0.625rem] font-semibold text-white shadow backdrop-blur-sm">
                      {book.language}
                    </span>
                  )}
                </div>
                <div className="flex min-w-0 flex-1 flex-col">
                  <Link to={bookUrl(book.identifier)} className="min-w-0 pr-10 sm:pr-0">
                    <span className="block truncate font-serif text-base leading-snug font-bold sm:text-lg">{book.title}</span>
                    <span className="block truncate text-xs text-secondary">{book.author}</span>
                  </Link>

                  {downloaded && (
                    <p className="mt-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-accent/10 px-2 py-0.5 text-[0.6875rem] font-semibold text-accent">
                        <Download className="h-3 w-3" aria-hidden="true" />
                        Downloaded • {downloaded.chapterCount} chapter{downloaded.chapterCount === 1 ? '' : 's'}
                      </span>
                    </p>
                  )}

                  {book.status === 'CURRENTLY_READING' && formatDateLong(book.updatedAt) && (
                    <p className="tabular mt-3 text-xs text-muted">Started Reading: {formatDateLong(book.updatedAt)}</p>
                  )}

                  {book.status === 'CURRENTLY_READING' && progress && (
                    <div className="mt-3">
                      <div
                        className="h-2 overflow-hidden rounded-full bg-elevated"
                        role="progressbar"
                        aria-valuenow={percent}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={`${percent}% listened`}
                      >
                        <div className="h-full rounded-full bg-accent" style={{ width: `${percent}%` }} />
                      </div>
                      <p className="tabular mt-1.5 text-xs text-muted">
                        Chapter {progress.currentChapter + 1} of {progress.totalChapters} • {percent}%
                      </p>
                    </div>
                  )}

                  {book.status === 'FINISHED_READING' && (
                    <p className="tabular mt-3 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                      <span>Finished Reading: {formatDateLong(book.updatedAt)}</span>
                      {listened > 0 && (
                        <>
                          <span aria-hidden="true">•</span>
                          <span className="flex items-center gap-1">
                            <Clock className="h-3 w-3" /> {formatDurationLong(listened)} listened
                          </span>
                        </>
                      )}
                    </p>
                  )}

                  <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">
                    {book.status === 'CURRENTLY_READING' && (
                      <>
                        <button
                          type="button"
                          onClick={() => play(book.identifier)}
                          className="btn-light flex min-h-10 sm:min-h-11 items-center gap-1.5 rounded-full bg-accent px-3 text-sm font-semibold whitespace-nowrap text-white transition hover:bg-accent-hover sm:px-4"
                        >
                          <Play className="h-4 w-4 fill-current" /> Resume
                        </button>
                        <button
                          type="button"
                          onClick={() => updateShelf(book, 'FINISHED_READING')}
                          className="btn-light flex min-h-10 sm:min-h-11 items-center gap-1.5 rounded-full border border-subtle px-3 text-sm font-medium whitespace-nowrap text-secondary transition hover:bg-elevated hover:text-primary sm:px-4"
                        >
                          <Check className="h-4 w-4" />
                          <span className="sm:hidden">Finish</span>
                          <span className="hidden sm:inline">Mark as finished</span>
                        </button>
                      </>
                    )}
                    {book.status === 'WANT_TO_READ' && (
                      <button
                        type="button"
                        onClick={() => {
                          updateShelf(book, 'CURRENTLY_READING')
                          play(book.identifier)
                        }}
                        className="btn-light flex min-h-10 sm:min-h-11 items-center gap-1.5 rounded-full bg-accent px-3 text-sm font-semibold whitespace-nowrap text-white transition hover:bg-accent-hover sm:px-4"
                      >
                        <Play className="h-4 w-4 fill-current" /> Start reading
                      </button>
                    )}
                    {book.status === 'FINISHED_READING' && (
                      <button
                        type="button"
                        onClick={() => play(book.identifier)}
                        className="btn-light flex min-h-10 sm:min-h-11 items-center gap-1.5 rounded-full border border-subtle px-3 text-sm font-medium whitespace-nowrap text-secondary transition hover:bg-elevated hover:text-primary sm:px-4"
                      >
                        <RotateCcw className="h-4 w-4" /> Listen again
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setPendingRemove(book)}
                      aria-label={`Remove ${book.title} from library`}
                      title="Remove from library"
                      className="btn-light absolute top-3 right-3 flex h-10 w-10 items-center justify-center rounded-full text-muted transition hover:bg-elevated hover:text-streak sm:static sm:ml-auto sm:h-11 sm:w-11"
                    >
                      <Trash2 className="h-5 w-5" />
                    </button>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <ConfirmDialog
        open={pendingRemove !== null}
        title="Remove from library?"
        message={pendingRemove ? `Remove “${pendingRemove.title}” from your library? Its listening progress and stats will also be removed. This cannot be undone.` : ''}
        confirmLabel="Remove"
        destructive
        onConfirm={() => {
          if (pendingRemove) updateShelf(pendingRemove, null)
          setPendingRemove(null)
        }}
        onClose={() => setPendingRemove(null)}
      />

      <ConfirmDialog
        open={pendingDeleteDownload !== null}
        title="Delete download?"
        message={
          pendingDeleteDownload
            ? `Delete the downloaded chapters of “${pendingDeleteDownload.title}” (${pendingDeleteDownload.chapterCount} chapter${pendingDeleteDownload.chapterCount === 1 ? '' : 's'}, ${formatBytes(pendingDeleteDownload.totalSize)})? The book stays in your library and your progress is kept. This cannot be undone.`
            : ''
        }
        confirmLabel="Delete download"
        destructive
        onConfirm={() => {
          const item = pendingDeleteDownload
          setPendingDeleteDownload(null)
          if (!item) return
          void deleteAllChapterAudio(item.identifier).catch(() => {
            setPlayError('Could not delete the download. Try again.')
          })
        }}
        onClose={() => setPendingDeleteDownload(null)}
      />
    </>
  )
}
