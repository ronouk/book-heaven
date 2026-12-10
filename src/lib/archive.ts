import { parseIaLength } from './format'

export type BookSource = 'all' | 'librivox' | 'archive' | 'gutenberg'
export type BookSort = 'popular' | 'newest' | 'title' | 'runtimeAsc' | 'runtimeDesc'
// Language filter values are resolved dynamically (see fetchLanguageOptions):
// ISO codes for languages with enough catalogue books, plus 'all' and 'other'.
export type LanguageCode = string

export const SOURCE_OPTIONS: Array<{ value: BookSource; label: string }> = [
  { value: 'all', label: 'All Sources' },
  { value: 'librivox', label: 'LibriVox' },
  { value: 'archive', label: 'Internet Archive Audio' },
  { value: 'gutenberg', label: 'Project Gutenberg' },
]

export const SORT_OPTIONS: Array<{ value: BookSort; label: string }> = [
  { value: 'popular', label: 'Most Popular' },
  { value: 'newest', label: 'Newest' },
  { value: 'title', label: 'Alphabetical (A–Z)' },
  { value: 'runtimeAsc', label: 'Shortest First' },
  { value: 'runtimeDesc', label: 'Longest First' },
]

// Internet Archive stores language inconsistently ("eng", "en", "English"…),
// so every candidate carries several query forms. The filter list itself is
// derived from live catalogue counts (fetchLanguageOptions): languages with
// at least LANGUAGE_MIN_BOOKS books in our collections get their own entry,
// everything else falls under 'other'. A hand-picked list would drift out of
// date and offer filters that lead to empty pages.
const LANGUAGE_CANDIDATES: Array<{ code: string; label: string; forms: string[] }> = [
  { code: 'en', label: 'English', forms: ['eng', 'en', 'English'] },
  { code: 'es', label: 'Spanish', forms: ['spa', 'es', 'Spanish'] },
  { code: 'fr', label: 'French', forms: ['fre', 'fra', 'fr', 'French'] },
  { code: 'de', label: 'German', forms: ['ger', 'deu', 'de', 'German'] },
  { code: 'ar', label: 'Arabic', forms: ['ara', 'ar', 'Arabic'] },
  { code: 'bn', label: 'Bengali', forms: ['ben', 'bn', 'Bengali'] },
  { code: 'pt', label: 'Portuguese', forms: ['por', 'pt', 'Portuguese'] },
  { code: 'ru', label: 'Russian', forms: ['rus', 'ru', 'Russian'] },
  { code: 'it', label: 'Italian', forms: ['ita', 'it', 'Italian'] },
  { code: 'nl', label: 'Dutch', forms: ['dut', 'nld', 'nl', 'Dutch'] },
  { code: 'sv', label: 'Swedish', forms: ['swe', 'sv', 'Swedish'] },
  { code: 'no', label: 'Norwegian', forms: ['nor', 'nob', 'no', 'Norwegian'] },
  { code: 'da', label: 'Danish', forms: ['dan', 'da', 'Danish'] },
  { code: 'fi', label: 'Finnish', forms: ['fin', 'fi', 'Finnish'] },
  { code: 'pl', label: 'Polish', forms: ['pol', 'pl', 'Polish'] },
  { code: 'cs', label: 'Czech', forms: ['cze', 'ces', 'cs', 'Czech'] },
  { code: 'hu', label: 'Hungarian', forms: ['hun', 'hu', 'Hungarian'] },
  { code: 'el', label: 'Greek', forms: ['gre', 'ell', 'el', 'Greek'] },
  { code: 'he', label: 'Hebrew', forms: ['heb', 'he', 'Hebrew'] },
  { code: 'hi', label: 'Hindi', forms: ['hin', 'hi', 'Hindi'] },
  { code: 'ur', label: 'Urdu', forms: ['urd', 'ur', 'Urdu'] },
  { code: 'fa', label: 'Persian', forms: ['per', 'fas', 'fa', 'Persian'] },
  { code: 'tr', label: 'Turkish', forms: ['tur', 'tr', 'Turkish'] },
  { code: 'id', label: 'Indonesian', forms: ['ind', 'id', 'Indonesian'] },
  { code: 'ms', label: 'Malay', forms: ['may', 'msa', 'ms', 'Malay'] },
  { code: 'vi', label: 'Vietnamese', forms: ['vie', 'vi', 'Vietnamese'] },
  { code: 'th', label: 'Thai', forms: ['tha', 'th', 'Thai'] },
  { code: 'ja', label: 'Japanese', forms: ['jpn', 'ja', 'Japanese'] },
  { code: 'ko', label: 'Korean', forms: ['kor', 'ko', 'Korean'] },
  { code: 'zh', label: 'Chinese', forms: ['chi', 'zho', 'zh', 'Chinese'] },
  { code: 'uk', label: 'Ukrainian', forms: ['ukr', 'uk', 'Ukrainian'] },
  { code: 'ro', label: 'Romanian', forms: ['rum', 'ron', 'ro', 'Romanian'] },
  { code: 'bg', label: 'Bulgarian', forms: ['bul', 'bg', 'Bulgarian'] },
  { code: 'sr', label: 'Serbian', forms: ['srp', 'sr', 'Serbian'] },
  { code: 'hr', label: 'Croatian', forms: ['hrv', 'hr', 'Croatian'] },
  { code: 'sk', label: 'Slovak', forms: ['slo', 'slk', 'sk', 'Slovak'] },
  { code: 'sl', label: 'Slovenian', forms: ['slv', 'sl', 'Slovenian'] },
  { code: 'et', label: 'Estonian', forms: ['est', 'et', 'Estonian'] },
  { code: 'lv', label: 'Latvian', forms: ['lav', 'lv', 'Latvian'] },
  { code: 'lt', label: 'Lithuanian', forms: ['lit', 'lt', 'Lithuanian'] },
  { code: 'la', label: 'Latin', forms: ['lat', 'la', 'Latin'] },
  { code: 'eo', label: 'Esperanto', forms: ['epo', 'eo', 'Esperanto'] },
  { code: 'yi', label: 'Yiddish', forms: ['yid', 'yi', 'Yiddish'] },
  { code: 'ga', label: 'Irish', forms: ['gle', 'ga', 'Irish'] },
  { code: 'cy', label: 'Welsh', forms: ['wel', 'cym', 'cy', 'Welsh'] },
  { code: 'eu', label: 'Basque', forms: ['baq', 'eus', 'eu', 'Basque'] },
  { code: 'ca', label: 'Catalan', forms: ['cat', 'ca', 'Catalan'] },
  { code: 'gl', label: 'Galician', forms: ['glg', 'gl', 'Galician'] },
  { code: 'sq', label: 'Albanian', forms: ['alb', 'sqi', 'sq', 'Albanian'] },
  { code: 'mk', label: 'Macedonian', forms: ['mac', 'mkd', 'mk', 'Macedonian'] },
  { code: 'is', label: 'Icelandic', forms: ['ice', 'isl', 'is', 'Icelandic'] },
]

const LANGUAGE_FORMS: Record<string, string[]> = Object.fromEntries(
  LANGUAGE_CANDIDATES.map((candidate) => [candidate.code, candidate.forms]),
)

const LANGUAGE_LABELS: Record<string, string> = Object.fromEntries(
  LANGUAGE_CANDIDATES.map((candidate) => [candidate.code, candidate.label]),
)

const LANGUAGE_MIN_BOOKS = 100
// Shown until the first live count finishes (or if probing fails entirely).
const FALLBACK_MAIN_LANGUAGES = ['en', 'fr', 'de', 'es', 'ru', 'vi', 'nl', 'it', 'pt']
const LANGUAGE_CACHE_KEY = 'book-heaven:languages:v1'
const LANGUAGE_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000

interface LanguageCache {
  at: number
  codes: string[]
}

