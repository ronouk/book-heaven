import { useEffect, useState, type ReactNode } from 'react'
import { ArrowRight, Sparkles, TrendingUp, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { startGoogleSignIn, useAuth } from '../lib/auth'
import {
  CATALOGUE_PAGE_SIZE,
  fetchAvailableCategories,
  getAvailableCategories,
  HOME_LIBRIVOX_NEWEST_BOOKS,
  HOME_TRENDING_BOOKS,
  searchBooks,
  type BookCategory,
  type BookSummary,
} from '../lib/archive'
import { prefetchBrowse, prefetchRoute, scheduleIdlePrefetch } from '../lib/prefetch'
import { cn } from '../lib/cn'
import BookCard from '../components/BookCard'
import Reveal from '../components/Reveal'
import BookOfTheDay from '../components/BookOfTheDay'
import HomeStatsStrip from '../components/HomeStatsStrip'
import CatalogueStats from '../components/CatalogueStats'

function Section({
  title,
  subtitle,
  icon: Icon,
  viewAllTo,
  onViewAllIntent,
  panel = false,
  children,
}: {
  title: string
  subtitle: string
  icon: LucideIcon
  viewAllTo: string
  onViewAllIntent?: () => void
  panel?: boolean
  children: ReactNode
}) {
  return (
    <section
      className={cn(
        'mt-12 sm:mt-16',
        panel && 'relative overflow-hidden rounded-[2rem] border border-subtle bg-surface p-4 sm:p-6',
      )}
    >
      {panel && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-32 right-0 h-56 w-80 rounded-full bg-accent/10 blur-3xl"
        />
      )}
      <div className="relative mb-5 flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
            <Icon className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="font-serif text-xl leading-tight font-bold sm:text-2xl">{title}</h2>
            <p className="mt-0.5 text-sm text-secondary">{subtitle}</p>
          </div>
        </div>
        <Link
          to={viewAllTo}
          onMouseEnter={onViewAllIntent}
          onFocus={onViewAllIntent}
          className="btn-light -mr-3 flex min-h-10 sm:min-h-11 shrink-0 items-center gap-1 rounded-full px-3 text-sm font-medium whitespace-nowrap text-accent hover:text-accent-hover"
        >
          View all <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
      <div className="relative">{children}</div>
    </section>
  )
}

const GRID_INITIAL_TARGET = 15

// Homepage counts snap to full rows at every breakpoint (2/3/4/5 columns)
// so the last row never shows empty spots: initial ≈15 rounded to a
// multiple of the column count, expanded = the largest multiple of it
// that fits the 30-book supply.
function columnsForWidth(width: number): number {
  if (width >= 1024) return 5
  if (width >= 768) return 4
  if (width >= 640) return 3
  return 2
}

function useGridColumns(): number {
  const [cols, setCols] = useState(() => columnsForWidth(window.innerWidth))
  useEffect(() => {
    const update = () => setCols(columnsForWidth(window.innerWidth))
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])
  return cols
}
const GRID_CLASS = 'grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5'

