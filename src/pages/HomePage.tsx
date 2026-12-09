import { useEffect, useState, type ReactNode } from 'react'
import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { startGoogleSignIn, useAuth } from '../lib/auth'
import { searchBooks, type BookSummary } from '../lib/archive'
import { cn } from '../lib/cn'
import BookCard from '../components/BookCard'
import HomeStatsStrip from '../components/HomeStatsStrip'
import { BookRowSkeleton } from '../components/Skeletons'

const GENRES = [
  'Fiction',
  'Mystery & Thriller',
  'Sci-Fi & Fantasy',
  'Philosophy',
  'History',
  'Biography',
  'Poetry',
  'Short Stories',
]

function Section({
  title,
  viewAllTo,
  children,
}: {
  title: string
  viewAllTo: string
  children: ReactNode
}) {
  return (
    <section className="mt-10">
      <div className="mb-4 flex items-end justify-between gap-4">
        <h2 className="font-serif text-2xl font-bold">{title}</h2>
        <Link
          to={viewAllTo}
          className="flex min-h-11 items-center gap-1 text-sm font-medium whitespace-nowrap text-accent hover:text-accent-hover"
        >
          View all <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
      {children}
    </section>
  )
}

function Carousel({ loader }: { loader: (signal: AbortSignal) => Promise<BookSummary[]> }) {
  const [books, setBooks] = useState<BookSummary[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [retryNonce, setRetryNonce] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    loader(controller.signal)
      .then(setBooks)
      .catch((err: unknown) => {
        if ((err as Error).name !== 'AbortError') setError('Could not load books. Check your connection and try again.')
      })
    return () => controller.abort()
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
          className="min-h-11 rounded-full bg-accent px-4 text-sm font-semibold text-white transition hover:bg-accent-hover"
        >
          Try again
        </button>
      </div>
    )
  }

  if (!books) return <BookRowSkeleton />

  return (
    <div className="-mx-4 overflow-x-auto px-4 pb-2 snap-x">
      <div className="flex gap-4">
        {books.map((book) => (
          <div key={book.identifier} className="w-36 shrink-0 snap-start sm:w-44">
            <BookCard book={book} />
          </div>
        ))}
      </div>
    </div>
  )
}

export default function HomePage() {
  const { user, firebaseConfigured, loading } = useAuth()
  const [signInNotice, setSignInNotice] = useState<string | null>(null)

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
      <section className="pt-4 pb-2 md:pt-10">
        <h1 className="max-w-2xl font-serif text-4xl leading-tight font-bold md:text-5xl">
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
              className="flex min-h-12 items-center rounded-full bg-accent px-6 text-sm font-semibold text-white transition hover:bg-accent-hover"
            >
              Go to My Library
            </Link>
          ) : (
            <button
              type="button"
              onClick={handleGoogle}
              title="Sign in with Google"
              className="min-h-12 rounded-full bg-accent px-6 text-sm font-semibold text-white transition hover:bg-accent-hover"
            >
              Continue with Google
            </button>
          )}
          <Link
            to="/browse"
            className="flex min-h-12 items-center rounded-full border border-subtle bg-surface px-6 text-sm font-semibold text-primary transition hover:bg-elevated"
          >
            Browse Free Catalog
          </Link>
        </div>
        {signInNotice && (
          <p className="mt-3 max-w-xl text-sm text-secondary" role="status">
            {signInNotice}
          </p>
        )}
      </section>

      <HomeStatsStrip />

      <nav className="-mx-4 mt-6 overflow-x-auto px-4 pb-1" aria-label="Browse by genre">
        <div className="flex gap-2">
          <Link
            to="/browse"
            className="flex min-h-11 shrink-0 items-center rounded-full bg-accent px-4 text-sm font-semibold text-white"
          >
            All
          </Link>
          {GENRES.map((genre) => (
            <Link
              key={genre}
              to={`/browse?genre=${encodeURIComponent(genre)}`}
              className={cn(
                'flex min-h-11 shrink-0 items-center rounded-full border border-subtle bg-surface px-4 text-sm font-medium',
                'text-secondary transition hover:border-accent hover:text-accent',
              )}
            >
              {genre}
            </Link>
          ))}
        </div>
      </nav>

      <Section title="Trending Classics" viewAllTo="/browse">
        <Carousel
          loader={(signal) => searchBooks({ sort: 'popular', rows: 12, signal }).then((r) => r.books)}
        />
      </Section>

      <Section title="New LibriVox Releases" viewAllTo="/browse?source=librivox">
        <Carousel
          loader={(signal) =>
            searchBooks({ source: 'librivox', sort: 'newest', rows: 12, signal }).then((r) => r.books)
          }
        />
      </Section>
    </>
  )
}
