import { useEffect, useState, type SyntheticEvent } from 'react'
import { coverFallbackUrl, coverUrl, fetchOpenLibraryCover } from '../lib/archive'
import { cn } from '../lib/cn'
import Logo from './Logo'

/**
 * Cover art with staged fallbacks: Archive image, then Open Library by IA id,
 * then an Open Library title/author search (covers most LibriVox items),
 * then the branded default cover so a missing image never leaves a blank tile.
 * The default cover also sits behind loading images, so tiles aren't empty
 * while a cover is still fetching.
 */
export default function BookCover({
  identifier,
  title,
  author,
  className,
  eager = false,
}: {
  identifier: string
  title: string
  author: string
  className?: string
  eager?: boolean
}) {
  const [failure, setFailure] = useState({ id: identifier, stage: 0 })
  const stage = failure.id === identifier ? failure.stage : 0
  const [searchCover, setSearchCover] = useState<{ id: string; url: string | null } | null>(null)
  const searched = searchCover?.id === identifier ? searchCover : null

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

  const defaultCover = (
    <div
      aria-hidden="true"
      className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-elevated p-4 text-center"
    >
      <Logo className="h-10 text-accent/50" />
      <span className="font-serif text-sm leading-snug font-semibold text-secondary line-clamp-3">{title}</span>
      <span className="text-xs text-muted line-clamp-2">{author}</span>
    </div>
  )

  if (stage >= 3) {
    return (
      <div className={wrapperClass} role="img" aria-label={`Cover for ${title}`}>
        {defaultCover}
      </div>
    )
  }

  // Missing covers still "load" (HTTP 200): Archive.org sends a landscape
  // placeholder banner and Open Library a 1x1 pixel, so onError alone never
  // fires; landscape or tiny images mean the cover is missing.
  const handleLoad = (e: SyntheticEvent<HTMLImageElement>) => {
    const { naturalWidth, naturalHeight } = e.currentTarget
    if (naturalWidth > naturalHeight || naturalWidth < 50 || naturalHeight < 50) {
      setFailure({ id: identifier, stage: stage + 1 })
    }
  }

  const imgSrc =
    stage === 0 ? coverUrl(identifier) : stage === 1 ? coverFallbackUrl(identifier) : searched?.url

  if (!imgSrc) {
    // Stage 2 while the Open Library search is in flight (or found nothing).
    return (
      <div className={wrapperClass} role="img" aria-label={`Cover for ${title}`}>
        {defaultCover}
      </div>
    )
  }

  return (
    <div className={wrapperClass}>
      {defaultCover}
      <img
        key={imgSrc}
        src={imgSrc}
        alt={`Cover for ${title}`}
        loading={eager ? 'eager' : 'lazy'}
        fetchPriority={eager ? 'high' : 'auto'}
        decoding="async"
        onLoad={handleLoad}
        onError={() => setFailure({ id: identifier, stage: stage + 1 })}
        className="absolute inset-0 h-full w-full object-cover"
      />
    </div>
  )
}
