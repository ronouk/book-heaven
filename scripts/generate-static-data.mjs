// Snapshots the live Internet Archive catalogue into bundled JSON under
// src/data/, so the first paint (Book of the Day, both homepage grids,
// language list, category chips) needs zero network on any device — the
// client then refreshes in the background as before.
//
// The catalogue rules below mirror src/lib/archive.ts (partitioned streams,
// usable-book filter, unattributed-author exclusion, duration verification).
// Keep them in sync when those rules change. Run via `npm run generate-data`;
// a scheduled GitHub Action regenerates daily and commits any changes.
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const dataDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data')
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
  return total === null || total >= MIN_RUNTIME_SECONDS ? book : null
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

async function generateLanguages() {
  const counts = new Map()
  for (let i = 0; i < LANGUAGE_CANDIDATES.length; i += 3) {
    await Promise.all(
      LANGUAGE_CANDIDATES.slice(i, i + 3).map(async (candidate) => {
        try {
          const params = new URLSearchParams({
            q: `(collection:librivoxaudio OR collection:gutenberg OR collection:audio_bookspoetry) AND mediatype:audio AND format:MP3 AND language:(${candidate.forms.join(' OR ')})`,
            rows: '1',
            output: 'json',
          })
          params.append('fl[]', 'identifier')
          const data = await fetchJson(`${IA_SEARCH}?${params.toString()}`)
          counts.set(candidate.code, data.response?.numFound ?? 0)
        } catch {
          // A failed probe just leaves that language out of this snapshot.
        }
      }),
    )
  }
  return LANGUAGE_CANDIDATES.filter((c) => (counts.get(c.code) ?? 0) >= LANGUAGE_MIN_BOOKS)
    .sort((a, b) => (counts.get(b.code) ?? 0) - (counts.get(a.code) ?? 0))
    .map((c) => c.code)
}

async function generateCategories() {
  const ids = []
  for (const category of BOOK_CATEGORIES) {
    const subjectClause =
      category.subjects.length === 1
        ? [`subject:("${category.subjects[0]}")`]
        : [`(${category.subjects.map((s) => `subject:("${s}")`).join(' OR ')})`]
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

// --- main ---

const FILES = [
  { name: 'top-downloaded.json', generate: generateTopDownloaded, min: 50 },
  { name: 'home-trending.json', generate: generateHomeTrending, min: 15 },
  { name: 'home-librivox-newest.json', generate: generateHomeLibrivoxNewest, min: 15 },
  { name: 'languages.json', generate: generateLanguages, min: 1 },
  { name: 'categories.json', generate: generateCategories, min: 1 },
]

async function main() {
  await mkdir(dataDir, { recursive: true })
  let failures = 0
  for (const file of FILES) {
    const started = Date.now()
    try {
      const data = await file.generate()
      if (!Array.isArray(data) || data.length < file.min) {
        throw new Error(`generated only ${data?.length ?? 0} entries (min ${file.min}); keeping previous file`)
      }
      const target = path.join(dataDir, file.name)
      await writeFile(target, `${JSON.stringify(data)}\n`, 'utf8')
      console.log(`${file.name}: ${data.length} entries in ${Date.now() - started}ms`)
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
}

await main()
