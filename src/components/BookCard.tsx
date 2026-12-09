import { Clock, Download, Play } from 'lucide-react'
import { Link } from 'react-router-dom'
import { sourceLabel, type BookSummary } from '../lib/archive'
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

export default function BookCard({ book }: { book: BookSummary }) {
  const shelf = useShelf(book.identifier)
  const player = usePlayer()
  const bookUrl = `/book/${encodeURIComponent(book.identifier)}`

  return (
    <div className="group flex h-full min-w-0 flex-col gap-2">
      <div className="relative">
        <Link
          to={bookUrl}
          onMouseEnter={() => prefetchBookDetail(book.identifier)}
          onFocus={() => prefetchBookDetail(book.identifier)}
          className="block overflow-hidden rounded-xl focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
          aria-label={`View details for ${book.title}`}
        >
          <BookCover identifier={book.identifier} title={book.title} author={book.author} />
        </Link>

        <button
          type="button"
          onClick={() => void player.playIdentifier(book.identifier).catch(() => {})}
          aria-label={`Play ${book.title}`}
          title={`Play ${book.title}`}
          className="absolute right-2 bottom-2 flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full bg-accent text-white shadow-lg transition hover:bg-accent-hover focus-visible:opacity-100 md:opacity-0 md:group-hover:opacity-100"
        >
          <Play className="ml-0.5 h-5 w-5 fill-current" />
        </button>

        {shelf && (
          <span
            className={cn(
              'absolute top-2 left-2 rounded-full px-2 py-0.5 text-[11px] font-semibold shadow',
              SHELF_BADGE_STYLES[shelf.status],
            )}
          >
            {SHELF_LABELS[shelf.status]}
          </span>
        )}

        {book.language && (
          <span className="absolute top-2 right-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-semibold text-white shadow backdrop-blur-sm">
            {book.language}
          </span>
        )}
      </div>

      <Link to={bookUrl} className="flex min-w-0 flex-1 flex-col gap-0.5 px-0.5">
        {/* Reserved 2-line height + mt-auto meta row keep author/badges aligned across a row. */}
        <span className="min-h-[2.5rem] text-sm leading-snug font-semibold text-primary line-clamp-2">{book.title}</span>
        <span className="truncate text-xs text-secondary">{book.author}</span>
        <span className="tabular mt-auto flex items-center gap-2 pt-1 text-[11px] text-muted">
          <span className="rounded-full border border-subtle px-1.5 py-0.5 font-medium">{sourceLabel(book)}</span>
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
