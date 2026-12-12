// Snapshots the live Internet Archive catalogue into bundled JSON under
// src/data/, so the first paint (Book of the Day, both homepage grids,
// language list, category chips) needs zero network on any device — the
// client then refreshes in the background as before. Covers for snapshot
// books are likewise downloaded here (Archive.org's thumbnail endpoint
// takes ~1s per cold request), validated, resized and committed under
// public/covers/ so first-paint covers are same-origin and instant.
//
// The catalogue rules below mirror src/lib/archive.ts (partitioned streams,
// usable-book filter, unattributed-author exclusion, duration verification).
// Keep them in sync when those rules change. Run via `npm run generate-data`;
// a scheduled GitHub Action regenerates daily and commits any changes.
import { mkdir, readFile, readdir, stat, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const dataDir = path.join(repoRoot, 'src', 'data')
const coversDir = path.join(repoRoot, 'public', 'covers')
const IA_SEARCH = 'https://archive.org/advancedsearch.php'
const MIN_RUNTIME_SECONDS = 600
const LANGUAGE_MIN_BOOKS = 100

// --- small helpers mirroring src/lib/format.ts / archive.ts ---

function parseIaLength(value) {
  if (!value) return 0
  const trimmed = String(value).trim()
  if (!trimmed.includes(':')) {
    const seconds = Number.parseFloat(trimmed)
    return Number.isFinite(seconds) ? seconds : 0
  }
  return trimmed.split(':').reduce((total, part) => total * 60 + (Number.parseFloat(part) || 0), 0)
}

function formatDuration(totalSeconds) {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return '0:00'
  const rounded = Math.round(totalSeconds)
  const hours = Math.floor(rounded / 3600)
  const minutes = Math.floor((rounded % 3600) / 60)
  const seconds = rounded % 60
  const mm = hours > 0 ? String(minutes).padStart(2, '0') : String(minutes)
  const ss = String(seconds).padStart(2, '0')
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`
}

function parseSearchRuntime(value) {
  if (!value) return 0
  const parts = String(value).trim().split(':')
  if (parts.length === 2) {
    const first = Number.parseFloat(parts[0]) || 0
    const second = Number.parseFloat(parts[1]) || 0
    return parts[1].includes('.') ? first * 3600 + second * 60 : first * 60 + second
  }
  return parseIaLength(value)
}

function parsePublishedAt(value) {
  if (!value) return null
  const match = /^(\d{4})(?:-(\d{1,2}))?(?:-(\d{1,2}))?/.exec(String(value).trim())
  if (!match) return null
  const year = Number(match[1])
  const month = match[2] ? Math.min(12, Math.max(1, Number(match[2]))) : 1
  const day = match[3] ? Math.min(31, Math.max(1, Number(match[3]))) : 1
  return Date.UTC(year, month - 1, day)
}

function toStringList(value) {
  if (!value) return []
  return (Array.isArray(value) ? value : [value]).map((v) => String(v).trim()).filter(Boolean)
}

function isUnattributedAuthor(author) {
  const lowered = author.trim().toLowerCase().replace(/[[\]]/g, '')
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

// Language candidates + display names (mirror LANGUAGE_CANDIDATES in archive.ts).
const LANGUAGE_CANDIDATES = [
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

const LANGUAGE_NAMES = Object.fromEntries([
  ...LANGUAGE_CANDIDATES.flatMap((c) => [
    [c.code, c.label],
    ...c.forms.map((f) => [f.toLowerCase(), c.label]),
  ]),
  ['mul', 'Multiple'],
  ['und', 'Unknown'],
])

function formatLanguage(value) {
  const trimmed = value?.trim()
  if (!trimmed) return null
  return LANGUAGE_NAMES[trimmed.toLowerCase()] ?? trimmed
}

// Categories (mirror BOOK_CATEGORIES in archive.ts).
const BOOK_CATEGORIES = [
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
  // Other categories: subjects present, but none of the curated ones above.
  { id: 'other-categories', label: 'Other Categories', subjects: [] },
]

// Partitioned book streams (mirror bookStreamDefs 'all' in archive.ts): each
// item matches exactly one stream, so its source is known without fetching
// IA's huge `collection` fav-list field.
const ALL_STREAMS = [
  { collections: ['collection:librivoxaudio'], known: ['librivoxaudio'] },
  { collections: ['collection:gutenberg', '-collection:librivoxaudio'], known: ['gutenberg'] },
  {
    collections: ['collection:audio_bookspoetry', '-collection:librivoxaudio', '-collection:gutenberg'],
    known: ['audio_bookspoetry'],
  },
]
const LIBRIVOX_STREAM = { collections: ['collection:librivoxaudio'], known: ['librivoxaudio'] }

// --- network helpers ---

async function fetchJson(url, timeoutMs = 20000) {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) })
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`)
  return res.json()
}

