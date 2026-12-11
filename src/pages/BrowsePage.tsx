import { useCallback, useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { prefetchAhead, prefetchGenrePages, prefetchLanguagePages, prefetchSorts } from '../lib/prefetch'
import {
  CATALOGUE_PAGE_SIZE,
  SOURCE_OPTIONS,
  SORT_OPTIONS,
  categoryIdForGenreParam,
  fetchAvailableCategories,
  fetchLanguageOptions,
  getAvailableCategories,
  getCategoryLabel,
  getLanguageOptions,
  searchBooks,
  type BookCategory,
  type BookSort,
  type BookSource,
  type BookSummary,
  type LanguageCode,
} from '../lib/archive'
import { formatCount } from '../lib/format'
import BookCard from '../components/BookCard'
import { BookGridSkeleton } from '../components/Skeletons'
import Select from '../components/Select'

const ROWS = CATALOGUE_PAGE_SIZE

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
  const [hasMore, setHasMore] = useState(false)
  // Language list is derived from live catalogue counts; start from the
  // cached/fallback list and refresh it in the background once per mount.
  const [languageOptions, setLanguageOptions] = useState(getLanguageOptions)
  // Same pattern as languages: cached/probed category list, refreshed in
  // the background; empty categories are never offered.
  const [categoryOptions, setCategoryOptions] = useState<BookCategory[]>(getAvailableCategories)
  const loadingMoreRef = useRef(false)
  const genRef = useRef(0)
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
    let cancelled = false
    const run = () => {
      void fetchLanguageOptions().then((options) => {
        if (!cancelled) setLanguageOptions(options)
      })
      void fetchAvailableCategories().then((categories) => {
        if (!cancelled) setCategoryOptions(categories)
      })
      // Warm the other language pages too, so picking one feels instant.
      prefetchLanguagePages()
      // Same for categories: warm pages 1–3 of each available category.
      prefetchGenrePages()
    }
    // Idle-deferred: the probe burst must not starve the catalogue search
    // for the browser's per-host connection slots on first load.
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

  // A refreshed list may drop the language named in the URL (or an old link
  // may name one that is not offered); clear it so dropdown and results agree.
  useEffect(() => {
    if (language === 'all') return
    if (!languageOptions.some((option) => option.value === language)) {
      updateParams({ language: null })
    }
  }, [language, languageOptions, updateParams])

  useEffect(() => {
    const controller = new AbortController()
    // New filter set = fresh list: start at the top (the previous page's
    // scroll position would otherwise carry into these results), release any
    // loadMore lock from the old filters, and bump the generation so a stale
    // in-flight loadMore cannot append its page into these results.
    genRef.current += 1
    const gen = genRef.current
    loadingMoreRef.current = false
    setLoadingMore(false)
    setHasMore(false)
    window.scrollTo(0, 0)
    setLoading(true)
    setError(null)
    searchBooks({ query, genre, source, language, sort, page: 1, rows: ROWS, signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted || gen !== genRef.current) return
        setBooks(result.books)
        setTotal(result.total)
        setHasMore(result.hasMore)
        setPage(1)
        // Stay two pages ahead: warm pages 2–3 in the background (idle-gated).
        if (result.hasMore) prefetchAhead({ query, genre, source, language, sort }, 1)
        // Also warm the other sort orders for this filter set, so switching
        // sort does not restart cold (see prefetchSorts).
        prefetchSorts({ query, genre, source, language })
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

  // `hasMore` comes from the search session (queue + stream exhaustion),
  // not from `books.length < total`: total is IA's unfiltered count, so
  // comparing against it kept fetching empty pages after the filtered
  // results had run dry.
  const loadMore = useCallback(() => {
    // Ref lock, not just state: concurrent scroll triggers fire before state
    // updates land, and would otherwise fetch + append the same page twice.
    if (loading || loadingMoreRef.current || !hasMore) return
    const gen = genRef.current
    loadingMoreRef.current = true
    const nextPage = page + 1
    setLoadingMore(true)
    searchBooks({ query, genre, source, language, sort, page: nextPage, rows: ROWS })
      .then((result) => {
        if (gen !== genRef.current) return
        setBooks((prev) => {
          const seen = new Set(prev.map((b) => b.identifier))
          return [...prev, ...result.books.filter((b) => !seen.has(b.identifier))]
        })
        setTotal(result.total)
        setHasMore(result.hasMore)
        setPage(nextPage)
        setError(null)
        // Stay two pages ahead of the newly appended page as well.
        if (result.hasMore) prefetchAhead({ query, genre, source, language, sort }, nextPage)
      })
      .catch(() => {
        if (gen === genRef.current) setError('Could not load more books. Use Load more to retry.')
      })
      .finally(() => {
        if (gen !== genRef.current) return
        loadingMoreRef.current = false
        setLoadingMore(false)
      })
  }, [genre, hasMore, language, loading, page, query, sort, source])

  useEffect(() => {
    loadMoreRef.current = loadMore
  }, [loadMore])

  // Plain proximity check, no auto-scrolling: whenever the end of the list
  // approaches the viewport we fetch exactly one more page (the ref lock in
  // loadMore makes concurrent triggers harmless), and fetching stops for
  // good once the search session reports no more results (hasMore false).
  const sentinelNearViewport = useCallback(() => {
    const sentinel = sentinelRef.current
    return !!sentinel && sentinel.getBoundingClientRect().top <= window.innerHeight + 600
  }, [])

  useEffect(() => {
    const onScroll = () => {
      if (sentinelNearViewport()) loadMoreRef.current()
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [sentinelNearViewport])

  // Fill only an initially short page (content not yet ~1.5 viewports tall).
  // On a tall list, loading is driven by scroll events above, so parking at
  // the bottom does not chain page after page with the scrollbar pinned
  // there; scrolling up leaves the loaded pages in place.
  useEffect(() => {
    if (document.documentElement.scrollHeight > window.innerHeight * 1.5) return
    if (sentinelNearViewport()) loadMoreRef.current()
  }, [books.length, loading, loadingMore, sentinelNearViewport])

  const clearFilters = () => {
    setParams(new URLSearchParams(), { replace: true })
  }

  return (
    <>
      <h1 className="font-serif text-2xl sm:text-3xl font-bold">
        {query ? `Results for “${query}”` : 'Browse Audiobooks'}
      </h1>
      {!loading && !error && (
        <p className="tabular mt-1 text-sm text-secondary">
          {/* Once exhausted, the loaded count is the real one: IA's total counts
              every unfiltered hit, most of which never pass our book rules. */}
          {formatCount(hasMore || loadingMore ? total : books.length)}{' '}
          {(hasMore || loadingMore ? total : books.length) === 1 ? 'audiobook' : 'audiobooks'}
          {genre ? ` in ${getCategoryLabel(genre)}` : ''}
        </p>
      )}

      <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Select
          id="filter-category"
          label="Category"
          value={categoryIdForGenreParam(genre)}
          options={[
            { value: 'all', label: 'All Categories' },
            ...categoryOptions.map((category) => ({ value: category.id, label: category.label })),
          ]}
          onChange={(v) => updateParams({ genre: v === 'all' ? null : v })}
        />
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
          options={languageOptions}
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
            className="btn-light flex min-h-10 sm:min-h-11 items-center gap-2 rounded-full bg-accent px-4 text-sm font-semibold text-white"
            aria-label={`Clear genre filter ${getCategoryLabel(genre)}`}
          >
            {getCategoryLabel(genre)} <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="mt-6">
        {loading ? (
          <BookGridSkeleton count={ROWS / 2} />
        ) : error && books.length === 0 ? (
          <div className="flex flex-col items-start gap-3 rounded-xl border border-subtle bg-surface px-4 py-8" role="alert">
            <p className="text-secondary">{error}</p>
            <button
              type="button"
              onClick={() => setRetryNonce((n) => n + 1)}
              className="btn-light min-h-10 sm:min-h-11 rounded-full bg-accent px-4 sm:px-5 text-sm font-semibold text-white transition hover:bg-accent-hover"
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
              className="btn-light min-h-10 sm:min-h-11 rounded-full bg-accent px-4 sm:px-5 text-sm font-semibold text-white transition hover:bg-accent-hover"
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

            {loadingMore && <BookGridSkeleton count={ROWS / 2} />}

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
                  className="btn-light min-h-10 sm:min-h-11 md:min-h-12 rounded-full border border-subtle bg-surface px-4 sm:px-6 text-sm font-semibold text-primary transition hover:bg-elevated disabled:opacity-60"
                >
                  {loadingMore ? 'Loading…' : 'Load more'}
                </button>
              </div>
            )}

            {!hasMore && !loadingMore && (
              <p className="mt-8 text-center text-sm font-medium text-muted">No more audiobooks to show.</p>
            )}
          </>
        )}
      </div>
    </>
  )
}
