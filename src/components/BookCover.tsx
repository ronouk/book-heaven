import { useEffect, useState, type SyntheticEvent } from 'react'
import { coverFallbackUrl, coverUrl, fetchOpenLibraryCover } from '../lib/archive'
import { cn } from '../lib/cn'
import Logo from './Logo'

/**
 * Cover art with staged fallbacks: bundled snapshot cover (same-origin,
 * generated daily), then Archive image, then Open Library by IA id (skipped
 * for LibriVox items, which never have one), then an Open Library
 * title/author search (covers most LibriVox items), then the branded
 * default cover so a missing image never leaves a blank tile. The default
 * cover also sits behind loading images (pulsing while a fetch is in
 * flight), so tiles aren't empty while a cover is still arriving.
 */
export default function BookCover({
  identifier,
  title,
  author,
  className,
  eager = false,
  localCover = null,
  isLibrivox = false,
}: {
  identifier: string
  title: string
  author: string
  className?: string
  eager?: boolean
  // Bundled snapshot cover URL (see localCoverUrl in archive.ts); tried
  // before any network stage so first paint is never blocked on Archive.org.
  localCover?: string | null
  // LibriVox ids have no Open Library /b/ia/ cover (a 1x1 placeholder), so
  // stage 1 is skipped for them.
  isLibrivox?: boolean
}) {
  const startStage = localCover ? -1 : 0
  const [failure, setFailure] = useState({ id: identifier, stage: startStage })
  const stage = failure.id === identifier ? failure.stage : startStage
  const [searchCover, setSearchCover] = useState<{ id: string; url: string | null } | null>(null)
  const searched = searchCover?.id === identifier ? searchCover : null
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null)

  useEffect(() => {
    if (stage !== 2 || searched) return
    let cancelled = false
    void fetchOpenLibraryCover(title, author).then((url) => {
      if (!cancelled) setSearchCover({ id: identifier, url })
    })
    return () => {
      cancelled = true
    }
  }, [stage, searched, identifier, title, author])

  const wrapperClass = cn('relative aspect-[2/3] w-full overflow-hidden bg-elevated', className)

  const renderDefault = (pulse: boolean) => (
    <div
      aria-hidden="true"
      className={cn(
        'absolute inset-0 flex flex-col items-center justify-center gap-2 bg-elevated p-4 text-center',
        pulse && 'animate-pulse',
      )}
    >
      <Logo className="h-10 text-accent/50" />
      <span className="font-serif text-sm leading-snug font-semibold text-secondary line-clamp-3">{title}</span>
      <span className="text-xs text-muted line-clamp-2">{author}</span>
    </div>
  )

  if (stage >= 3) {
    return (
      <div className={wrapperClass} role="img" aria-label={`Cover for ${title}`}>
        {renderDefault(false)}
      </div>
    )
  }

  const imgSrc =
    stage === -1
      ? localCover
      : stage === 0
        ? coverUrl(identifier)
        : stage === 1
          ? coverFallbackUrl(identifier)
          : searched?.url

  if (!imgSrc) {
    // Stage 2: pulse only while the Open Library search is still in flight;
    // once it resolves (even to "no cover") the default tile is final.
    return (
      <div className={wrapperClass} role="img" aria-label={`Cover for ${title}`}>
        {renderDefault(!searched)}
      </div>
    )
  }

  const advance = () =>
    setFailure({ id: identifier, stage: stage === 0 && isLibrivox ? 2 : stage + 1 })

  // Missing covers still "load" (HTTP 200): Archive.org sends a landscape
  // placeholder banner and Open Library a 1x1 pixel, so onError alone never
  // fires; landscape or tiny images mean the cover is missing.
  const handleLoad = (e: SyntheticEvent<HTMLImageElement>) => {
    const { naturalWidth, naturalHeight } = e.currentTarget
    if (naturalWidth > naturalHeight || naturalWidth < 50 || naturalHeight < 50) {
      advance()
    } else {
      setLoadedSrc(imgSrc)
    }
  }

  return (
    <div className={wrapperClass}>
      {renderDefault(loadedSrc !== imgSrc)}
      <img
        key={imgSrc}
        src={imgSrc}
        alt={`Cover for ${title}`}
        loading={eager ? 'eager' : 'lazy'}
        fetchPriority={eager ? 'high' : 'auto'}
        decoding="async"
        onLoad={handleLoad}
        onError={advance}
        className="absolute inset-0 h-full w-full object-cover"
      />
    </div>
  )
}
