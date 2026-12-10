import { useEffect, useRef, useState } from 'react'
import { Search, X } from 'lucide-react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { cn } from '../lib/cn'

export default function SearchBar({
  className,
  autoFocus = false,
  onSubmitted,
}: {
  className?: string
  autoFocus?: boolean
  onSubmitted?: () => void
}) {
  const [params] = useSearchParams()
  const [value, setValue] = useState(() => params.get('q') ?? '')
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const timer = useRef<number | null>(null)
  const prevValue = useRef(value)

  const go = (query: string) => {
    const q = query.trim()
    navigate(q ? `/browse?q=${encodeURIComponent(q)}` : '/browse')
  }

  useEffect(() => {
    // Skip unchanged values: this also makes the mount/StrictMode-replay pass a
    // no-op, so a direct page load doesn't navigate away to /browse.
    if (value === prevValue.current) return
    prevValue.current = value
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => go(value), 400)
    return () => {
      if (timer.current) window.clearTimeout(timer.current)
    }
    // go changes identity each render; value is the intended trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  useEffect(() => {
    if (pathname === '/browse') return
    // Leaving the results page clears the box. prevValue is reset first so the
    // debounce effect above treats this as no-change instead of navigating
    // back to /browse.
    if (timer.current) window.clearTimeout(timer.current)
    prevValue.current = ''
    setValue('')
  }, [pathname])

  const clear = () => {
    setValue('')
    go('')
    onSubmitted?.()
  }

  return (
    <div className={cn('menu-glow relative w-full', className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
      <input
        type="search"
        value={value}
        autoFocus={autoFocus}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            go(value)
            onSubmitted?.()
          }
        }}
        placeholder="Search free audiobooks…"
        aria-label="Search free audiobooks"
        className="h-10 w-full rounded-full border border-subtle bg-elevated pr-10 pl-10 text-sm text-primary placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent/30 focus:outline-none sm:h-11 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          onClick={clear}
          aria-label="Clear search"
          className="absolute top-1/2 right-1 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-muted transition hover:text-primary"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  )
}
