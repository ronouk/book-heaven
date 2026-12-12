import { CATALOGUE_PAGE_SIZE, fetchBook, getAvailableCategories, getLanguageOptions, searchBooks, waitForSearchIdle, type BookSort, type BookSource, type LanguageCode } from './archive'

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

/**
 * True on metered/slow connections (Save-Data, 2G/3G), where aggressive
 * background warming costs the user data and battery for searches they may
 * never open. Intent-driven warming (hover, scroll-ahead) is unaffected.
 */
function constrainedConnection(): boolean {
  const connection = (
    navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }
  ).connection
  if (!connection) return false
  if (connection.saveData) return true
  return ['slow-2g', '2g', '3g'].includes(connection.effectiveType ?? '')
}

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
 * warming ahead makes the first scroll-loads instant too.
 */
async function warmSearch(params: BrowsePrefetchParams, fromPage: number, toPage: number): Promise<void> {
  for (let page = fromPage; page <= toPage; page += 1) {
    // Never warm over the top of a search the user is waiting on.
    await waitForSearchIdle()
    try {
      await searchBooks({ ...params, page, rows: CATALOGUE_PAGE_SIZE })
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
  void warmSearch(params, 1, pages)
}

const warmedAhead = new Set<string>()

/**
 * Keeps the next two pages of the filter set currently on screen warm, so
 * scrolling (or "Load more") never waits on the network. Idle-gated inside
 * warmSearch, and a no-op once a given page-two-ahead range was warmed.
 */
export function prefetchAhead(params: BrowsePrefetchParams, currentPage: number): void {
  const key = JSON.stringify({ ...params, from: currentPage })
  if (warmedAhead.has(key)) return
  warmedAhead.add(key)
  void warmSearch(params, currentPage + 1, currentPage + 2)
}

const warmedSorts = new Set<string>()

/**
 * Warms the *other* sort orders for the filter set on screen. Switching
 * sort is a new filter set with a cold session, and Newest/Alphabetical
 * pages pay extra metadata-verification rounds for runtime-less items —
 * measured 4–5s cold. Warming pages 1–2 at idle makes the switch instant;
 * one runtime direction warms the shared pool for both. Sequential and
 * quiet-gated via warmSearch, so it never starves the visible search.
 */
export function prefetchSorts(params: BrowsePrefetchParams): void {
  const key = JSON.stringify(params)
  if (warmedSorts.has(key)) return
  warmedSorts.add(key)
  const warm = async (): Promise<void> => {
    if (constrainedConnection()) return
    for (const sort of ['newest', 'title'] as BookSort[]) {
      const sortKey = JSON.stringify({ ...params, sort, pages: 2 })
      if (warmedSearches.has(sortKey)) continue
      warmedSearches.add(sortKey)
      await warmSearch({ ...params, sort }, 1, 2)
    }
    const runtimeKey = JSON.stringify({ ...params, sort: 'runtimeAsc', pages: 1 })
    if (!warmedSearches.has(runtimeKey)) {
      warmedSearches.add(runtimeKey)
      await warmSearch({ ...params, sort: 'runtimeAsc' }, 1, 1)
    }
  }
  scheduleIdle(() => void warm())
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
 * Warms the first three pages of every language filter, one language per
 * idle slot and strictly sequential. Selecting a language cold is slow —
 * small pools need several IA pages plus runtime checks before 30 usable
 * books surface — so the list is warmed in the background and the pick,
 * plus its first scroll-loads, become instant.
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
    const key = JSON.stringify({ ...params, pages: 3 })
    if (!warmedSearches.has(key)) {
      warmedSearches.add(key)
      await warmSearch(params, 1, 3)
    }
    scheduleIdle(() => void warmNext(index + 1))
  }
  scheduleIdle(() => void warmNext(0))
}

let genrePrefetchStarted = false

/**
 * Warms the first three pages of every available category, mirroring
 * prefetchLanguagePages: the Browse category picker and homepage chips
 * then open instantly instead of paying a cold multi-stream search.
 */
export function prefetchGenrePages(): void {
  if (genrePrefetchStarted) return
  genrePrefetchStarted = true
  const ids = getAvailableCategories().map((category) => category.id)
  const warmNext = async (index: number): Promise<void> => {
    const id = ids[index]
    if (id === undefined) return
    const params: BrowsePrefetchParams = { genre: id }
    const key = JSON.stringify({ ...params, pages: 3 })
    if (!warmedSearches.has(key)) {
      warmedSearches.add(key)
      await warmSearch(params, 1, 3)
    }
    scheduleIdle(() => void warmNext(index + 1))
  }
  scheduleIdle(() => void warmNext(0))
}

let sourcePrefetchStarted = false

/**
 * Warms the first three pages of every collection source (LibriVox,
 * Gutenberg, Internet Archive Audio), mirroring prefetchGenrePages: picking
 * a source in Browse then opens instantly instead of paying a cold search.
 * The default 'all' set is already warmed by scheduleIdlePrefetch.
 */
export function prefetchSourcePages(): void {
  if (sourcePrefetchStarted) return
  sourcePrefetchStarted = true
  const sources: BookSource[] = ['librivox', 'gutenberg', 'archive']
  const warmNext = async (index: number): Promise<void> => {
    const source = sources[index]
    if (source === undefined) return
    const params: BrowsePrefetchParams = { source }
    const key = JSON.stringify({ ...params, pages: 3 })
    if (!warmedSearches.has(key)) {
      warmedSearches.add(key)
      await warmSearch(params, 1, 3)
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
    // Route chunks are same-origin and tiny; catalogue warming is the
    // expensive part, so skip it entirely on constrained connections.
    if (constrainedConnection()) return
    prefetchBrowse({}, 3)
    // Homepage LibriVox grid: page 1 powers the grid itself; warming pages
    // 2–3 here makes "View all" and Browse's LibriVox view instant too.
    prefetchBrowse({ source: 'librivox', sort: 'newest' }, 3)
    prefetchLanguagePages()
    prefetchGenrePages()
    prefetchSourcePages()
  }
  scheduleIdle(warm)
}
