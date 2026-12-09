import { parseIaLength } from './format'

export type BookSource = 'all' | 'librivox' | 'archive' | 'gutenberg'
export type BookSort = 'popular' | 'rated' | 'newest' | 'title'
export type LanguageCode = 'all' | 'en' | 'es' | 'fr' | 'de' | 'bn' | 'ar'

export const SOURCE_OPTIONS: Array<{ value: BookSource; label: string }> = [
  { value: 'all', label: 'All Free Sources' },
  { value: 'librivox', label: 'LibriVox' },
  { value: 'archive', label: 'Internet Archive Audio' },
  { value: 'gutenberg', label: 'Project Gutenberg' },
]

export const SORT_OPTIONS: Array<{ value: BookSort; label: string }> = [
  { value: 'popular', label: 'Most Popular' },
  { value: 'rated', label: 'Top Rated' },
  { value: 'newest', label: 'Newest' },
  { value: 'title', label: 'Alphabetical (A–Z)' },
]

// Internet Archive stores language inconsistently ("eng", "en", "English"…), so query several forms.
const LANGUAGE_QUERY: Record<Exclude<LanguageCode, 'all'>, string> = {
  en: 'language:(eng OR en OR English)',
  es: 'language:(spa OR es OR Spanish)',
  fr: 'language:(fre OR fra OR fr OR French)',
  de: 'language:(ger OR deu OR de OR German)',
  bn: 'language:(ben OR bn OR Bengali)',
  ar: 'language:(ara OR ar OR Arabic)',
}

export const LANGUAGE_OPTIONS: Array<{ value: LanguageCode; label: string }> = [
  { value: 'all', label: 'All Languages' },
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Spanish' },
  { value: 'fr', label: 'French' },
  { value: 'de', label: 'German' },
  { value: 'bn', label: 'Bengali' },
  { value: 'ar', label: 'Arabic' },
]

export interface BookSummary {
  identifier: string
  title: string
  author: string
  downloads: number
  year: string | null
  runtime: string | null
  rating: number | null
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
  const promise = (async () => {
    try {
      const params = new URLSearchParams({ title, author, fields: 'cover_i', limit: '5' })
      const res = await fetch(`https://openlibrary.org/search.json?${params.toString()}`)
      if (!res.ok) return null
      const data = (await res.json()) as { docs?: Array<{ cover_i?: number }> }
      const doc = (data.docs ?? []).find((d) => typeof d.cover_i === 'number' && d.cover_i > 0)
      return doc?.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg` : null
    } catch {
      return null
    }
  })()
  openLibraryCoverCache.set(key, promise)
  return promise
}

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
  avg_rating?: number
  collection?: string[]
  subject?: string | string[]
}

function toStringList(value: string | string[] | undefined): string[] {
  if (!value) return []
  return (Array.isArray(value) ? value : [value]).map((v) => v.trim()).filter(Boolean)
}

function escapeSolrText(text: string): string {
  return text.replace(/["\\/+&|!(){}[\]^~*?:-]/g, ' ').replace(/\s+/g, ' ').trim()
}

export async function searchBooks({
  query = '',
  genre = null,
  source = 'all',
  language = 'all',
  sort = 'popular',
  page = 1,
  rows = 24,
  signal,
}: SearchParams): Promise<{ books: BookSummary[]; total: number }> {
  // Books only: format:MP3 excludes audioless items; creator/subject must exist;
  // and the source is restricted to book collections so podcasts, sermons,
  // music, and random voice recordings never appear as "books".
  const parts = ['mediatype:audio', 'format:MP3', 'creator:[* TO *]', 'subject:[* TO *]']
  if (source === 'librivox') parts.push('collection:librivoxaudio')
  if (source === 'gutenberg') parts.push('collection:gutenberg')
  if (source === 'archive') parts.push('collection:audio_bookspoetry', '-collection:librivoxaudio')
  if (source === 'all') parts.push('(collection:librivoxaudio OR collection:gutenberg OR collection:audio_bookspoetry)')
  if (language !== 'all') parts.push(LANGUAGE_QUERY[language])
  if (genre) parts.push(`subject:("${genre.replace(/"/g, '')}")`)
  const cleaned = escapeSolrText(query)
  if (cleaned) parts.push(`(${cleaned})`)

  const sortMap: Record<BookSort, string> = {
    popular: 'downloads desc',
    rated: 'avg_rating desc',
    newest: 'date desc',
    title: 'title asc',
  }

  const params = new URLSearchParams({ q: parts.join(' AND '), page: String(page), rows: String(rows), output: 'json' })
  for (const field of ['identifier', 'title', 'creator', 'downloads', 'date', 'runtime', 'avg_rating', 'collection', 'subject']) {
    params.append('fl[]', field)
  }
  params.append('sort[]', sortMap[sort])

  const res = await fetch(`https://archive.org/advancedsearch.php?${params.toString()}`, { signal })
  if (!res.ok) throw new Error(`Archive search failed (${res.status})`)
  const data = (await res.json()) as { response: { numFound: number; docs: IaSearchDoc[] } }

  const books = data.response.docs.map((doc) => ({
      identifier: doc.identifier,
      title: doc.title ?? 'Untitled',
      author: toStringList(doc.creator).join(', ') || 'Unknown author',
      downloads: doc.downloads ?? 0,
      year: doc.date ? doc.date.slice(0, 4) : null,
      runtime: doc.runtime?.trim() ? doc.runtime.trim() : null,
      rating: doc.avg_rating ?? null,
      collections: doc.collection ?? [],
      subjects: toStringList(doc.subject).flatMap((s) => s.split(';')).map((s) => s.trim()).filter(Boolean),
    }))
  // Belt-and-braces alongside the query filters: never list a book with no
  // author or no category, even if the search index lags behind.
  return {
    total: data.response.numFound,
    books: books.filter((b) => b.author !== 'Unknown author' && b.subjects.length > 0),
  }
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
    return {
      identifier,
      title: data.metadata.title ?? 'Untitled',
      author: toStringList(data.metadata.creator as string | string[] | undefined).join(', ') || 'Unknown author',
      narrator: narratorMatch ? narratorMatch[1].trim() : null,
      year: data.metadata.year ?? data.metadata.date?.slice(0, 4) ?? null,
      description,
      subjects: toStringList(data.metadata.subject)
        .flatMap((s) => s.split(';'))
        .map((s) => s.trim())
        .filter((s) => s && !['librivox', 'audiobook', 'audiobooks'].includes(s.toLowerCase())),
      language: data.metadata.language ?? null,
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
