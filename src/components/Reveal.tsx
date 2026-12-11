import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '../lib/cn'

/**
 * Fades/slides content in the first time it scrolls into view (staggered by
 * index). Starts hidden, so when IntersectionObserver is unavailable the
 * content must be shown immediately rather than left invisible.
 */
export default function Reveal({ index, children }: { index: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  // No IntersectionObserver → show immediately instead of staying hidden.
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === 'undefined')

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setSeen(true)
          observer.disconnect()
        }
      },
      { threshold: 0.1, rootMargin: '80px 0px 80px 0px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return (
    <div
      ref={ref}
      className={cn('reveal-item h-full min-w-0', seen && 'is-seen')}
      style={{ transitionDelay: `${Math.min(index, 6) * 25}ms` }}
    >
      {children}
    </div>
  )
}
