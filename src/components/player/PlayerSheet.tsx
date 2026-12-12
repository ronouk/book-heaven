import { useEffect, useState } from 'react'
import {
  ChevronDown,
  Download,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  Trash2,
  Volume2,
  X,
} from 'lucide-react'
import { formatDuration } from '../../lib/format'
import { localCoverUrl } from '../../lib/archive'
import { useOfflineChapter } from '../../lib/offlineAudio'
import { usePlayer, type SleepMode } from '../../player/PlayerContext'
import { cn } from '../../lib/cn'
import BookCover from '../BookCover'
import ConfirmDialog from '../ConfirmDialog'
import SeekBar from './SeekBar'

const RATES = [0.75, 1, 1.25, 1.5, 1.75, 2, 2.5]

const QUEUE_RING_RADIUS = 19
const QUEUE_RING_CIRCUMFERENCE = 2 * Math.PI * QUEUE_RING_RADIUS

const SLEEP_OPTIONS: Array<{ label: string; mode: SleepMode }> = [
  { label: 'Off', mode: { kind: 'off' } },
  { label: '15m', mode: { kind: 'minutes', endsAt: 0 } },
  { label: '30m', mode: { kind: 'minutes', endsAt: 0 } },
  { label: '45m', mode: { kind: 'minutes', endsAt: 0 } },
  { label: '60m', mode: { kind: 'minutes', endsAt: 0 } },
  { label: 'End of chapter', mode: { kind: 'chapter' } },
]

function sleepMinutes(label: string): number {
  return Number.parseInt(label, 10)
}

function formatCountdown(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

function QueueRow({
  identifier,
  index,
  title,
  durationSeconds,
  active,
  playing,
  downloadPercent,
  onSelect,
}: {
  identifier: string
  index: number
  title: string
  durationSeconds: number
  active: boolean
  playing: boolean
  // 0-100 while this chapter is downloading (visual only here — cancelling
  // happens from the download button above), null otherwise.
  downloadPercent: number | null
  onSelect: () => void
}) {
  const downloaded = useOfflineChapter(identifier, index)
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={active ? 'true' : undefined}
      className={cn(
        'btn-light btn-light-flat flex min-h-10 sm:min-h-11 md:min-h-12 w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition hover:bg-elevated',
        active && 'bg-elevated',
      )}
    >
      {active && playing ? (
        <span className="flex h-5 w-5 shrink-0 items-end justify-center gap-[2.5px]" aria-hidden="true">
          <span className="eq-bar w-[3px] rounded bg-accent" style={{ height: '100%' }} />
          <span className="eq-bar w-[3px] rounded bg-accent" style={{ height: '100%' }} />
          <span className="eq-bar w-[3px] rounded bg-accent" style={{ height: '100%' }} />
        </span>
      ) : (
        <span className={cn('tabular w-5 shrink-0 text-center text-sm', active ? 'text-accent' : 'text-muted')}>
          {index + 1}
        </span>
      )}
      <span className={cn('min-w-0 flex-1 truncate text-sm', active ? 'font-semibold text-primary' : 'text-secondary')}>
        {title}
      </span>
      {downloadPercent !== null ? (
        <span title={`Downloading ${downloadPercent}%`} className="shrink-0">
          <svg viewBox="0 0 44 44" className="h-7 w-7 -rotate-90" aria-hidden="true">
            <circle cx="22" cy="22" r={QUEUE_RING_RADIUS} fill="none" strokeWidth="5" className="stroke-elevated" />
            <circle
              cx="22"
              cy="22"
              r={QUEUE_RING_RADIUS}
              fill="none"
              strokeWidth="5"
              strokeLinecap="round"
              className="stroke-accent transition-[stroke-dashoffset] duration-200 ease-out"
              strokeDasharray={QUEUE_RING_CIRCUMFERENCE}
              strokeDashoffset={QUEUE_RING_CIRCUMFERENCE - (downloadPercent / 100) * QUEUE_RING_CIRCUMFERENCE}
            />
          </svg>
        </span>
      ) : (
        downloaded && <Download className="h-4 w-4 shrink-0 text-success" aria-label="Downloaded offline" />
      )}
      <span className="tabular shrink-0 text-sm text-muted">{formatDuration(durationSeconds)}</span>
    </button>
  )
}

