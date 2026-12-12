import { Clock, Download, Play } from 'lucide-react'
import { Link } from 'react-router-dom'
import { localCoverUrl, sourceLabel, type BookSummary } from '../lib/archive'
import { formatCount } from '../lib/format'
import { SHELF_LABELS, useShelf } from '../lib/localShelves'
import { prefetchBookDetail } from '../lib/prefetch'
import { usePlayer } from '../player/PlayerContext'
import { cn } from '../lib/cn'
import BookCover from './BookCover'

const SHELF_BADGE_STYLES: Record<string, string> = {
  WANT_TO_READ: 'bg-elevated text-secondary',
  CURRENTLY_READING: 'bg-accent text-white',
  FINISHED_READING: 'bg-success text-white',
}

export default function BookCard({ book, isNew }: { book: BookSummary; isNew?: boolean }) {
  const shelf = useShelf(book.identifier)
  const player = usePlayer()
  const bookUrl = `/book/${encodeURIComponent(book.identifier)}`

  return (
    <div className="group flex h-full min-w-0 flex-col gap-1.5 sm:gap-2">
      <div className="relative">
        <Link
          to={bookUrl}
          onMouseEnter={() => prefetchBookDetail(book.identifier)}
          onPointerDown={() => prefetchBookDetail(book.identifier)}
          onFocus={() => prefetchBookDetail(book.identifier)}
          className="cover-hover block overflow-hidden rounded-xl focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
          aria-label={`View details for ${book.title}`}
        >
          <BookCover
            identifier={book.identifier}
            title={book.title}
            author={book.author}
            localCover={localCoverUrl(book.identifier)}
            isLibrivox={sourceLabel(book) === 'LibriVox'}
          />
        </Link>

        <button
          type="button"
          onClick={() => void player.playIdentifier(book.identifier).catch(() => {})}
          aria-label={`Play ${book.title}`}
          title={`Play ${book.title}`}
          className="btn-light absolute right-2 bottom-2 flex h-9 w-9 items-center justify-center rounded-full bg-accent text-white shadow-lg transition hover:bg-accent-hover focus-visible:opacity-100 sm:right-2.5 sm:bottom-2.5 sm:h-10 sm:w-10 md:h-11 md:w-11 md:opacity-0 md:group-hover:opacity-100"
        >
          <Play className="ml-px h-4 w-4 fill-current md:ml-0.5 md:h-5 md:w-5" />
        </button>

        {shelf && (
          <span
            className={cn(
              'absolute top-2 left-2 rounded-full px-1.5 py-px text-[0.625rem] font-semibold shadow sm:top-2.5 sm:left-2.5 sm:px-2 sm:py-0.5 sm:text-[0.6875rem]',
              SHELF_BADGE_STYLES[shelf.status],
            )}
          >
            {SHELF_LABELS[shelf.status]}
          </span>
        )}

        {isNew && (
          <span className="absolute top-2 right-2 rounded-full bg-accent px-1.5 py-px text-[0.625rem] font-semibold text-white shadow sm:top-2.5 sm:right-2.5 sm:px-2 sm:py-0.5 sm:text-[0.6875rem]">
            NEW
          </span>
        )}

        {book.language && (
          <span className="absolute bottom-2 left-2 rounded-full bg-black/55 px-1.5 py-px text-[0.625rem] font-semibold text-white shadow backdrop-blur-sm sm:bottom-2.5 sm:left-2.5 sm:px-2 sm:py-0.5 sm:text-[0.6875rem]">
            {book.language}
          </span>
        )}
      </div>

      <Link to={bookUrl} className="flex min-w-0 flex-1 flex-col gap-0.5 px-0.5">
        {/* Reserved 2-line height + mt-auto meta row keep author/badges aligned across a row. */}
        <span className="min-h-9 text-[0.8125rem] leading-snug font-semibold text-primary line-clamp-2 sm:min-h-[2.5rem] sm:text-sm">{book.title}</span>
        <span className="truncate text-[0.6875rem] text-secondary sm:text-xs">{book.author}</span>
        <span className="tabular mt-auto flex items-center gap-2 pt-1 text-[0.625rem] text-muted sm:text-[0.6875rem]">
          <span className="rounded-full border border-subtle px-1.5 py-px font-medium sm:py-0.5">{sourceLabel(book)}</span>
          {book.runtime ? (
            <span className="flex items-center gap-1">
              <Clock className="h-3 w-3" /> {book.runtime}
            </span>
          ) : (
            <span className="flex items-center gap-1">
              <Download className="h-3 w-3" /> {formatCount(book.downloads)}
            </span>
          )}
        </span>
      </Link>
    </div>
  )
}