function readLanguageCache(): LanguageCache | null {
  try {
    const raw = localStorage.getItem(LANGUAGE_CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as LanguageCache
    return Array.isArray(parsed.codes) ? parsed : null
  } catch {
    return null
  }
}

let mainLanguageCodes: string[] = readLanguageCache()?.codes ?? FALLBACK_MAIN_LANGUAGES

export function getLanguageOptions(): Array<{ value: LanguageCode; label: string }> {
  return [
    { value: 'all', label: 'All Languages' },
    ...mainLanguageCodes.map((code) => ({
      value: code as LanguageCode,
      label: LANGUAGE_LABELS[code] ?? code,
    })),
    { value: 'other', label: 'Other languages' },
  ]
}

/**
 * Rebuilds the main-language list from live IA counts in our collections
 * (languages with >= LANGUAGE_MIN_BOOKS books), cached for 30 days. The
 * count queries use rows=1, so each response is tiny; they run 3-wide in
 * the background and never block browsing — the cached/fallback list is
 * used until they finish.
 */
let languageProbeInFlight: Promise<Array<{ value: LanguageCode; label: string }>> | null = null

export function fetchLanguageOptions(): Promise<Array<{ value: LanguageCode; label: string }>> {
  const cached = readLanguageCache()
  if (cached && Date.now() - cached.at < LANGUAGE_CACHE_TTL_MS) {
    mainLanguageCodes = cached.codes
    return Promise.resolve(getLanguageOptions())
  }
  // Concurrent callers (e.g. a remounted page) share one probe run instead
  // of flooding the catalogue API with duplicate count queries.
  languageProbeInFlight ??= probeLanguageOptions().finally(() => {
    languageProbeInFlight = null
  })
  return languageProbeInFlight
}

async function probeLanguageOptions(): Promise<Array<{ value: LanguageCode; label: string }>> {
  const counts = new Map<string, number>()
  const probeCandidate = async (candidate: (typeof LANGUAGE_CANDIDATES)[number]) => {
    try {
      const params = new URLSearchParams({
        q: `(collection:librivoxaudio OR collection:gutenberg OR collection:audio_bookspoetry) AND mediatype:audio AND format:MP3 AND language:(${candidate.forms.join(' OR ')})`,
        rows: '1',
        output: 'json',
      })
      params.append('fl[]', 'identifier')
      const res = await fetch(`https://archive.org/advancedsearch.php?${params.toString()}`, {
        signal: AbortSignal.timeout(20000),
      })
      if (!res.ok) return
      const data = (await res.json()) as { response?: { numFound?: number } }
      counts.set(candidate.code, data.response?.numFound ?? 0)
    } catch {
      // A failed probe just leaves that language out of this refresh cycle.
    }
  }

  for (let i = 0; i < LANGUAGE_CANDIDATES.length; i += 3) {
    // Yield to any user search in flight; probes are background work.
    await waitForSearchIdle()
    await Promise.all(LANGUAGE_CANDIDATES.slice(i, i + 3).map(probeCandidate))
  }

  const codes = LANGUAGE_CANDIDATES.filter(
    (candidate) => (counts.get(candidate.code) ?? 0) >= LANGUAGE_MIN_BOOKS,
  )
    .sort((a, b) => (counts.get(b.code) ?? 0) - (counts.get(a.code) ?? 0))
    .map((candidate) => candidate.code)

  // Keep the previous list if probing produced nothing usable.
  if (codes.length === 0) return getLanguageOptions()

  mainLanguageCodes = codes
  try {
    localStorage.setItem(LANGUAGE_CACHE_KEY, JSON.stringify({ at: Date.now(), codes }))
  } catch {
    // Storage unavailable; the in-memory list still applies for this session.
  }
  return getLanguageOptions()
}

function languageParts(code: string): string[] {
  if (code === 'all') return []
  if (code === 'other') {
    const mainForms = mainLanguageCodes.flatMap((mainCode) => LANGUAGE_FORMS[mainCode] ?? [])
    return ['language:[* TO *]', `-language:(${mainForms.join(' OR ')})`]
  }
  const forms = LANGUAGE_FORMS[code]
  // Unknown/stale codes (e.g. an old bookmarked URL) behave like 'all'.
  return forms ? [`language:(${forms.join(' OR ')})`] : []
}

// Curated categories are display labels over real IA subjects: "Mystery &
// Thriller" and "Sci-Fi & Fantasy" match no IA subject verbatim (0 hits
// probed live), so each maps to several related subjects OR-ed together.
// The `genre` URL param carries the category id; a display label or a raw
// IA subject (book-detail subject chips) resolves through the same helpers.
export interface BookCategory {
  id: string
  label: string
  subjects: string[]
}

export const BOOK_CATEGORIES: BookCategory[] = [
  { id: 'fiction', label: 'Fiction', subjects: ['Fiction'] },
  {
    id: 'mystery-thriller',
    label: 'Mystery & Thriller',
    subjects: ['Thriller', 'Detective fiction', 'Mystery fiction', 'Crime fiction'],
  },
  {
    id: 'sci-fi-fantasy',
    label: 'Sci-Fi & Fantasy',
    subjects: ['Science fiction', 'Fantasy', 'Fantasy fiction'],
  },
  { id: 'philosophy', label: 'Philosophy', subjects: ['Philosophy'] },
  { id: 'history', label: 'History', subjects: ['History'] },
  { id: 'biography', label: 'Biography', subjects: ['Biography'] },
  { id: 'poetry', label: 'Poetry', subjects: ['Poetry'] },
  { id: 'short-stories', label: 'Short Stories', subjects: ['Short Stories'] },
]

function findCategory(idOrLabel: string): BookCategory | undefined {
  const lowered = idOrLabel.toLowerCase()
  return BOOK_CATEGORIES.find((c) => c.id === idOrLabel || c.label.toLowerCase() === lowered)
}

export function resolveCategorySubjects(genre: string | null | undefined): string[] | null {
  if (!genre) return null
  const category = findCategory(genre)
  if (category) return category.subjects
  const raw = genre.replace(/"/g, '').trim()
  return raw ? [raw] : null
}

export function getCategoryLabel(genre: string): string {
  return findCategory(genre)?.label ?? genre
}

/** Dropdown value for a genre param: the category id, or 'all' for raw-subject params. */
export function categoryIdForGenreParam(genre: string | null): string {
  if (!genre) return 'all'
  return findCategory(genre)?.id ?? 'all'
}

export function categoryIdForSubject(subject: string): string | null {
  const lowered = subject.toLowerCase()
  return BOOK_CATEGORIES.find((c) => c.subjects.some((s) => s.toLowerCase() === lowered))?.id ?? null
}

// Only categories with at least one usable book are offered anywhere, so a
// category can never lead to an empty shelf. Probing reuses searchBooks, so
// it also warms each category's first page for the click that follows.
// Cached 30 days like the language list; the full list shows until the
// first probe completes.
const CATEGORY_CACHE_KEY = 'book-heaven:categories:v1'
const CATEGORY_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000

interface CategoryCache {
  at: number
  ids: string[]
}

function readCategoryCache(): CategoryCache | null {
  try {
    const raw = localStorage.getItem(CATEGORY_CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as CategoryCache
    return Array.isArray(parsed.ids) ? parsed : null
  } catch {
    return null
  }
}

let availableCategoryIds: string[] =
  readCategoryCache()?.ids ?? BOOK_CATEGORIES.map((c) => c.id)

export function getAvailableCategories(): BookCategory[] {
  return BOOK_CATEGORIES.filter((c) => availableCategoryIds.includes(c.id))
}

let categoryProbeInFlight: Promise<BookCategory[]> | null = null

export function fetchAvailableCategories(): Promise<BookCategory[]> {
  const cached = readCategoryCache()
  if (cached && Date.now() - cached.at < CATEGORY_CACHE_TTL_MS) {
    availableCategoryIds = cached.ids
    return Promise.resolve(getAvailableCategories())
  }
  categoryProbeInFlight ??= probeCategories().finally(() => {
    categoryProbeInFlight = null
  })
  return categoryProbeInFlight
}

async function probeCategories(): Promise<BookCategory[]> {
  const usable = new Map<string, boolean>()
  for (let i = 0; i < BOOK_CATEGORIES.length; i += 3) {
    // Background work: yield to any search the user is waiting on.
    await waitForSearchIdle()
    await Promise.all(
      BOOK_CATEGORIES.slice(i, i + 3).map(async (category) => {
        try {
          const result = await searchBooks({ genre: category.id, page: 1, rows: 24 })
          usable.set(category.id, result.books.length > 0)
        } catch {
          // A failed probe keeps the category's previous availability.
        }
      }),
    )
  }
  if (usable.size === 0) return getAvailableCategories()
  const ids = BOOK_CATEGORIES.filter(
    (c) => usable.get(c.id) ?? availableCategoryIds.includes(c.id),
  ).map((c) => c.id)
  if (ids.length === 0) return getAvailableCategories()
  availableCategoryIds = ids
  try {
    localStorage.setItem(CATEGORY_CACHE_KEY, JSON.stringify({ at: Date.now(), ids }))
  } catch {
    // Storage unavailable; the in-memory list still applies for this session.
  }
  return getAvailableCategories()
}

export interface BookSummary {
  identifier: string
  title: string
  author: string
  downloads: number
  year: string | null
  // Publication date as epoch ms (day precision), parsed from IA's date
  // field at summary build time so cross-stream newest merges never
  // re-parse strings during sorting. Null when IA records no usable date.
  publishedAt: number | null
  runtime: string | null
  // Display name (e.g. "German") when IA records one; null when it doesn't.
  language: string | null
  collections: string[]
  subjects: string[]
}

export interface Chapter {
  index: number
  title: string
  fileName: string
  url: string
  durationSeconds: number
}

export interface BookDetail {
  identifier: string
  title: string
  author: string
  narrator: string | null
  year: string | null
  description: string
  subjects: string[]
  language: string | null
  isbn: string | null
  publisher: string | null
  collections: string[]
  downloads: number | null
  server: string
  dir: string
  chapters: Chapter[]
  totalDurationSeconds: number
}

export function coverUrl(identifier: string): string {
  return `https://archive.org/services/img/${encodeURIComponent(identifier)}`
}

export function coverFallbackUrl(identifier: string): string {
  return `https://covers.openlibrary.org/b/ia/${encodeURIComponent(identifier)}-L.jpg`
}

function isUnattributedAuthor(author: string): boolean {
  const lowered = author
    .trim()
    .toLowerCase()
    .replace(/[[\]]/g, '')
  return (
    lowered === '' ||
    lowered === 'n/a' ||
    lowered === 'none' ||
    lowered.includes('unknown') ||
    lowered.includes('various') ||
    lowered.includes('anonymous') ||
    lowered.includes('no author')
  )
}

/**
 * The most-downloaded books in the catalogue (IA `downloads desc` over the
 * same collections as Browse), after the usual usable-book rules and with
 * unattributed authors removed — powers the homepage Book of the Day.
 * Three partitioned 100-row requests, merged by downloads. The resulting
 * pool is persisted for 30 days and served instantly from storage; once a
 * month it refreshes in the background (download rankings move slowly, so
 * a monthly check for new entrants is plenty). The network is only waited
 * on when no list exists yet.
 */
const TOP_DOWNLOADED_CACHE_KEY = 'book-heaven:top-downloaded:v1'
const TOP_DOWNLOADED_TTL_MS = 30 * 24 * 60 * 60 * 1000

interface TopDownloadedCache {
  savedAt: number
  books: BookSummary[]
}

function readTopDownloadedCache(): TopDownloadedCache | null {
  try {
    const raw = localStorage.getItem(TOP_DOWNLOADED_CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as TopDownloadedCache
    if (
      typeof parsed.savedAt !== 'number' ||
      !Array.isArray(parsed.books) ||
      parsed.books.length === 0 ||
      !parsed.books.every(
        (b) => typeof b?.identifier === 'string' && typeof b?.title === 'string' && typeof b?.author === 'string',
      )
    ) {
      return null
    }
    return parsed
  } catch {
    return null
  }
}

function writeTopDownloadedCache(books: BookSummary[]): void {
  try {
    localStorage.setItem(
      TOP_DOWNLOADED_CACHE_KEY,
      JSON.stringify({ savedAt: Date.now(), books } satisfies TopDownloadedCache),
    )
  } catch {
    // Storage unavailable or full; the in-memory cache still applies.
  }
}

let topDownloadedCache: Promise<BookSummary[]> | null = null
let topRefreshInFlight: Promise<BookSummary[]> | null = null

function refreshTopDownloaded(limit: number): Promise<BookSummary[]> {
  topRefreshInFlight ??= (async () => {
    noteSearchStart()
    try {
      // Partitioned like Browse, so each book's source is known from its
      // stream (the IA `collection` field is never fetched — see
      // bookStreamDefs for why).
      const streamDefs: Array<{ parts: string[]; knownCollections: string[] }> = [
        { parts: ['collection:librivoxaudio'], knownCollections: ['librivoxaudio'] },
        {
          parts: ['collection:gutenberg', '-collection:librivoxaudio'],
          knownCollections: ['gutenberg'],
        },
        {
          parts: ['collection:audio_bookspoetry', '-collection:librivoxaudio', '-collection:gutenberg'],
          knownCollections: ['audio_bookspoetry'],
        },
      ]
      const fetchStream = async (def: (typeof streamDefs)[number]): Promise<BookSummary[]> => {
        const params = new URLSearchParams({
          q: [...def.parts, 'mediatype:audio', 'format:MP3'].join(' AND '),
          rows: '100',
          output: 'json',
        })
        for (const field of ['identifier', 'title', 'creator', 'downloads', 'date', 'runtime', 'language', 'subject']) {
          params.append('fl[]', field)
        }
        params.append('sort[]', 'downloads desc')
        const res = await fetch(`https://archive.org/advancedsearch.php?${params.toString()}`, {
          signal: AbortSignal.timeout(20000),
        })
        if (!res.ok) throw new Error(`Archive search failed (${res.status})`)
        const data = (await res.json()) as { response: { docs: IaSearchDoc[] } }
        return data.response.docs.map((doc) => ({
          identifier: doc.identifier,
          title: doc.title ?? 'Untitled',
          author: toStringList(doc.creator).join(', ') || 'Unknown author',
          downloads: doc.downloads ?? 0,
          year: doc.date ? doc.date.slice(0, 4) : null,
          publishedAt: parsePublishedAt(doc.date),
          runtime: doc.runtime?.trim() ? doc.runtime.trim() : null,
          language: formatLanguage(toStringList(doc.language)[0]),
          collections: def.knownCollections,
          subjects: toStringList(doc.subject)
            .flatMap((s) => s.split(';'))
            .map((s) => s.trim())
            .filter(Boolean),
        }))
      }
      const settled = await Promise.allSettled(streamDefs.map(fetchStream))
      const seenIds = new Set<string>()
      const summaries = settled
        .flatMap((result) => (result.status === 'fulfilled' ? result.value : []))
        .filter((b) => {
          if (seenIds.has(b.identifier)) return false
          seenIds.add(b.identifier)
          return true
        })
        .sort((a, b) => b.downloads - a.downloads)
      if (summaries.length === 0) throw new Error('Archive search failed')
      const usable = summaries.filter(
        (b) =>
          !isUnattributedAuthor(b.author) &&
          b.subjects.length > 0 &&
          (parseSearchRuntime(b.runtime) === 0 || parseSearchRuntime(b.runtime) >= 600),
      )
      // Verify in download order and stop once the pool is full: verifying
      // all ~250 usable books first cost seconds of metadata fetches for
      // books that never make the top 100.
      const verified: BookSummary[] = []
      for (let i = 0; i < usable.length && verified.length < limit; i += 48) {
        verified.push(...(await verifyDurations(usable.slice(i, i + 48))))
      }
      const books = verified.slice(0, limit)
      writeTopDownloadedCache(books)
      return books
    } finally {
      noteSearchEnd()
    }
  })().finally(() => {
    topRefreshInFlight = null
  })
  return topRefreshInFlight
}

export function fetchTopDownloadedBooks(limit = 100): Promise<BookSummary[]> {
  topDownloadedCache ??= (async () => {
    const cached = readTopDownloadedCache()
    if (cached && cached.books.length > 0) {
      if (Date.now() - cached.savedAt >= TOP_DOWNLOADED_TTL_MS) {
        // Monthly refresh, off the critical path: the stored list keeps
        // serving instantly while the new one is fetched at idle time.
        const runRefresh = () => {
          void refreshTopDownloaded(limit)
            .then((fresh) => {
              topDownloadedCache = Promise.resolve(fresh)
            })
            .catch(() => {})
        }
        const idleCallback = window.requestIdleCallback?.bind(window)
        if (idleCallback) {
          idleCallback(runRefresh, { timeout: 5000 })
        } else {
          window.setTimeout(runRefresh, 2000)
        }
      }
      return cached.books
    }
    return refreshTopDownloaded(limit)
  })()
  // A failed fetch must not poison the cache for later attempts.
  topDownloadedCache.catch(() => {
    topDownloadedCache = null
  })
  return topDownloadedCache.then((books) => books.slice(0, limit))
}

/**
 * Tiny concurrency limiter. Open Library 429-throttles bursts, and a fetch
 * timeout starts ticking while the request still waits for a browser
 * connection slot — so lookups must only issue (and start their timeout)
 * when a slot is actually free.
 */
function createLimiter(limit: number) {
  let active = 0
  const waiters: Array<() => void> = []
  return async function runLimited<T>(task: () => Promise<T>): Promise<T> {
    if (active >= limit) {
      // The finishing task hands its slot directly to the woken waiter.
      await new Promise<void>((resolve) => waiters.push(resolve))
    } else {
      active++
    }
    try {
      return await task()
    } finally {
      const next = waiters.shift()
      if (next) next()
      else active--
    }
  }
}

const runOpenLibraryLimited = createLimiter(3)
// 6 matches the browser's per-host connection cap, so duration verification
// rounds don't serialize on the limiter itself.
const runMetadataLimited = createLimiter(6)

// Circuit breaker: Open Library is best-effort enrichment and must never
// block search. After 3 consecutive failures (timeout/429/network) all
// lookups are skipped for a minute instead of burning seconds each.
let olConsecutiveFailures = 0
let olDownUntil = 0
function olCircuitOpen(): boolean {
  return Date.now() < olDownUntil
}
function noteOlFailure() {
  olConsecutiveFailures++
  if (olConsecutiveFailures >= 3) {
    olDownUntil = Date.now() + 60000
    olConsecutiveFailures = 0
  }
}
function noteOlSuccess() {
  olConsecutiveFailures = 0
}

const openLibraryCoverCache = new Map<string, Promise<string | null>>()

/**
 * Last-resort cover lookup: Open Library search by title+author returns a
 * cover_i (any-edition cover), which covers most LibriVox items that have
 * no Archive.org thumbnail and no Open Library IA-id cover — no ISBN needed.
 */
export function fetchOpenLibraryCover(title: string, author: string): Promise<string | null> {
  const key = `${title.trim().toLowerCase()}|${author.trim().toLowerCase()}`
  const cached = openLibraryCoverCache.get(key)
  if (cached) return cached
  if (olCircuitOpen()) return Promise.resolve(null)
  let failed = false
  const promise = (async () => {
    try {
      const params = new URLSearchParams({ title, author, fields: 'cover_i', limit: '5' })
      const res = await runOpenLibraryLimited(() =>
        fetch(`https://openlibrary.org/search.json?${params.toString()}`, {
          signal: AbortSignal.timeout(3000),
        }),
      )
      if (!res.ok) {
        failed = true
        noteOlFailure()
        return null
      }
      noteOlSuccess()
      const data = (await res.json()) as { docs?: Array<{ cover_i?: number }> }
      const doc = (data.docs ?? []).find((d) => typeof d.cover_i === 'number' && d.cover_i > 0)
      return doc?.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg` : null
    } catch {
      failed = true
      noteOlFailure()
      return null
    }
  })()
  openLibraryCoverCache.set(key, promise)
  // A throttled/timed-out lookup must not poison this title for the session.
  void promise.then(() => {
    if (failed) openLibraryCoverCache.delete(key)
  })
  return promise
}

const TITLE_STOPWORDS = new Set(['the', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'with', 'by', 'at', 'from', 'part'])

function significantTitleTokens(title: string): string[] {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t && !TITLE_STOPWORDS.has(t) && !/^\d+$/.test(t))
}

const openLibraryAuthorCache = new Map<string, Promise<string | null>>()

/**
 * Author fallback for items uploaded without a creator (e.g. HTML5-uploader
 * audiobooks named "Harry Potter 1-7"). The author is only trusted when an
 * Open Library doc title clearly matches the item title, so random uploads
 * whose titles match no real book stay excluded.
 */
export function fetchOpenLibraryAuthor(title: string): Promise<string | null> {
  const tokens = significantTitleTokens(title)
  if (tokens.length === 0) return Promise.resolve(null)
  const key = tokens.join(' ')
  const cached = openLibraryAuthorCache.get(key)
  if (cached) return cached
  if (olCircuitOpen()) return Promise.resolve(null)
  let failed = false
  const attempt = async (): Promise<string | null> => {
    try {
      const params = new URLSearchParams({ title: key, fields: 'title,author_name', limit: '5' })
      const res = await runOpenLibraryLimited(() =>
        fetch(`https://openlibrary.org/search.json?${params.toString()}`, {
          signal: AbortSignal.timeout(3000),
        }),
      )
      if (!res.ok) {
        failed = true
        noteOlFailure()
        return null
      }
      noteOlSuccess()
      const data = (await res.json()) as { docs?: Array<{ title?: string; author_name?: string[] }> }
      const itemTokens = new Set(tokens)
      for (const doc of data.docs ?? []) {
        const author = doc.author_name?.[0]?.trim()
        if (!author || !doc.title) continue
        const docTokens = new Set(significantTitleTokens(doc.title))
        if (docTokens.size === 0) continue
        const subset = [...itemTokens].every((t) => docTokens.has(t)) || [...docTokens].every((t) => itemTokens.has(t))
        const intersection = [...itemTokens].filter((t) => docTokens.has(t)).length
        const jaccard = intersection / new Set([...itemTokens, ...docTokens]).size
        if (subset || jaccard >= 0.5) return author
      }
      return null
    } catch {
      failed = true
      noteOlFailure()
      return null
    }
  }
  const promise = attempt()
  openLibraryAuthorCache.set(key, promise)
  void promise.then(() => {
    if (failed) openLibraryAuthorCache.delete(key)
  })
  return promise
}

// Book sources, partitioned so each item matches exactly one stream (the
// partition order mirrors sourceLabel's priority: LibriVox > Gutenberg >
// Internet Archive). A doc's source is then known from its stream, which
// lets search skip IA's `collection` field entirely: that field carries
// every user "fav-*" list (up to 2,029 entries per item — 400KB per 48-row
// page vs 13KB without it, and up to 23s cold; probed live).

export function sourceLabel(book: Pick<BookSummary, 'collections'>): string {
  if (book.collections.includes('librivoxaudio')) return 'LibriVox'
  if (book.collections.includes('gutenberg')) return 'Project Gutenberg'
  return 'Internet Archive'
}

interface SearchParams {
  query?: string
  genre?: string | null
  source?: BookSource
  language?: LanguageCode
  sort?: BookSort
  page?: number
  rows?: number
  signal?: AbortSignal
}

interface IaSearchDoc {
  identifier: string
  title?: string
  creator?: string | string[]
  downloads?: number
  date?: string
  runtime?: string
  language?: string | string[]
  subject?: string | string[]
}

function toStringList(value: string | string[] | undefined): string[] {
  if (!value) return []
  return (Array.isArray(value) ? value : [value]).map((v) => v.trim()).filter(Boolean)
}

// IA stores language as codes ("eng", "spa"…) or names; display the name when known.
const LANGUAGE_NAMES: Record<string, string> = Object.fromEntries([
  ...LANGUAGE_CANDIDATES.flatMap((candidate) => [
    [candidate.code, candidate.label],
    ...candidate.forms.map((form) => [form.toLowerCase(), candidate.label] as const),
  ]),
  // IA codes for multi-language / undetermined items, common in the wild.
  ['mul', 'Multiple'],
  ['und', 'Unknown'],
])

/**
 * IA search runtimes appear as "1:12:14", "16:31.09" (hours + decimal
 * minutes), or "54:07" (minutes:seconds); missing means unknown (0).
 * Probed live against known titles (Dracula 16:31.09 ≈ 16.5h, etc.).
 */
function parseSearchRuntime(value: string | null | undefined): number {
  if (!value) return 0
  const parts = value.trim().split(':')
  if (parts.length === 2) {
    const first = Number.parseFloat(parts[0]) || 0
    const second = Number.parseFloat(parts[1]) || 0
    return parts[1].includes('.') ? first * 3600 + second * 60 : first * 60 + second
  }
  return parseIaLength(value)
}

/**
 * IA dates arrive as "2020-01-15", "2020", or with "??" placeholders;
 * normalize to epoch ms at day precision (missing parts default to Jan 1)
 * so newest merges compare numbers, not strings. Null when unparseable.
 */
function parsePublishedAt(value: string | null | undefined): number | null {
  if (!value) return null
  const match = /^(\d{4})(?:-(\d{1,2}))?(?:-(\d{1,2}))?/.exec(value.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = match[2] ? Math.min(12, Math.max(1, Number(match[2]))) : 1
  const day = match[3] ? Math.min(31, Math.max(1, Number(match[3]))) : 1
  return Date.UTC(year, month - 1, day)
}

function formatLanguage(value: string | undefined): string | null {
  const trimmed = value?.trim()
  if (!trimmed) return null
  return LANGUAGE_NAMES[trimmed.toLowerCase()] ?? trimmed
}

function escapeSolrText(text: string): string {
  return text.replace(/["\\/+&|!(){}[\]^~*?:-]/g, ' ').replace(/\s+/g, ' ').trim()
}

const durationCache = new Map<string, Promise<number | null>>()

/**
 * Single-shot total runtime from chapter files, for verifying items whose
 * search-index runtime is missing. Deliberately NOT fetchBook: its 3x20s
 * retries would block a whole search page on one stalled item. Returns null
 * when unknown (timeout/error), in which case the item is kept.
 */
function fetchTotalDuration(identifier: string): Promise<number | null> {
  const cached = durationCache.get(identifier)
  if (cached) return cached
  const promise = (async () => {
    try {
      const res = await runMetadataLimited(() =>
        fetch(`https://archive.org/metadata/${encodeURIComponent(identifier)}`, {
          signal: AbortSignal.timeout(8000),
        }),
      )
      if (!res.ok) return null
      const data = (await res.json()) as IaMetadata
      if (!data.server || !data.dir) return null
      return normalizeChapters(data.files ?? [], data.server, data.dir).reduce(
        (sum, c) => sum + c.durationSeconds,
        0,
      )
    } catch {
      return null
    }
  })()
  durationCache.set(identifier, promise)
  void promise.then((total) => {
    if (total === null) durationCache.delete(identifier)
  })
  return promise
}

async function verifyDurations(books: BookSummary[]): Promise<BookSummary[]> {
  const verified = await Promise.all(
    books.map(async (b): Promise<BookSummary | null> => {
      if (parseSearchRuntime(b.runtime) > 0) return b
      const total = await fetchTotalDuration(b.identifier)
      return total === null || total >= 600 ? b : null
    }),
  )
  return verified.filter((b): b is BookSummary => b !== null)
}

export interface SearchResultPage {
  books: BookSummary[]
  total: number
  hasMore: boolean
}

interface SearchStream {
  parts: string[]
  rawRows: number
  olLookupCap: number
  kind: 'book' | 'rescue'
  knownCollections: string[]
  nextRawPage: number
  numFound: number
  exhausted: boolean
  inFlight: Promise<void> | null
}

interface SearchSession {
  sig: string
  queue: BookSummary[]
  seen: Set<string>
  pages: Map<number, SearchResultPage>
  streams: SearchStream[]
  chain: Promise<unknown>
}

// Per-filter-set sessions (bounded LRU): successive pages of one filter set
// drain a shared queue refilled from IA raw pages, so every page returns a
// full `rows` of usable books instead of however many survive post-filtering
// (a raw page of 24 often yields only 2-4 usable books on text searches).
// Several filter sets stay cached at once: the homepage runs two searches and
// Browse reuses the trending one, so a single-slot cache made every
// alternation restart cold. The cap also covers the ~11 language filter sets
// warmed at idle (see prefetchLanguagePages) — a smaller cap evicted warmed
// languages before the user ever picked one.
// Background work (language probes, idle warming) must never compete with a
// user's own search for the browser's per-host connection slots — measured
// contention inflated search round trips ~1.4s to ~2.3s. Track in-flight
// catalogue fetches; background callers wait for a 300ms quiet gap, which
// also bridges the brief pauses between a search's sequential fill rounds.
let inFlightSearches = 0
let searchQuietTimer: number | null = null
const searchQuietWaiters = new Set<() => void>()

function noteSearchStart(): void {
  inFlightSearches++
  if (searchQuietTimer !== null) {
    window.clearTimeout(searchQuietTimer)
    searchQuietTimer = null
  }
}

function noteSearchEnd(): void {
  inFlightSearches--
  if (inFlightSearches > 0) return
  searchQuietTimer = window.setTimeout(() => {
    searchQuietTimer = null
    for (const resolve of searchQuietWaiters) resolve()
    searchQuietWaiters.clear()
  }, 300)
}

/** Resolves once no catalogue search has been in flight for 300ms. */
export function waitForSearchIdle(): Promise<void> {
  if (inFlightSearches === 0 && searchQuietTimer === null) return Promise.resolve()
  return new Promise((resolve) => {
    searchQuietWaiters.add(resolve)
  })
}

const sessions = new Map<string, SearchSession>()
const MAX_SESSIONS = 16

// Runtime-sort pools (pre-direction-sort, post-filter) are shared across
// both directions and all pages of one filter set; cache the in-flight
// promise per fetch size so switching direction or paging never refetches
// the 200-row IA pool.
const runtimePools = new Map<string, Promise<BookSummary[]>>()
const MAX_RUNTIME_POOLS = 8

const RAW_ROWS = 48

export async function searchBooks({
  query = '',
  genre = null,
  source = 'all',
  language = 'all',
  sort = 'popular',
  page = 1,
  rows = 24,
  signal,
}: SearchParams): Promise<SearchResultPage> {
  // Books only: format:MP3 excludes audioless items, and browsing is
  // restricted to curated book collections so podcasts, sermons, music, and
  // random voice recordings never appear as "books". The one exception is an
  // explicit text search: creatorless uploads outside those collections
  // (e.g. "Harry Potter 1-7" in opensource_audio) may surface, but only if
  // Open Library confirms a matching book/author.
  // The book pool and the rescue pool are queried separately: mixing
  // opensource_audio into one downloads-sorted query floods page 1 with
  // creatorless uploads (measured 46/48 rows on "harry potter"), burying
  // the actual books and costing an Open Library call per junk item.
  // No creator/subject existence ranges here: measured live, they make IA's
  // Solr ~10x slower (9-15s vs ~1s); presence is enforced by the post-filter.
  const cleaned = escapeSolrText(query)
  const hasQuery = cleaned.length > 0
  const withCommon = (collections: string[]): string[] => {
    const parts = ['mediatype:audio', 'format:MP3', ...collections]
    parts.push(...languageParts(language))
    if (genre) {
      const subjects = resolveCategorySubjects(genre)
      if (subjects?.length === 1) {
        parts.push(`subject:("${subjects[0].replace(/"/g, '')}")`)
      } else if (subjects && subjects.length > 1) {
        parts.push(`(${subjects.map((s) => `subject:("${s.replace(/"/g, '')}")`).join(' OR ')})`)
      }
    }
    if (cleaned) parts.push(`(${cleaned})`)
    return parts
  }
  const bookStreamDefs = (): Array<{ collections: string[]; knownCollections: string[] }> => {
    if (source === 'librivox')
      return [{ collections: ['collection:librivoxaudio'], knownCollections: ['librivoxaudio'] }]
    if (source === 'gutenberg')
      return [{ collections: ['collection:gutenberg'], knownCollections: ['gutenberg'] }]
    if (source === 'archive')
      return [
        {
          collections: ['collection:audio_bookspoetry', '-collection:librivoxaudio'],
          knownCollections: ['audio_bookspoetry'],
        },
      ]
    return [
      { collections: ['collection:librivoxaudio'], knownCollections: ['librivoxaudio'] },
      {
        collections: ['collection:gutenberg', '-collection:librivoxaudio'],
        knownCollections: ['gutenberg'],
      },
      {
        collections: [
          'collection:audio_bookspoetry',
          '-collection:librivoxaudio',
          '-collection:gutenberg',
        ],
        knownCollections: ['audio_bookspoetry'],
      },
    ]
  }

  const sortMap: Record<Exclude<BookSort, 'runtimeAsc' | 'runtimeDesc'>, string> = {
    popular: 'downloads desc',
    newest: 'date desc',
    title: 'title asc',
  }

  const fetchRawPage = async (
    parts: string[],
    rawPage: number,
    rawRows: number,
    sortSpec: string,
  ): Promise<{ docs: IaSearchDoc[]; numFound: number }> => {
    noteSearchStart()
    try {
      const params = new URLSearchParams({
        q: parts.join(' AND '),
        page: String(rawPage),
        rows: String(rawRows),
        output: 'json',
      })
      for (const field of ['identifier', 'title', 'creator', 'downloads', 'date', 'runtime', 'language', 'subject']) {
        params.append('fl[]', field)
      }
      params.append('sort[]', sortSpec)
      const timeoutSignal = AbortSignal.timeout(20000)
      const fetchSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal
      const res = await fetch(`https://archive.org/advancedsearch.php?${params.toString()}`, { signal: fetchSignal })
      if (!res.ok) throw new Error(`Archive search failed (${res.status})`)
      const data = (await res.json()) as { response: { numFound: number; docs: IaSearchDoc[] } }
      return { docs: data.response.docs, numFound: data.response.numFound }
    } finally {
      noteSearchEnd()
    }
  }

  const toSummaries = (docs: IaSearchDoc[]): BookSummary[] =>
    docs.map((doc) => ({
      identifier: doc.identifier,
      title: doc.title ?? 'Untitled',
      author: toStringList(doc.creator).join(', ') || 'Unknown author',
      downloads: doc.downloads ?? 0,
      year: doc.date ? doc.date.slice(0, 4) : null,
      publishedAt: parsePublishedAt(doc.date),
      runtime: doc.runtime?.trim() ? doc.runtime.trim() : null,
      language: formatLanguage(toStringList(doc.language)[0]),
      // Set from the query stream that produced the doc (see bookStreamDefs);
      // IA's own collection field is never fetched — see the note there.
      collections: [],
      subjects: toStringList(doc.subject).flatMap((s) => s.split(';')).map((s) => s.trim()).filter(Boolean),
    }))

  // Belt-and-braces alongside the query filters: never list a book with no
  // author or no category. Items outside the curated book collections are
  // dropped unless they are creatorless uploads Open Library confirms.
  const validateSummaries = async (
    list: BookSummary[],
    maxOlLookups: number,
    inBookCollection: boolean,
  ): Promise<BookSummary[]> => {
    let olLookups = 0
    const validated = await Promise.all(
      list.map(async (b): Promise<BookSummary | null> => {
        if (!inBookCollection) {
          if (b.author !== 'Unknown author' || /\b(ost|soundtrack)\b/i.test(b.title)) return null
          // Rescue batches cap lookups: the pool is mostly junk, and each
          // lookup is a rate-limited Open Library round trip.
          if (++olLookups > maxOlLookups) return null
          const author = await fetchOpenLibraryAuthor(b.title)
          return author ? { ...b, author } : null
        }
        if (b.author === 'Unknown author') {
          // Same lookup budget as the rescue branch: callers that pass a cap
          // (e.g. runtime-sort pools) skip author rescue entirely instead of
          // paying a rate-limited Open Library round trip per item.
          if (++olLookups > maxOlLookups) return b
          const author = await fetchOpenLibraryAuthor(b.title)
          if (author) return { ...b, author }
        }
        return b
      }),
    )
    return validated.filter((b): b is BookSummary => b !== null)
  }

  // A book cannot be under 10 minutes. Items whose index runtime is missing
  // (0) pass here and are verified against their chapter files afterwards.
  const applyUsableRules = (list: BookSummary[]): BookSummary[] =>
    list.filter(
      (b) =>
        b.author !== 'Unknown author' &&
        b.subjects.length > 0 &&
        (parseSearchRuntime(b.runtime) === 0 || parseSearchRuntime(b.runtime) >= 600),
    )

  const fetchUsableBatch = async (
    parts: string[],
    rawPage: number,
    rawRows: number,
    sortSpec: string,
    maxOlLookups: number,
    inBookCollection: boolean,
  ): Promise<{ books: BookSummary[]; numFound: number; rawCount: number }> => {
    const raw = await fetchRawPage(parts, rawPage, rawRows, sortSpec)
    const usable = applyUsableRules(
      await validateSummaries(toSummaries(raw.docs), maxOlLookups, inBookCollection),
    )
    // Duration verification deliberately not here: batch surplus sits in the
    // session queue untouched, so only the page actually being returned is
    // verified (see run()), instead of every fetched row.
    return { books: usable, numFound: raw.numFound, rawCount: raw.docs.length }
  }

  // IA rejects runtime sorts ([UNSUPPORTED_SORT], probed live), so runtime
  // sorts fetch one large popular pool and sort/slice it client-side.
  // The pool is book collections only: rescuing opensource uploads here
  // would cost an Open Library call per creatorless item in a 200-row pool.
  const runtimeSort = sort === 'runtimeAsc' || sort === 'runtimeDesc'
  if (runtimeSort) {
    const fetchRows = Math.max(200, page * rows)
    const poolKey = JSON.stringify({ query: cleaned, genre, source, language, fetchRows })
    let poolPromise = runtimePools.get(poolKey)
    if (!poolPromise) {
      poolPromise = (async () => {
        const pools = await Promise.all(
          bookStreamDefs().map(async (def) => {
            const raw = await fetchRawPage(withCommon(def.collections), 1, fetchRows, sortMap.popular)
            // Lookup cap 0: no Open Library author rescue in runtime-sorted
            // pools (unknown-author items still appear in normal browse).
            const validated = await validateSummaries(toSummaries(raw.docs), 0, true)
            return validated.map((b) => ({ ...b, collections: def.knownCollections }))
          }),
        )
        const seenIds = new Set<string>()
        const merged = pools.flat().filter((b) => {
          if (seenIds.has(b.identifier)) return false
          seenIds.add(b.identifier)
          return true
        })
        return applyUsableRules(merged)
      })()
      runtimePools.set(poolKey, poolPromise)
      if (runtimePools.size > MAX_RUNTIME_POOLS) {
        const oldest = runtimePools.keys().next().value
        if (oldest !== undefined && oldest !== poolKey) runtimePools.delete(oldest)
      }
      // A failed pool fetch must not poison the cache for later attempts.
      poolPromise.catch(() => runtimePools.delete(poolKey))
    }
    const pool = await poolPromise
    const sortedPool = [...pool].sort((a, b) => {
      const ra = parseSearchRuntime(a.runtime)
      const rb = parseSearchRuntime(b.runtime)
      if (ra === 0 || rb === 0) return ra === rb ? b.downloads - a.downloads : ra === 0 ? 1 : -1
      const diff = ra - rb
      return (sort === 'runtimeAsc' ? diff : -diff) || b.downloads - a.downloads
    })
    // Verify durations lazily in sorted order, stopping once the requested
    // pages are filled: unknown-runtime items sort last, and some pools
    // (Gutenberg/poetry) have almost no index runtimes, so verifying the
    // whole pool first blocked rendering for tens of seconds. The
    // unexamined tail is counted in the total only as a hasMore estimate.
    const kept: BookSummary[] = []
    let examined = 0
    for (let i = 0; i < sortedPool.length; i += 48) {
      kept.push(...(await verifyDurations(sortedPool.slice(i, i + 48))))
      examined = i + 48
      if (kept.length >= page * rows) break
    }
    const total = kept.length + (sortedPool.length - Math.min(examined, sortedPool.length))
    return {
      total,
      books: kept.slice((page - 1) * rows, page * rows),
      hasMore: page * rows < total,
    }
  }

  // Fall back to popular for stale URLs carrying a removed sort value.
  const sortSpec = sortMap[sort] ?? sortMap.popular
  const streams: SearchStream[] = bookStreamDefs().map((def) => ({
    parts: withCommon(def.collections),
    rawRows: RAW_ROWS,
    // No OL author rescue in curated book collections: measured ~0.5s of junk
    // lookups per homepage load for creatorless fan uploads in the
    // gutenberg/poetry partitions. Creatorless items are dropped by
    // applyUsableRules instead; the text-search rescue stream below keeps
    // its capped lookups for uploads like "Harry Potter 1-7".
    olLookupCap: 0,
    kind: 'book',
    knownCollections: def.knownCollections,
    nextRawPage: 1,
    numFound: 0,
    exhausted: false,
    inFlight: null,
  }))
  if (hasQuery && (source === 'all' || source === 'archive')) {
    streams.push({
      parts: withCommon([
        'collection:opensource_audio',
        '-collection:librivoxaudio',
        '-collection:gutenberg',
        '-collection:audio_bookspoetry',
      ]),
      // Smaller batches + lookup cap: this pool is mostly junk by design
      // (only OL-confirmed full books survive), so buy less of it per page.
      rawRows: 24,
      olLookupCap: 6,
      kind: 'rescue',
      knownCollections: [],
      nextRawPage: 1,
      numFound: 0,
      exhausted: false,
      inFlight: null,
    })
  }
  const sig = JSON.stringify({ query: cleaned, genre, source, language, sort, rows })
  let session = sessions.get(sig)
  if (!session) {
    session = { sig, queue: [], seen: new Set(), pages: new Map(), streams, chain: Promise.resolve() }
    sessions.set(sig, session)
    if (sessions.size > MAX_SESSIONS) {
      const oldest = sessions.keys().next().value
      if (oldest !== undefined && oldest !== sig) sessions.delete(oldest)
    }
  } else {
    // Refresh recency so frequently used filter sets survive eviction.
    sessions.delete(sig)
    sessions.set(sig, session)
  }
  // Serialize calls per session: concurrent page requests (StrictMode
  // remounts, fast scrolling) must not both drain the queue.
  const run = async (): Promise<SearchResultPage> => {
    const cached = session.pages.get(page)
    if (cached) return cached
    // Merge streams in the requested order: IA sorts each stream itself,
    // but batches land in completion order, so re-sorting the shared queue
    // by the sort key (downloads as tie-break) is what makes page order
    // global across streams. Undated items sort last under newest.
    const bySort = (a: BookSummary, b: BookSummary) => {
      if (sort === 'newest') {
        if (a.publishedAt !== b.publishedAt) {
          if (a.publishedAt === null) return 1
          if (b.publishedAt === null) return -1
          return b.publishedAt - a.publishedAt
        }
      } else if (sort === 'title') {
        const ta = a.title.trim().toLowerCase()
        const tb = b.title.trim().toLowerCase()
        if (ta !== tb) return ta < tb ? -1 : 1
      }
      return b.downloads - a.downloads
    }
    // Single-flight per stream: a round can resolve while a slow stream is
    // still in flight (its books then land in the queue for the next page),
    // and joining that same promise prevents a second fetch of the same raw
    // page.
    const fetchStream = (stream: SearchStream): Promise<void> => {
      if (stream.inFlight) return stream.inFlight
      stream.inFlight = (async () => {
        const batch = await fetchUsableBatch(
          stream.parts,
          stream.nextRawPage,
          stream.rawRows,
          sortSpec,
          stream.olLookupCap,
          stream.kind === 'book',
        )
        stream.numFound = batch.numFound
        if (batch.rawCount < stream.rawRows || stream.nextRawPage * stream.rawRows >= batch.numFound) {
          stream.exhausted = true
        }
        stream.nextRawPage += 1
        for (const b of batch.books) {
          if (session.seen.has(b.identifier)) continue
          session.seen.add(b.identifier)
          session.queue.push({ ...b, collections: stream.knownCollections })
        }
        session.queue.sort(bySort)
      })().finally(() => {
        stream.inFlight = null
      })
      return stream.inFlight
    }
    const bookStreams = session.streams.filter((s) => s.kind === 'book')
    const rescueStream = session.streams.find((s) => s.kind === 'rescue')
    // Per-call fetch budget, so one page never waits on batch after batch:
    // book streams first (one parallel round buys a raw page from each),
    // at most one rescue batch (slow, thin yield), then more book rounds
    // only if still short.
    let bookRounds = 0
    let rescueFetched = false
    // A round resolves as soon as the queue holds a full page — IA stream
    // latencies vary wildly (1s vs 7s measured), so waiting for the slowest
    // stream stalls every page on it. Streams still in flight keep fetching
    // (single-flight) and their books join the queue for later pages. If
    // every stream failed and nothing is queued, surface the error as before.
    const fetchBookRound = async () => {
      const active = bookStreams.filter((s) => !s.exhausted)
      bookRounds++
      if (active.length === 0) return
      // The queue is sort-ordered across streams, so an early finish must
      // still wait for the downloads-heavy partitions (LibriVox/Gutenberg) —
      // otherwise whichever stream answers first (often the poetry pool's
      // community uploads) becomes the whole page. The poetry partition may
      // lag; its books then join later pages.
      const priority = active.filter((s) => !s.knownCollections.includes('audio_bookspoetry'))
      const settledStreams = new Set<SearchStream>()
      let succeeded = 0
      await new Promise<void>((resolveRound) => {
        let finished = false
        const finish = () => {
          if (finished) return
          finished = true
          resolveRound()
        }
        const maybeFinish = () => {
          if (settledStreams.size === active.length) return finish()
          if (session.queue.length >= rows && priority.every((s) => settledStreams.has(s))) finish()
        }
        for (const stream of active) {
          fetchStream(stream).then(
            () => {
              succeeded++
              settledStreams.add(stream)
              maybeFinish()
            },
            () => {
              settledStreams.add(stream)
              maybeFinish()
            },
          )
        }
      })
      if (succeeded === 0 && session.queue.length === 0) {
        // Preserve AbortError naming: callers ignore aborts, and a generic
        // Error would surface as a spurious failure after unmounts.
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
        throw new Error('Archive search failed')
      }
    }
    // Fill, then duration-verify just the page being returned; verified-out
    // short items can shrink the page, so loop back to refill. The length
    // guard terminates the loop when fetches stop adding (budget/exhaustion).
    for (let attempt = 0; attempt < 5; attempt++) {
      const lengthBefore = session.queue.length
      while (session.queue.length < rows) {
        if (bookStreams.some((s) => !s.exhausted) && bookRounds < 2) {
          await fetchBookRound()
        } else if (
          rescueStream &&
          !rescueStream.exhausted &&
          !rescueFetched &&
          session.queue.length < Math.ceil(rows / 2)
        ) {
          try {
            await fetchStream(rescueStream)
          } catch {
            // A failed rescue batch must not sink a page the book streams
            // already filled; the book rounds below still run.
            if (session.queue.length === 0) {
              if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
              throw new Error('Archive search failed')
            }
          }
          rescueFetched = true
        } else if (bookStreams.some((s) => !s.exhausted) && bookRounds < 3) {
          await fetchBookRound()
        } else {
          break
        }
      }
      // Snapshot the prefix by id: streams still in flight from an
      // early-resolved round may push into the queue during verification,
      // and those late books must survive the rebuild (after the page).
      const prefixIds = new Set(session.queue.slice(0, rows).map((b) => b.identifier))
      const verifiedPrefix = await verifyDurations(session.queue.slice(0, rows))
      session.queue = [
        ...verifiedPrefix,
        ...session.queue.filter((b) => !prefixIds.has(b.identifier)),
      ]
      if (session.queue.length >= rows) break
      if (session.queue.length === lengthBefore) break
    }
    const books = session.queue.splice(0, rows)
    // Book pool exhausted and this page came back empty: the rescue tail is
    // dry (sorted by downloads, later batches only get junkier). Report the
    // end instead of letting the UI fetch empty page after empty page.
    const dryPage =
      books.length === 0 &&
      session.queue.length === 0 &&
      bookStreams.every((s) => s.exhausted)
    const result: SearchResultPage = {
      books,
      total: session.streams.reduce((sum, s) => sum + s.numFound, 0),
      hasMore:
        !dryPage && (session.queue.length > 0 || session.streams.some((s) => !s.exhausted)),
    }
    session.pages.set(page, result)
    return result
  }
  const pending = session.chain.then(run, run)
  session.chain = pending.catch(() => undefined)
  return pending
}

interface IaFile {
  name: string
  format?: string
  title?: string
  track?: string
  length?: string
  source?: string
  size?: string
}

interface IaMetadata {
  server?: string
  dir?: string
  downloads?: number
  metadata?: {
    title?: string
    creator?: string | string[]
    description?: string | string[]
    date?: string
    year?: string
    language?: string
    subject?: string | string[]
    isbn?: string | string[]
    publisher?: string | string[]
    collection?: string | string[]
  }
  files?: IaFile[]
}

const metadataCache = new Map<string, Promise<BookDetail>>()

function stripHtml(html: string): string {
  const decoded = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div)>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
  return decoded.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()
}

function fileQualityRank(file: IaFile): number {
  const format = (file.format ?? '').toLowerCase()
  if (format.includes('vbr')) return 4
  if (format.includes('128')) return 3
  if (format.includes('mp3')) return 2
  return 1
}

function prettifyFileName(name: string): string {
  return name
    .replace(/\.mp3$/i, '')
    .replace(/(_\d+k(bps|kb)?)+$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim()
}

function normalizeChapters(files: IaFile[], server: string, dir: string): Chapter[] {
  const audio = files.filter((f) => /\.mp3$/i.test(f.name) && (f.format ?? '').toLowerCase().includes('mp3'))
  const groups = new Map<string, IaFile[]>()
  for (const file of audio) {
    const key = (file.title?.trim() || prettifyFileName(file.name)).toLowerCase()
    const group = groups.get(key) ?? []
    group.push(file)
    groups.set(key, group)
  }

  const picked = [...groups.values()].map((group) => {
    const best = group.sort((a, b) => fileQualityRank(b) - fileQualityRank(a))[0]
    const track = Math.min(
      ...group.map((f) => Number.parseInt(f.track ?? '', 10)).filter((n) => Number.isFinite(n)),
    )
    return { best, track: Number.isFinite(track) ? track : Number.MAX_SAFE_INTEGER }
  })

  picked.sort((a, b) => {
    if (a.track !== b.track) return a.track - b.track
    return a.best.name.localeCompare(b.best.name, undefined, { numeric: true })
  })

  return picked.map(({ best }, i) => ({
    index: i,
    title: best.title?.trim() || prettifyFileName(best.name) || `Chapter ${i + 1}`,
    fileName: best.name,
    url: `https://${server}${dir}/${encodeURIComponent(best.name)}`,
    durationSeconds: parseIaLength(best.length),
  }))
}

export function fetchBook(identifier: string): Promise<BookDetail> {
  const cached = metadataCache.get(identifier)
  if (cached) return cached

  const promise = (async () => {
    const fetchMetadata = async (): Promise<IaMetadata> => {
      const res = await fetch(`https://archive.org/metadata/${encodeURIComponent(identifier)}`, {
        signal: AbortSignal.timeout(20000),
      })
      if (res.status === 404) throw new Error('Book not found')
      if (!res.ok) throw new Error(`Book lookup failed (${res.status})`)
      return (await res.json()) as IaMetadata
    }
    // IA throttles and stalls intermittently; retry with backoff (a removed
    // item's 404 stays not-found immediately).
    let data: IaMetadata | null = null
    let lastError: unknown = null
    for (let attempt = 0; attempt < 3 && data === null; attempt++) {
      try {
        data = await fetchMetadata()
      } catch (err) {
        if ((err as Error).message === 'Book not found') throw err
        lastError = err
        if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 700 * (attempt + 1)))
      }
    }
    if (data === null) throw lastError instanceof Error ? lastError : new Error('Book lookup failed')
    if (!data.metadata || !data.server || !data.dir) {
      throw new Error('Book not found')
    }
    const description = stripHtml(
      Array.isArray(data.metadata.description) ? data.metadata.description.join('\n') : (data.metadata.description ?? ''),
    )
    const narratorMatch = description.match(/(?:read by|narrated by)\s+([^.;\n]+)/i)
    const chapters = normalizeChapters(data.files ?? [], data.server, data.dir)
    if (chapters.length === 0) throw new Error('Book not found')
    const title = data.metadata.title ?? 'Untitled'
    const creatorAuthor = toStringList(data.metadata.creator as string | string[] | undefined).join(', ')
    const author = creatorAuthor || (await fetchOpenLibraryAuthor(title)) || 'Unknown author'
    return {
      identifier,
      title,
      author,
      narrator: narratorMatch ? narratorMatch[1].trim() : null,
      year: data.metadata.year ?? data.metadata.date?.slice(0, 4) ?? null,
      description,
      subjects: toStringList(data.metadata.subject)
        .flatMap((s) => s.split(';'))
        .map((s) => s.trim())
        .filter((s) => s && !['librivox', 'audiobook', 'audiobooks'].includes(s.toLowerCase())),
      language: formatLanguage(data.metadata.language),
      isbn: toStringList(data.metadata.isbn).join(', ') || null,
      publisher: toStringList(data.metadata.publisher).join(', ') || null,
      collections: toStringList(data.metadata.collection),
      downloads: data.downloads ?? null,
      server: data.server,
      dir: data.dir,
      chapters,
      totalDurationSeconds: chapters.reduce((sum, c) => sum + c.durationSeconds, 0),
    } satisfies BookDetail
  })()

  metadataCache.set(identifier, promise)
  promise.catch(() => metadataCache.delete(identifier))
  return promise
}