function BookGrid({
  loader,
  initialBooks,
  markNew = false,
}: {
  loader: (signal: AbortSignal) => Promise<BookSummary[]>
  initialBooks?: BookSummary[]
  markNew?: boolean
}) {
  // The bundled snapshot renders on the first paint with zero network; the
  // loader then refreshes it in the background (first impression first).
  // A failed refresh keeps the snapshot on screen instead of an error box.
  const [books, setBooks] = useState<BookSummary[] | null>(initialBooks ?? null)
  const [error, setError] = useState<string | null>(null)
  const [retryNonce, setRetryNonce] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const cols = useGridColumns()
  const initialCount = Math.round(GRID_INITIAL_TARGET / cols) * cols
  const expandedCount = Math.floor(CATALOGUE_PAGE_SIZE / cols) * cols

  useEffect(() => {
    const controller = new AbortController()
    // Start the background refresh after a short delay so first-paint covers
    // claim the per-host (archive.org) connection slots before catalogue
    // metadata fetches compete for them; the snapshot covers the wait.
    const timer = setTimeout(() => {
      loader(controller.signal)
        .then((fresh) => {
          if (fresh.length > 0) setBooks(fresh)
        })
        .catch((err: unknown) => {
          if ((err as Error).name !== 'AbortError' && !(initialBooks && initialBooks.length > 0)) {
            setError('Could not load books. Check your connection and try again.')
          }
        })
    }, 2000)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
    // loader identity is stable per mount site; retryNonce drives refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retryNonce])

  if (error) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-subtle bg-surface px-4 py-5" role="alert">
        <p className="text-sm text-secondary">{error}</p>
        <button
          type="button"
          onClick={() => {
            setError(null)
            setRetryNonce((n) => n + 1)
          }}
          className="btn-light min-h-10 sm:min-h-11 rounded-full bg-accent px-4 text-sm font-semibold text-white transition hover:bg-accent-hover"
        >
          Try again
        </button>
      </div>
    )
  }

  if (!books) {
    return (
      <div className={GRID_CLASS} role="status" aria-label="Loading books">
        {Array.from({ length: initialCount }).map((_, i) => (
          <div key={i} className="flex flex-col gap-2">
            <div className="aspect-[2/3] w-full animate-pulse rounded-xl bg-elevated" />
            <div className="h-4 w-3/4 animate-pulse rounded bg-elevated" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-elevated" />
          </div>
        ))}
      </div>
    )
  }

  const visible = expanded ? books.slice(0, expandedCount) : books.slice(0, initialCount)

  return (
    <div>
      <div className={GRID_CLASS}>
        {visible.map((book, i) => (
          <Reveal key={book.identifier} index={i}>
            <BookCard book={book} isNew={markNew} />
          </Reveal>
        ))}
      </div>
      {books.length > initialCount && (
        <div className="mt-6 text-center">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="btn-light min-h-10 sm:min-h-11 rounded-full border border-subtle bg-surface px-4 sm:px-6 text-sm font-semibold text-primary transition hover:bg-elevated"
          >
            {expanded ? 'Show less' : 'Show more'}
          </button>
        </div>
      )}
    </div>
  )
}

