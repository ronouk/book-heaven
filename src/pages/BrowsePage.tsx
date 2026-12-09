import { useCallback, useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import {
  LANGUAGE_OPTIONS,
  SOURCE_OPTIONS,
  SORT_OPTIONS,
  searchBooks,
  type BookSort,
  type BookSource,
  type BookSummary,
  type LanguageCode,
} from '../lib/archive'
import { formatCount } from '../lib/format'
import BookCard from '../components/BookCard'
import { BookGridSkeleton } from '../components/Skeletons'

const ROWS = 24

function Select({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string
  label: string
  value: string
  options: Array<{ value: string; label: string }>
  onChange: (value: string) => void
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-xs font-medium text-secondary">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 w-full rounded-full border border-subtle bg-surface px-3 text-sm text-primary focus:border-accent focus:ring-2 focus:ring-accent/30 focus:outline-none"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  )
}

export default function BrowsePage() {
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const genre = params.get('genre')
  const source = (params.get('source') as BookSource | null) ?? 'all'
  const language = (params.get('language') as LanguageCode | null) ?? 'all'
  const sort = (params.get('sort') as BookSort | null) ?? 'popular'

  const [books, setBooks] = useState<BookSummary[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [retryNonce, setRetryNonce] = useState(0)
  const sentinelRef = useRef<HTMLDivElement | null>(null)
  const loadMoreRef = useRef<() => void>(() => {})

  const updateParams = useCallback(
    (updates: Record<string, string | null>) => {
      const next = new URLSearchParams(params)
      for (const [key, value] of Object.entries(updates)) {
        if (value === null || value === '') next.delete(key)
        else next.set(key, value)
      }
      setParams(next, { replace: true })
    },
    [params, setParams],
  )

  const filtersKey = `${query}|${genre ?? ''}|${source}|${language}|${sort}|${retryNonce}`

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    searchBooks({ query, genre, source, language, sort, page: 1, rows: ROWS, signal: controller.signal })
      .then((result) => {
        setBooks(result.books)
        setTotal(result.total)
        setPage(1)
      })
      .catch((err: unknown) => {
        if ((err as Error).name !== 'AbortError') {
          setBooks([])
          setError('Could not load the catalog. Check your connection and try again.')
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
    // filtersKey captures every filter input; listing them again would refetch on unrelated renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtersKey])

  const hasMore = books.length < total

  const loadMore = useCallback(() => {
    if (loading || loadingMore || !hasMore) return
    const nextPage = page + 1
    setLoadingMore(true)
    searchBooks({ query, genre, source, language, sort, page: nextPage, rows: ROWS })
      .then((result) => {
        setBooks((prev) => [...prev, ...result.books])
        setTotal(result.total)
        setPage(nextPage)
      })
      .catch(() => setError('Could not load more books. Use Load more to retry.'))
      .finally(() => setLoadingMore(false))
  }, [genre, hasMore, language, loading, loadingMore, page, query, sort, source])

  useEffect(() => {
    loadMoreRef.current = loadMore
  }, [loadMore])

  useEffect(() => {
    const node = sentinelRef.current
    if (!node) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) loadMoreRef.current()
      },
      { rootMargin: '400px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [loading, books.length])

  const clearFilters = () => {
    setParams(new URLSearchParams(), { replace: true })
  }

  return (
    <>
      <h1 className="font-serif text-3xl font-bold">
        {query ? `Results for “${query}”` : 'Browse Free Audiobooks'}
      </h1>
      {!loading && !error && (
        <p className="tabular mt-1 text-sm text-secondary">
          {formatCount(total)} {total === 1 ? 'audiobook' : 'audiobooks'}
          {genre ? ` in ${genre}` : ''}
        </p>
      )}

      <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-3">
        <Select
          id="filter-source"
          label="Collection Source"
          value={source}
          options={SOURCE_OPTIONS}
          onChange={(v) => updateParams({ source: v === 'all' ? null : v })}
        />
        <Select
          id="filter-language"
          label="Language"
          value={language}
          options={LANGUAGE_OPTIONS}
          onChange={(v) => updateParams({ language: v === 'all' ? null : v })}
        />
        <Select
          id="filter-sort"
          label="Sort By"
          value={sort}
          options={SORT_OPTIONS}
          onChange={(v) => updateParams({ sort: v === 'popular' ? null : v })}
        />
      </div>

      {genre && (
        <div className="mt-4">
          <button
            type="button"
            onClick={() => updateParams({ genre: null })}
            className="flex min-h-11 items-center gap-2 rounded-full bg-accent px-4 text-sm font-semibold text-white"
            aria-label={`Clear genre filter ${genre}`}
          >
            {genre} <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="mt-6">
        {loading ? (
          <BookGridSkeleton />
        ) : error && books.length === 0 ? (
          <div className="flex flex-col items-start gap-3 rounded-xl border border-subtle bg-surface px-4 py-8" role="alert">
            <p className="text-secondary">{error}</p>
            <button
              type="button"
              onClick={() => setRetryNonce((n) => n + 1)}
              className="min-h-11 rounded-full bg-accent px-5 text-sm font-semibold text-white transition hover:bg-accent-hover"
            >
              Try again
            </button>
          </div>
        ) : books.length === 0 ? (
          <div className="flex flex-col items-start gap-3 rounded-xl border border-subtle bg-surface px-4 py-8">
            <p className="font-medium">No audiobooks match those filters.</p>
            <p className="text-sm text-secondary">Try a different search term, language, or source.</p>
            <button
              type="button"
              onClick={clearFilters}
              className="min-h-11 rounded-full bg-accent px-5 text-sm font-semibold text-white transition hover:bg-accent-hover"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {books.map((book) => (
                <BookCard key={book.identifier} book={book} />
              ))}
            </div>

            {loadingMore && <BookGridSkeleton count={12} />}

            <div ref={sentinelRef} aria-hidden="true" className="h-px" />

            {error && (
              <p className="mt-4 text-center text-sm text-secondary" role="alert">
                {error}
              </p>
            )}

            {hasMore && (
              <div className="mt-8 flex justify-center">
                <button
                  type="button"
                  onClick={loadMore}
                  disabled={loadingMore}
                  className="min-h-12 rounded-full border border-subtle bg-surface px-6 text-sm font-semibold text-primary transition hover:bg-elevated disabled:opacity-60"
                >
                  {loadingMore ? 'Loading…' : 'Load more'}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </>
  )
}
