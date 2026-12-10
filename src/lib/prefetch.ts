import { fetchBook, getLanguageOptions, searchBooks, waitForSearchIdle, type BookSort, type BookSource, type LanguageCode } from './archive'

/**
 * Idle/intent prefetching: while the user sits on the homepage (or hovers a
 * link), quietly warm the route chunks and search data the next navigation
 * is likely to need, so Browse/Library/Stats open instantly.
 *
 * Route loaders must use the same module specifiers as the React.lazy calls
 * in App.tsx, so prefetching loads the exact chunk the router will request.
 * All warming is best-effort: failures are swallowed because the real
 * navigation re-requests everything through its normal error handling.
 */
const ROUTE_LOADERS = {
  about: () => import('../pages/AboutPage'),
  browse: () => import('../pages/BrowsePage'),
  library: () => import('../pages/LibraryPage'),
  stats: () => import('../pages/StatsPage'),
  book: () => import('../pages/BookDetailPage'),
} as const

export type PrefetchRoute = keyof typeof ROUTE_LOADERS

const warmedRoutes = new Set<PrefetchRoute>()
const warmedSearches = new Set<string>()
let idleScheduled = false

export function prefetchRoute(route: PrefetchRoute): void {
  if (warmedRoutes.has(route)) return
  warmedRoutes.add(route)
  void ROUTE_LOADERS[route]().catch(() => undefined)
}

export interface BrowsePrefetchParams {
  query?: string
  genre?: string | null
  source?: BookSource
  language?: LanguageCode
  sort?: BookSort
}

/**
 * Warms the search session for a Browse filter set. Page results are cached
 * inside the session, so the actual navigation is served without refetching;
 * warming page 2 as well makes the first scroll-load instant too.
 */
async function warmSearch(params: BrowsePrefetchParams, pages: number): Promise<void> {
  for (let page = 1; page <= pages; page += 1) {
    // Never warm over the top of a search the user is waiting on.
    await waitForSearchIdle()
    try {
      await searchBooks({ ...params, page, rows: 24 })
    } catch {
      return
    }
  }
}

export function prefetchBrowse(params: BrowsePrefetchParams = {}, pages = 1): void {
  prefetchRoute('browse')
  const key = JSON.stringify({ ...params, pages })
  if (warmedSearches.has(key)) return
  warmedSearches.add(key)
  void warmSearch(params, pages)
}

function scheduleIdle(task: () => void): void {
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(task, { timeout: 4000 })
  } else {
    window.setTimeout(task, 1500)
  }
}

let languagePrefetchStarted = false

/**
 * Warms page 1 of every language filter, one language per idle slot and
 * strictly sequential. Selecting a language cold is slow — small pools need
 * several IA pages plus runtime checks before 24 usable books surface — so
 * the list is warmed in the background and the pick becomes instant.
 * Sequential idle slots keep this from starving the page's own searches for
 * per-host connection slots, the failure mode of burst background work.
 */
export function prefetchLanguagePages(): void {
  if (languagePrefetchStarted) return
  languagePrefetchStarted = true
  const codes = getLanguageOptions()
    .map((option) => option.value)
    .filter((value) => value !== 'all')
  const warmNext = async (index: number): Promise<void> => {
    const code = codes[index]
    if (code === undefined) return
    const params: BrowsePrefetchParams = { language: code }
    const key = JSON.stringify({ ...params, pages: 1 })
    if (!warmedSearches.has(key)) {
      warmedSearches.add(key)
      await warmSearch(params, 1)
    }
    scheduleIdle(() => void warmNext(index + 1))
  }
  scheduleIdle(() => void warmNext(0))
}

export function prefetchBookDetail(identifier: string): void {
  // fetchBook caches its promise per identifier, so repeat hovers are free.
  void fetchBook(identifier).catch(() => undefined)
}

/** Schedules background warming once, at idle time, after first paint. */
export function scheduleIdlePrefetch(): void {
  if (idleScheduled) return
  idleScheduled = true
  const warm = () => {
    prefetchRoute('about')
    prefetchRoute('browse')
    prefetchRoute('library')
    prefetchRoute('stats')
    prefetchRoute('book')
    prefetchBrowse({}, 2)
    // Homepage LibriVox grid: page 1 powers the grid itself; warming page 2
    // here makes "View all" and Browse's LibriVox view instant too.
    prefetchBrowse({ source: 'librivox', sort: 'newest' }, 2)
    prefetchLanguagePages()
  }
  scheduleIdle(warm)
}