export default function HomePage() {
  const { user, firebaseConfigured, loading } = useAuth()
  const [signInNotice, setSignInNotice] = useState<string | null>(null)
  // Only categories with usable books get a chip; the cached/probed list
  // refreshes at idle (see fetchAvailableCategories).
  const [categories, setCategories] = useState<BookCategory[]>(getAvailableCategories)

  // Warm Browse/Library/Stats chunks + Browse search data at idle time, so
  // navigating away from the homepage feels instant.
  useEffect(() => {
    scheduleIdlePrefetch()
  }, [])

  useEffect(() => {
    let cancelled = false
    const run = () => {
      void fetchAvailableCategories().then((available) => {
        if (!cancelled) setCategories(available)
      })
    }
    const idleId =
      typeof window.requestIdleCallback === 'function'
        ? window.requestIdleCallback(run, { timeout: 4000 })
        : window.setTimeout(run, 1500)
    return () => {
      cancelled = true
      if (typeof window.requestIdleCallback === 'function') {
        window.cancelIdleCallback(idleId)
      } else {
        window.clearTimeout(idleId)
      }
    }
  }, [])

  const handleGoogle = () => {
    if (loading) return
    if (!firebaseConfigured) {
      setSignInNotice('Google sign-in is not configured yet. Fill in src/lib/firebaseConfig.ts with your Firebase web app config.')
      return
    }
    void startGoogleSignIn().then((result) => {
      if (!result.ok && result.error) setSignInNotice(`Sign-in failed: ${result.error}`)
    })
  }

  return (
    <>
      <section className="grid grid-cols-1 gap-8 pt-4 pb-2 md:pt-10 lg:grid-cols-[minmax(0,1fr)_minmax(400px,470px)] lg:items-center lg:gap-10">
        <div className="min-w-0">
        <h1 className="max-w-2xl font-serif text-3xl sm:text-4xl leading-tight font-bold md:text-5xl">
          Free classics, on your shelf and in your ears.
        </h1>
        <p className="mt-4 max-w-xl text-base text-secondary">
          Book Heaven gathers public-domain audiobooks from LibriVox and the Internet Archive — no fees, no
          locked catalog. Listen today, keep the streak tomorrow.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          {user ? (
            <Link
              to="/library"
              onMouseEnter={() => prefetchRoute('library')}
              onFocus={() => prefetchRoute('library')}
              className="btn-light flex min-h-10 sm:min-h-11 md:min-h-12 items-center rounded-full bg-accent px-4 sm:px-6 text-sm font-semibold text-white transition hover:bg-accent-hover"
            >
              Go to My Library
            </Link>
          ) : (
            <button
              type="button"
              onClick={handleGoogle}
              title="Sign in with Google"
              className="btn-light min-h-10 sm:min-h-11 md:min-h-12 rounded-full bg-accent px-4 sm:px-6 text-sm font-semibold text-white transition hover:bg-accent-hover"
            >
              Sign in with Google
            </button>
          )}
          <Link
            to="/browse"
            onMouseEnter={() => prefetchBrowse()}
            onFocus={() => prefetchBrowse()}
            className="btn-light flex min-h-10 sm:min-h-11 md:min-h-12 items-center rounded-full border border-subtle bg-surface px-4 sm:px-6 text-sm font-semibold text-primary transition hover:bg-elevated"
          >
            Browse Catalog
          </Link>
        </div>
        {signInNotice && (
          <p className="mt-3 max-w-xl text-sm text-secondary" role="status">
            {signInNotice}
          </p>
        )}
        </div>
        <BookOfTheDay />
      </section>

      <HomeStatsStrip />

      <nav className="mt-6" aria-label="Browse by genre">
        <div className="flex flex-wrap gap-2">
          <Link
            to="/browse"
            onMouseEnter={() => prefetchBrowse()}
            onFocus={() => prefetchBrowse()}
            className="btn-light flex min-h-10 sm:min-h-11 shrink-0 items-center rounded-full bg-accent px-4 text-sm font-semibold text-white"
          >
            All
          </Link>
          {categories.map((category) => (
            <Link
              key={category.id}
              to={`/browse?genre=${category.id}`}
              onMouseEnter={() => prefetchBrowse({ genre: category.id })}
              onFocus={() => prefetchBrowse({ genre: category.id })}
              className={cn(
                'btn-light flex min-h-10 sm:min-h-11 shrink-0 items-center rounded-full border border-subtle bg-surface px-4 text-sm font-medium',
                'text-secondary transition hover:border-accent hover:text-accent',
              )}
            >
              {category.label}
            </Link>
          ))}
        </div>
      </nav>

      <Section
        title="Trending Classics"
        subtitle="Most listened-to classics right now"
        icon={TrendingUp}
        viewAllTo="/browse"
        onViewAllIntent={() => prefetchBrowse()}
      >
        <BookGrid
          initialBooks={HOME_TRENDING_BOOKS}
          loader={(signal) => searchBooks({ sort: 'popular', rows: CATALOGUE_PAGE_SIZE, signal }).then((r) => r.books)}
        />
      </Section>

      <Section
        title="New LibriVox Releases"
        subtitle="Fresh recordings from LibriVox volunteers"
        icon={Sparkles}
        viewAllTo="/browse?source=librivox"
        onViewAllIntent={() => prefetchBrowse({ source: 'librivox' })}
        panel
      >
        <BookGrid
          markNew
          initialBooks={HOME_LIBRIVOX_NEWEST_BOOKS}
          loader={(signal) =>
            searchBooks({ source: 'librivox', sort: 'newest', rows: CATALOGUE_PAGE_SIZE, signal }).then((r) => r.books)
          }
        />
      </Section>

      <CatalogueStats />
    </>
  )
}