async function fetchRawPage(parts, page, rows, sortSpec) {
  const params = new URLSearchParams({ q: parts.join(' AND '), page: String(page), rows: String(rows), output: 'json' })
  for (const field of ['identifier', 'title', 'creator', 'downloads', 'date', 'runtime', 'language', 'subject']) {
    params.append('fl[]', field)
  }
  params.append('sort[]', sortSpec)
  const url = `${IA_SEARCH}?${params.toString()}`
  let lastError = null
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const data = await fetchJson(url)
      return { docs: data.response.docs ?? [], numFound: data.response.numFound ?? 0 }
    } catch (err) {
      lastError = err
      if (attempt === 0) await new Promise((r) => setTimeout(r, 700))
    }
  }
  throw lastError
}

function toSummary(doc, knownCollections) {
  return {
    identifier: doc.identifier,
    title: doc.title ?? 'Untitled',
    author: toStringList(doc.creator).join(', ') || 'Unknown author',
    downloads: doc.downloads ?? 0,
    year: doc.date ? String(doc.date).slice(0, 4) : null,
    publishedAt: parsePublishedAt(doc.date),
    runtime: doc.runtime?.trim() ? doc.runtime.trim() : null,
    language: formatLanguage(toStringList(doc.language)[0]),
    collections: knownCollections,
    subjects: toStringList(doc.subject)
      .flatMap((s) => s.split(';'))
      .map((s) => s.trim())
      .filter(Boolean),
  }
}

function browseUsable(b) {
  const rt = parseSearchRuntime(b.runtime)
  return b.author !== 'Unknown author' && b.subjects.length > 0 && (rt === 0 || rt >= MIN_RUNTIME_SECONDS)
}

function topUsable(b) {
  return browseUsable(b) && !isUnattributedAuthor(b.author)
}

