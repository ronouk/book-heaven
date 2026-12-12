import { ChevronUp, Loader2, Pause, Play, RotateCcw, RotateCw, SkipBack, SkipForward, X } from 'lucide-react'
import { coverUrl, localCoverUrl } from '../../lib/archive'
import { usePlayer } from '../../player/PlayerContext'
import SeekBar from './SeekBar'

function SkipButton({
  onClick,
  label,
  seconds,
  direction,
}: {
  onClick: () => void
  label: string
  seconds: number
  direction: 'back' | 'forward'
}) {
  const Icon = direction === 'back' ? RotateCcw : RotateCw
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="btn-light relative flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-full text-secondary transition hover:bg-elevated hover:text-primary"
    >
      <Icon className="h-6 w-6" />
      <span className="tabular absolute inset-0 flex items-center justify-center text-[0.5rem] leading-none font-bold">
        {seconds}
      </span>
    </button>
  )
}

export default function MiniPlayer() {
  const player = usePlayer()
  const { book, chapter } = player

  if (!book || !chapter) return null

  const skipBy = (delta: number) => player.seek(Math.min(Math.max(player.currentTime + delta, 0), player.duration || 0))

  return (
    <div className="glass fixed inset-x-0 bottom-[60px] z-40 border-t border-subtle md:bottom-0">
      <div className="mx-auto w-full max-w-7xl px-3 md:px-4">
        <div className="flex h-16 items-center gap-2 md:h-[68px] md:gap-3">
          <button
            type="button"
            onClick={() => player.setExpanded(true)}
            aria-label={`Open player for ${book.title}`}
            className="btn-light shrink-0 overflow-hidden rounded-md"
          >
            <img
              src={localCoverUrl(book.identifier) ?? coverUrl(book.identifier)}
              alt=""
              className="h-10 w-10 sm:h-11 sm:w-11 bg-elevated object-cover"
              loading="lazy"
            />
          </button>

          <button
            type="button"
            onClick={() => player.setExpanded(true)}
            className="btn-light btn-light-flat flex min-h-10 sm:min-h-11 min-w-0 flex-1 flex-col justify-center rounded-xl text-left"
          >
            <span className="truncate text-sm font-semibold text-primary">{book.title}</span>
            <span className="truncate text-xs text-muted">
              {chapter.title}
              {player.usingOffline ? ' · Offline' : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={player.previous}
            aria-label="Previous chapter"
            className="btn-light hidden h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-full text-secondary transition hover:bg-elevated hover:text-primary sm:flex"
          >
            <SkipBack className="h-5 w-5" />
          </button>

          <SkipButton onClick={() => skipBy(-15)} label="Back 15 seconds" seconds={15} direction="back" />

          <button
            type="button"
            onClick={player.toggle}
            aria-label={player.isPlaying ? 'Pause' : 'Play'}
            className="btn-light flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent text-white shadow transition hover:bg-accent-hover sm:h-12 sm:w-12"
          >
            {player.buffering && player.isPlaying ? (
              <Loader2 className="h-6 w-6 animate-spin" />
            ) : player.isPlaying ? (
              <Pause className="h-6 w-6 fill-current" />
            ) : (
              <Play className="ml-0.5 h-6 w-6 fill-current" />
            )}
          </button>

          <SkipButton onClick={() => skipBy(30)} label="Forward 30 seconds" seconds={30} direction="forward" />

          <button
            type="button"
            onClick={player.next}
            aria-label="Next chapter"
            className="btn-light hidden h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-full text-secondary transition hover:bg-elevated hover:text-primary sm:flex"
          >
            <SkipForward className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => player.stop()}
            aria-label="Stop playback and close player"
            title="Stop and close player"
            className="btn-light flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-full text-secondary transition hover:bg-elevated hover:text-primary"
          >
            <X className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => player.setExpanded(true)}
            aria-label="Expand player"
            className="btn-light flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-full text-secondary transition hover:bg-elevated hover:text-primary"
          >
            <ChevronUp className="h-6 w-6" />
          </button>
        </div>

        <div className="-mt-1 pb-1 md:-mt-2">
          <SeekBar
            currentTime={player.currentTime}
            duration={player.duration}
            onSeek={player.seek}
            label={`Seek through ${chapter.title}`}
          />
        </div>
      </div>
    </div>
  )
}