export default function PlayerSheet() {
  const player = usePlayer()
  const { book, chapter, expanded } = player
  const [now, setNow] = useState(() => Date.now())
  const chapterDownloaded = useOfflineChapter(book?.identifier ?? '', player.chapterIndex)
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    if (!expanded) return
    const onKey = (e: KeyboardEvent) => {
      // Escape closes the confirm dialog first; only then the player itself.
      if (e.key === 'Escape' && !confirmDelete) player.setExpanded(false)
    }
    document.addEventListener('keydown', onKey)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
    }
  }, [expanded, player, confirmDelete])

  useEffect(() => {
    if (player.sleepMode.kind !== 'minutes') return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [player.sleepMode.kind])

  if (!expanded || !book || !chapter) return null

  const skipBy = (delta: number) =>
    player.seek(Math.min(Math.max(player.currentTime + delta, 0), player.duration || 0))
  const remaining = Math.max(player.duration - player.currentTime, 0)

  // Mirror of the detail-page hero: the button for the chapter currently
  // transferring fills with progress, glows, and cancels on tap. `current`
  // on the download state is 1-based for both download kinds.
  const downloadState = player.downloadState
  const downloadingThisChapter =
    downloadState !== null &&
    downloadState.identifier === book.identifier &&
    (downloadState.kind === 'all'
      ? downloadState.current === player.chapterIndex + 1
      : downloadState.chapterIndex === player.chapterIndex)
  const chapterDownloadPercent =
    downloadingThisChapter && downloadState
      ? Math.min(100, Math.max(0, downloadState.chapterPercent))
      : 0
  const queueDownloadPercent = (index: number): number | null => {
    if (!downloadState || downloadState.identifier !== book.identifier) return null
    const activeIndex = downloadState.kind === 'all' ? downloadState.current - 1 : downloadState.chapterIndex
    return activeIndex === index ? Math.min(100, Math.max(0, downloadState.chapterPercent)) : null
  }

  const sideButton =
    'btn-light flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-secondary transition hover:bg-elevated hover:text-primary sm:h-12 sm:w-12'

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center" role="dialog" aria-modal="true" aria-label="Now playing">
      <button
        type="button"
        aria-label="Close player"
        onClick={() => player.setExpanded(false)}
        className="absolute inset-0 bg-black/50"
      />
      {/* Wrapper clips the scroller (and its scrollbar) to the rounded
          corners; scrollbar-gutter keeps content clear of the thumb area. */}
      <div className="relative max-h-[94dvh] w-full max-w-xl overflow-hidden rounded-t-3xl shadow-2xl md:rounded-3xl">
        <div className="thin-scroll max-h-[94dvh] overflow-y-auto bg-canvas px-6 pt-4 pb-[calc(2rem+env(safe-area-inset-bottom))] [scrollbar-gutter:stable] md:px-8">
        <div className="mx-auto mt-1 h-1.5 w-10 rounded-full bg-subtle md:hidden" aria-hidden="true" />

        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => player.setExpanded(false)}
            aria-label="Minimize player"
            className="btn-light flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full text-secondary transition hover:bg-elevated hover:text-primary"
          >
            <ChevronDown className="h-6 w-6" />
          </button>
          <span className="text-sm font-medium text-secondary">Now Playing</span>
          <button
            type="button"
            onClick={() => player.stop()}
            aria-label="Stop playback and close player"
            title="Stop and close player"
            className="btn-light flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full text-secondary transition hover:bg-elevated hover:text-primary"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <div className="mx-auto w-52 max-w-[60vw] md:w-60">
          <BookCover
            identifier={book.identifier}
            title={book.title}
            author={book.author}
            className="rounded-2xl shadow-xl"
            localCover={localCoverUrl(book.identifier)}
            isLibrivox={book.collections.includes('librivoxaudio')}
          />
        </div>

        <div className="mt-4 text-center">
          <h2 className="font-serif text-xl sm:text-2xl leading-tight font-bold">{book.title}</h2>
          <p className="mt-1 truncate text-sm text-secondary">{chapter.title}</p>
          {player.usingOffline && (
            <span className="mt-2 inline-block rounded-full bg-success/15 px-2.5 py-1 text-xs font-semibold text-success">
              Offline copy
            </span>
          )}
        </div>

        <div className="mt-4">
          <SeekBar currentTime={player.currentTime} duration={player.duration} onSeek={player.seek} label="Seek" />
          <div className="tabular flex justify-between text-xs text-muted">
            <span>{formatDuration(player.currentTime)}</span>
            <span>-{formatDuration(remaining)}</span>
          </div>
        </div>

        <div className="mt-2 flex items-center justify-center gap-1 sm:gap-2">
          <button type="button" onClick={player.previous} aria-label="Previous chapter" className={sideButton}>
            <SkipBack className="h-6 w-6" />
          </button>
          <button type="button" onClick={() => skipBy(-15)} aria-label="Back 15 seconds" className={cn(sideButton, 'relative')}>
            <RotateCcw className="h-7 w-7" />
            <span className="tabular absolute inset-0 flex items-center justify-center text-[0.5625rem] leading-none font-bold">15</span>
          </button>
          <button
            type="button"
            onClick={player.toggle}
            aria-label={player.isPlaying ? 'Pause' : 'Play'}
            className="btn-light flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-accent text-white shadow-lg transition hover:bg-accent-hover sm:h-16 sm:w-16"
          >
            {player.buffering && player.isPlaying ? (
              <Loader2 className="h-8 w-8 animate-spin" />
            ) : player.isPlaying ? (
              <Pause className="h-8 w-8 fill-current" />
            ) : (
              <Play className="ml-1 h-8 w-8 fill-current" />
            )}
          </button>
          <button type="button" onClick={() => skipBy(30)} aria-label="Forward 30 seconds" className={cn(sideButton, 'relative')}>
            <RotateCw className="h-7 w-7" />
            <span className="tabular absolute inset-0 flex items-center justify-center text-[0.5625rem] leading-none font-bold">30</span>
          </button>
          <button type="button" onClick={player.next} aria-label="Next chapter" className={sideButton}>
            <SkipForward className="h-6 w-6" />
          </button>
        </div>

        <div className="mt-6">
          <h3 className="text-sm font-semibold">Playback speed</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {RATES.map((rate) => (
              <button
                key={rate}
                type="button"
                onClick={() => player.setPlaybackRate(rate)}
                aria-pressed={player.playbackRate === rate}
                className={cn(
                  'btn-light tabular flex min-h-10 sm:min-h-11 items-center rounded-full border px-3.5 text-sm font-medium transition',
                  player.playbackRate === rate
                    ? 'border-accent bg-accent text-white'
                    : 'border-subtle bg-surface text-secondary hover:text-primary',
                )}
              >
                {rate}×
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            Sleep timer
            {player.sleepMode.kind === 'minutes' && (
              <span className="tabular text-xs font-normal text-accent">
                stops in {formatCountdown(player.sleepMode.endsAt - now)}
              </span>
            )}
            {player.sleepMode.kind === 'chapter' && (
              <span className="text-xs font-normal text-accent">stops at end of chapter</span>
            )}
          </h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {SLEEP_OPTIONS.map((option) => {
              const active =
                option.mode.kind === player.sleepMode.kind &&
                (option.mode.kind !== 'minutes' || sleepMinutes(option.label) > 0)
              return (
                <button
                  key={option.label}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    player.setSleepMode(
                      option.mode.kind === 'minutes'
                        ? { kind: 'minutes', endsAt: Date.now() + sleepMinutes(option.label) * 60_000 }
                        : option.mode,
                    )
                  }
                  className={cn(
                    'btn-light flex min-h-10 sm:min-h-11 items-center rounded-full border px-3.5 text-sm font-medium transition',
                    active
                      ? 'border-accent bg-accent text-white'
                      : 'border-subtle bg-surface text-secondary hover:text-primary',
                  )}
                >
                  {option.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="mt-5 flex items-center gap-3">
          <Volume2 className="h-5 w-5 shrink-0 text-secondary" aria-hidden="true" />
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={player.volume}
            onChange={(e) => player.setVolume(Number.parseFloat(e.target.value))}
            aria-label="Volume"
            className="h-6 flex-1 accent-accent"
          />
        </div>

        <div className="mt-5">
          {chapterDownloaded ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="btn-light flex min-h-10 sm:min-h-11 md:min-h-12 w-full items-center justify-center gap-2 rounded-full border border-subtle bg-surface px-4 sm:px-5 text-sm font-semibold text-secondary transition hover:bg-elevated"
            >
              <Trash2 className="h-5 w-5" /> Delete offline copy of this chapter
            </button>
          ) : downloadingThisChapter && downloadState ? (
            <span className="download-glow relative block rounded-full">
              <button
                type="button"
                onClick={() =>
                  downloadState.kind === 'all'
                    ? player.cancelAllDownloads(book.identifier)
                    : player.cancelChapterDownload(book.identifier, player.chapterIndex)
                }
                aria-label={`Cancel download (${chapterDownloadPercent}%)`}
                title={`Downloading ${chapterDownloadPercent}% — tap to cancel`}
                className="btn-light relative flex min-h-10 sm:min-h-11 md:min-h-12 w-full items-center justify-center overflow-hidden rounded-full border border-subtle bg-surface px-4 sm:px-5 text-sm font-semibold text-primary"
              >
                <span
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 bg-accent/20 transition-[width] duration-200 ease-out"
                  style={{ width: `${chapterDownloadPercent}%` }}
                />
                <span className="relative flex items-center gap-2">
                  <X className="h-5 w-5 text-streak" /> Cancel Download ({chapterDownloadPercent}%)
                </span>
              </button>
            </span>
          ) : (
            <button
              type="button"
              disabled={player.downloadState !== null}
              onClick={() => void player.downloadChapter(book, player.chapterIndex)}
              className="btn-light flex min-h-10 sm:min-h-11 md:min-h-12 w-full items-center justify-center gap-2 rounded-full border border-subtle bg-surface px-4 sm:px-5 text-sm font-semibold text-primary transition hover:bg-elevated disabled:opacity-60"
            >
              <Download className="h-5 w-5" /> Download this chapter offline
            </button>
          )}
          {player.downloadState && !downloadingThisChapter && (
            <p className="tabular mt-2 text-center text-xs text-secondary" role="status">
              {player.downloadState.label} {player.downloadState.percent}%
            </p>
          )}
          {player.downloadError && (
            <p className="mt-2 text-center text-xs text-streak" role="alert">
              {player.downloadError}
            </p>
          )}
        </div>

        <div className="mt-7">
          <h3 className="text-sm font-semibold">
            Chapters <span className="tabular font-normal text-muted">({book.chapters.length})</span>
          </h3>
          <ol className="mt-2 overflow-hidden rounded-xl border border-subtle bg-surface">
            {book.chapters.map((queuedChapter, index) => (
              <QueueRow
                key={queuedChapter.fileName}
                identifier={book.identifier}
                index={index}
                title={queuedChapter.title}
                durationSeconds={queuedChapter.durationSeconds}
                active={index === player.chapterIndex}
                playing={player.isPlaying}
                downloadPercent={queueDownloadPercent(index)}
                onSelect={() => player.selectChapter(index)}
              />
            ))}
          </ol>
        </div>
        </div>
      </div>
      <ConfirmDialog
        open={confirmDelete}
        title="Delete offline copy?"
        message={`Delete “${chapter.title}” from this device? You'll need to download it again to listen offline.`}
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          setConfirmDelete(false)
          void player.deleteChapterDownload(book.identifier, player.chapterIndex)
        }}
        onClose={() => setConfirmDelete(false)}
      />
    </div>
  )
}