// Concurrency limiter (mirror createLimiter in archive.ts).
function createLimiter(limit) {
  let active = 0
  const waiters = []
  return async function runLimited(task) {
    if (active >= limit) {
      await new Promise((resolve) => waiters.push(resolve))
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
const runMetadataLimited = createLimiter(6)

// Total runtime from chapter files (mirror fetchTotalDuration + normalizeChapters
// duration sum in archive.ts). Returns null when unknown.
async function fetchTotalDuration(identifier) {
  try {
    const data = await runMetadataLimited(() =>
      fetchJson(`https://archive.org/metadata/${encodeURIComponent(identifier)}`, 8000),
    )
    const files = (data.files ?? []).filter(
      (f) => /\.mp3$/i.test(f.name) && (f.format ?? '').toLowerCase().includes('mp3'),
    )
    const groups = new Map()
    for (const file of files) {
      const name = file.name
        .replace(/\.mp3$/i, '')
        .replace(/(_\d+k(bps|kb)?)+$/i, '')
        .replace(/[_-]+/g, ' ')
        .trim()
      const key = (file.title?.trim() || name).toLowerCase()
      const rank = (f) => {
        const fmt = (f.format ?? '').toLowerCase()
        if (fmt.includes('vbr')) return 4
        if (fmt.includes('128')) return 3
        if (fmt.includes('mp3')) return 2
        return 1
      }
      const current = groups.get(key)
      if (!current || rank(file) > rank(current)) groups.set(key, file)
    }
    let total = 0
    for (const file of groups.values()) total += parseIaLength(file.length)
    return total
  } catch {
    return null
  }
}

async function verifyOne(book) {
  if (parseSearchRuntime(book.runtime) > 0) return book
  const total = await fetchTotalDuration(book.identifier)
  if (total !== null && total < MIN_RUNTIME_SECONDS) return null
  // Keep the measured total as the book's runtime (cards render runtime
  // only); mirror of verifyDurations in archive.ts.
  return total !== null ? { ...book, runtime: formatDuration(total) } : book
}

/** Verify in chunks, in order, stopping once `limit` books are verified. */
async function verifyUntil(list, limit, chunkSize = 48) {
  const verified = []
  for (let i = 0; i < list.length && verified.length < limit; i += chunkSize) {
    const results = await Promise.all(list.slice(i, i + chunkSize).map(verifyOne))
    for (const r of results) if (r) verified.push(r)
  }
  return verified.slice(0, limit)
}

function dedupeById(books) {
  const seen = new Set()
  return books.filter((b) => {
    if (seen.has(b.identifier)) return false
    seen.add(b.identifier)
    return true
  })
}

// --- bundled covers (mirror the staged chain in src/components/BookCover.tsx) ---

const runCoverLimited = createLimiter(6)
const runOlLimited = createLimiter(3)

function coverFileName(identifier) {
  return `${identifier.replace(/[^A-Za-z0-9._-]+/g, '-')}.jpg`
}

async function fetchBytes(url, timeoutMs = 10000) {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) })
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`)
  return Buffer.from(await res.arrayBuffer())
}

// Real covers are portrait/square and at least 50px on both sides; IA
// placeholders are 180x45 landscape banners and OL misses are 1x1 GIFs.
// Returns the bundled relative path, or null when the image is a placeholder.
async function storeCover(book, buf) {
  const meta = await sharp(buf).metadata()
  if (!meta.width || !meta.height || meta.width < 50 || meta.height < 50 || meta.width > meta.height) return null
  const resized = await sharp(buf).rotate().resize({ width: 360, withoutEnlargement: true }).jpeg({ quality: 72 }).toBuffer()
  const file = coverFileName(book.identifier)
  await writeFile(path.join(coversDir, file), resized)
  return `covers/${file}`
}

async function resolveCover(book) {
  const file = coverFileName(book.identifier)
  try {
    // Covers already committed by a previous run stay valid (they were
    // validated when written); only missing ones are fetched again.
    if ((await stat(path.join(coversDir, file))).size > 1000) return `covers/${file}`
  } catch {
    // Not generated yet.
  }
  try {
    const stored = await storeCover(
      book,
      await fetchBytes(`https://archive.org/services/img/${encodeURIComponent(book.identifier)}`),
    )
    if (stored) return stored
  } catch {
    // Fall through to Open Library.
  }
  // LibriVox ids never have an OL /b/ia/ cover (1x1 placeholder) — skip it.
  if (!book.collections.includes('librivoxaudio')) {
    try {
      const stored = await storeCover(
        book,
        await fetchBytes(`https://covers.openlibrary.org/b/ia/${encodeURIComponent(book.identifier)}-L.jpg`),
      )
      if (stored) return stored
    } catch {
      // Fall through to search.
    }
  }
  try {
    const params = new URLSearchParams({ title: book.title, author: book.author, fields: 'cover_i', limit: '5' })
    const data = await runOlLimited(() => fetchJson(`https://openlibrary.org/search.json?${params}`, 8000))
    const doc = (data.docs ?? []).find((d) => typeof d.cover_i === 'number' && d.cover_i > 0)
    if (doc) {
      return await storeCover(book, await fetchBytes(`https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg`))
    }
  } catch {
    // Keep the client's remote fallback chain for this book.
  }
  return null
}

