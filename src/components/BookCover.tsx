import { useState } from 'react'
import { coverFallbackUrl, coverUrl } from '../lib/archive'
import { cn } from '../lib/cn'

/**
 * Cover art with a two-step fallback: Archive image, then Open Library cover,
 * then a typographic cover so a missing image never leaves a broken tile.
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

  if (stage >= 2) {
    return (
      <div
        className={cn(
          'flex aspect-[2/3] w-full flex-col items-center justify-center gap-2 bg-elevated p-4 text-center',
          className,
        )}
        aria-label={`Cover for ${title}`}
        role="img"
      >
        <span className="font-serif text-base leading-snug font-semibold text-primary line-clamp-4">{title}</span>
        <span className="text-xs text-secondary line-clamp-2">{author}</span>
      </div>
    )
  }

  return (
    <img
      src={stage === 0 ? coverUrl(identifier) : coverFallbackUrl(identifier)}
      alt={`Cover for ${title}`}
      loading={eager ? 'eager' : 'lazy'}
      onError={() => setFailure({ id: identifier, stage: stage + 1 })}
      className={cn('aspect-[2/3] w-full bg-elevated object-cover', className)}
    />
  )
}