/** Resolve, attach (`book.cover`) and prune bundled covers for the pools. */
async function attachCovers(pools) {
  // Group by identifier: the same book appears in several pools as separate
  // objects, and every copy needs the cover field in its own snapshot file.
  const byId = new Map()
  for (const books of pools) {
    for (const book of books) {
      if (book && typeof book === 'object' && book.identifier) {
        const group = byId.get(book.identifier) ?? []
        group.push(book)
        byId.set(book.identifier, group)
      }
    }
  }
  const books = [...byId.values()].map((group) => group[0])
  await mkdir(coversDir, { recursive: true })
  await Promise.all(
    [...byId.values()].map((group) =>
      runCoverLimited(async () => {
        const cover = await resolveCover(group[0]).catch(() => null)
        if (cover) for (const book of group) book.cover = cover
      }),
    ),
  )
  // Prune covers whose books left every snapshot this run.
  const keep = new Set(books.filter((b) => b.cover).map((b) => coverFileName(b.identifier)))
  let pruned = 0
  for (const entry of await readdir(coversDir).catch(() => [])) {
    if (entry.endsWith('.jpg') && !keep.has(entry)) {
      await unlink(path.join(coversDir, entry)).catch(() => {})
      pruned++
    }
  }
  console.log(`covers: ${keep.size} bundled${pruned ? `, ${pruned} pruned` : ''}`)
}

async function fetchStreamsPage(streams, page, rows, sortSpec, extraParts = []) {
  const settled = await Promise.allSettled(
    streams.map((s) =>
      fetchRawPage(['mediatype:audio', 'format:MP3', ...s.collections, ...extraParts], page, rows, sortSpec).then(
        (raw) => raw.docs.map((doc) => toSummary(doc, s.known)),
      ),
    ),
  )
  return settled.flatMap((r) => (r.status === 'fulfilled' ? r.value : []))
}

// --- generators ---

async function generateTopDownloaded() {
  const merged = dedupeById(await fetchStreamsPage(ALL_STREAMS, 1, 100, 'downloads desc'))
  merged.sort((a, b) => b.downloads - a.downloads)
  const usable = merged.filter(topUsable)
  return verifyUntil(usable, 100)
}

async function generateHomeTrending() {
  // Accumulate up to 3 raw pages per stream, then merge by downloads and
  // verify in order until 30 verified — mirrors the browse session queue.
  let candidates = []
  for (let page = 1; page <= 3; page++) {
    candidates = dedupeById([...candidates, ...(await fetchStreamsPage(ALL_STREAMS, page, 48, 'downloads desc'))])
    if (candidates.filter(browseUsable).length >= 72) break
  }
  candidates.sort((a, b) => b.downloads - a.downloads)
  return verifyUntil(candidates.filter(browseUsable), 30)
}

async function generateHomeLibrivoxNewest() {
  let candidates = []
  for (let page = 1; page <= 3; page++) {
    candidates = dedupeById([...candidates, ...(await fetchStreamsPage([LIBRIVOX_STREAM], page, 48, 'date desc'))])
    if (candidates.filter(browseUsable).length >= 72) break
  }
  candidates.sort((a, b) => {
    if (a.publishedAt !== b.publishedAt) {
      if (a.publishedAt === null) return 1
      if (b.publishedAt === null) return -1
      return b.publishedAt - a.publishedAt
    }
    return b.downloads - a.downloads
  })
  return verifyUntil(candidates.filter(browseUsable), 30)
}

async function countUsableLanguage(candidate) {
  // Count books passing the client usable rules (known author, has a
  // subject, runtime not under 10 minutes) rather than IA's raw hit count:
  // the old rows=1 probe kept languages whose displayable shelf is well
  // under the ≥100 threshold of their raw total. Pages are downloads-sorted
  // and the scan stops as soon as the threshold is reached, so big
  // languages cost only a few pages; the page cap bounds the worst case.
  const parts = [
    '(collection:librivoxaudio OR collection:gutenberg OR collection:audio_bookspoetry)',
    'mediatype:audio',
    'format:MP3',
    `language:(${candidate.forms.join(' OR ')})`,
  ]
  let usable = 0
  const seen = new Set()
  for (let page = 1; page <= 20; page++) {
    const raw = await fetchRawPage(parts, page, 100, 'downloads desc')
    for (const doc of raw.docs) {
      if (seen.has(doc.identifier)) continue
      seen.add(doc.identifier)
      if (browseUsable(toSummary(doc, []))) usable++
    }
    if (usable >= LANGUAGE_MIN_BOOKS || raw.docs.length < 100 || page * 100 >= raw.numFound) break
  }
  return usable
}

// Main-language codes from the latest generateLanguages run in this process;
// generateCatalogueStats reuses them so its rows match the offered filters.
let generatedMainLanguages = null

async function generateLanguages() {
  const counts = new Map()
  for (let i = 0; i < LANGUAGE_CANDIDATES.length; i += 3) {
    await Promise.all(
      LANGUAGE_CANDIDATES.slice(i, i + 3).map(async (candidate) => {
        try {
          counts.set(candidate.code, await countUsableLanguage(candidate))
        } catch {
          // A failed probe just leaves that language out of this snapshot.
        }
      }),
    )
  }
  generatedMainLanguages = LANGUAGE_CANDIDATES.filter((c) => (counts.get(c.code) ?? 0) >= LANGUAGE_MIN_BOOKS)
    .sort((a, b) => (counts.get(b.code) ?? 0) - (counts.get(a.code) ?? 0))
    .map((c) => c.code)
  return generatedMainLanguages
}

function categorySubjectClause(category, allSubjects) {
  if (category.id === 'other-categories') {
    return ['subject:[* TO *]', ...allSubjects.map((s) => `-subject:("${s}")`)]
  }
  return category.subjects.length === 1
    ? [`subject:("${category.subjects[0]}")`]
    : [`(${category.subjects.map((s) => `subject:("${s}")`).join(' OR ')})`]
}

async function generateCategories() {
  const ids = []
  const allSubjects = BOOK_CATEGORIES.flatMap((c) => c.subjects)
  for (const category of BOOK_CATEGORIES) {
    const subjectClause = categorySubjectClause(category, allSubjects)
    try {
      const merged = dedupeById(await fetchStreamsPage(ALL_STREAMS, 1, 48, 'downloads desc', subjectClause))
      merged.sort((a, b) => b.downloads - a.downloads)
      const verified = await verifyUntil(merged.filter(browseUsable), 1, 12)
      if (verified.length > 0) ids.push(category.id)
    } catch {
      // Keep the category out of this snapshot rather than fail the run.
    }
  }
  return ids
}

// Book-only catalogue statistics for the homepage stats section: one
// rows=1 existence count per slice (creator + subject present), so the
// numbers count real books instead of IA's raw hits (72k raw vs 30.3k books
// for All; the poetry partition alone is 48.9k raw, 7.6k books). Existence
// ranges make IA's Solr ~10x slower (measured 7-15s), which is exactly why
// this runs offline in CI once a day instead of at browse time. Slices use a
// single OR-collections query (each item counted once); sources use the
// partitioned streams so they add up to the total.
async function generateCatalogueStats() {
  const base = ['mediatype:audio', 'format:MP3', 'creator:[* TO *]', 'subject:[* TO *]']
  const orCollections = '(collection:librivoxaudio OR collection:gutenberg OR collection:audio_bookspoetry)'
  const countSlice = async (extraParts) => (await fetchRawPage([...base, orCollections, ...extraParts], 1, 1, 'downloads desc')).numFound
  // At most 3 heavy existence queries in flight at once (IA politeness).
  const countInBatches = async (items, countOne) => {
    const results = []
    for (let i = 0; i < items.length; i += 3) {
      results.push(...(await Promise.all(items.slice(i, i + 3).map(countOne))))
    }
    return results
  }

  const sourceDefs = [
    { id: 'librivox', label: 'LibriVox', collections: ALL_STREAMS[0].collections },
    { id: 'gutenberg', label: 'Project Gutenberg', collections: ALL_STREAMS[1].collections },
    { id: 'archive', label: 'Internet Archive Audio', collections: ALL_STREAMS[2].collections },
  ]
  const countSliceOn = async (collections) =>
    (await fetchRawPage([...base, ...collections], 1, 1, 'downloads desc')).numFound
  const sourceCounts = await countInBatches(sourceDefs, async (def) => ({
    id: def.id,
    label: def.label,
    count: await countSliceOn(def.collections),
  }))
  const total = sourceCounts.reduce((sum, s) => sum + s.count, 0)

  let mainCodes = generatedMainLanguages
  if (!mainCodes || mainCodes.length === 0) {
    try {
      const parsed = JSON.parse(await readFile(path.join(dataDir, 'languages.json'), 'utf8'))
      if (Array.isArray(parsed) && parsed.length > 0) mainCodes = parsed
    } catch {
      // Fall through to the fallback list below.
    }
  }
  if (!mainCodes || mainCodes.length === 0) mainCodes = ['en', 'fr', 'de', 'es', 'ru', 'vi', 'nl', 'it', 'pt']
  const byCode = new Map(LANGUAGE_CANDIDATES.map((c) => [c.code, c]))
  const mainCandidates = mainCodes.map((code) => byCode.get(code)).filter(Boolean)
  const mainForms = mainCandidates.flatMap((c) => c.forms)
  const languageCounts = await countInBatches(mainCandidates, async (candidate) => ({
    code: candidate.code,
    label: candidate.label,
    count: await countSlice([`language:(${candidate.forms.join(' OR ')})`]),
  }))
  languageCounts.sort((a, b) => b.count - a.count)
  const otherCount = await countSlice(['language:[* TO *]', `-language:(${mainForms.join(' OR ')})`])
  languageCounts.push({ code: 'other', label: 'Other languages', count: otherCount })

  const allSubjects = BOOK_CATEGORIES.flatMap((c) => c.subjects)
  const categoryCounts = await countInBatches(BOOK_CATEGORIES, async (category) => ({
    id: category.id,
    label: category.label,
    count: await countSlice(categorySubjectClause(category, allSubjects)),
  }))

  return { total, sources: sourceCounts, languages: languageCounts, categories: categoryCounts }
}

// --- main ---

const FILES = [
  { name: 'top-downloaded.json', generate: generateTopDownloaded, min: 50 },
  { name: 'home-trending.json', generate: generateHomeTrending, min: 15 },
  { name: 'home-librivox-newest.json', generate: generateHomeLibrivoxNewest, min: 15 },
  { name: 'languages.json', generate: generateLanguages, min: 1 },
  { name: 'categories.json', generate: generateCategories, min: 1 },
  { name: 'catalogue-stats.json', generate: generateCatalogueStats, min: 0 },
]

async function main() {
  await mkdir(dataDir, { recursive: true })
  // Generate everything first so bundled covers can be resolved against the
  // union of this run's book pools before any snapshot is written.
  const generated = new Map()
  let failures = 0
  for (const file of FILES) {
    const started = Date.now()
    try {
      const data = await file.generate()
      const invalid = Array.isArray(data)
        ? data.length < file.min
        : !data || typeof data !== 'object' || Object.keys(data).length === 0
      if (invalid) {
        throw new Error(`generated only ${data?.length ?? 0} entries (min ${file.min}); keeping previous file`)
      }
      generated.set(file.name, data)
      console.log(`${file.name}: ${Array.isArray(data) ? `${data.length} entries` : 'object'} in ${Date.now() - started}ms`)
    } catch (err) {
      failures++
      console.warn(`${file.name}: FAILED (${err.message}); keeping previous file`)
    }
  }
  if (failures === FILES.length) {
    console.error('All generations failed; catalogue unreachable.')
    process.exit(1)
  }
  if (failures > 0) console.warn(`${failures} file(s) kept their previous snapshot.`)
  try {
    await attachCovers([...generated.values()].filter((v) => v.length > 0 && typeof v[0] === 'object'))
  } catch (err) {
    console.warn(`covers: FAILED (${err.message}); snapshots keep remote covers`)
  }
  for (const [name, data] of generated) {
    await writeFile(path.join(dataDir, name), `${JSON.stringify(data)}\n`, 'utf8')
  }
}

await main()
