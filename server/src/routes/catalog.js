import { Router } from 'express'
import { isValidIdentifier } from '../validate.js'

export const catalogRouter = Router()

// Mirrors the frontend Archive.org query building in src/lib/archive.ts.
const LANGUAGE_QUERY = {
  en: 'language:(eng OR en OR English)',
  es: 'language:(spa OR es OR Spanish)',
  fr: 'language:(fre OR fra OR fr OR French)',
  de: 'language:(ger OR deu OR de OR German)',
  bn: 'language:(ben OR bn OR Bengali)',
  ar: 'language:(ara OR ar OR Arabic)',
}

const SORT_MAP = {
  popular: 'downloads desc',
  rated: 'avg_rating desc',
  newest: 'date desc',
  title: 'title asc',
}

function escapeSolrText(text) {
  return String(text).replace(/["\\/+&|!(){}[\]^~*?:-]/g, ' ').replace(/\s+/g, ' ').trim()
}

async function fetchUpstream(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) })
  return res
}

catalogRouter.get('/search', async (req, res, next) => {
  try {
    const query = String(req.query.q ?? '')
    const source = ['all', 'librivox', 'archive', 'gutenberg'].includes(req.query.source) ? req.query.source : 'all'
    const language = req.query.language in LANGUAGE_QUERY ? req.query.language : 'all'
    const sort = req.query.sort in SORT_MAP || req.query.sort === 'runtimeAsc' || req.query.sort === 'runtimeDesc' ? req.query.sort : 'popular'
    const page = Math.min(100, Math.max(1, Number.parseInt(req.query.page ?? '1', 10) || 1))
    const rows = Math.min(50, Math.max(1, Number.parseInt(req.query.rows ?? '24', 10) || 24))
    const genre = typeof req.query.genre === 'string' ? req.query.genre.replace(/"/g, '') : ''

    // Mirrors the frontend: creatorless opensource_audio uploads are only
    // searchable by explicit title text (the frontend then requires an
    // Open Library author match before listing them).
    const cleaned = escapeSolrText(query)
    const hasQuery = cleaned.length > 0
    // No creator/subject existence ranges: they slow IA's Solr ~10x (measured);
    // the frontend enforces presence in its post-filter.
    const parts = ['mediatype:audio', 'format:MP3']
    if (source === 'librivox') parts.push('collection:librivoxaudio')
    if (source === 'gutenberg') parts.push('collection:gutenberg')
    if (source === 'archive') {
      parts.push(hasQuery ? '(collection:audio_bookspoetry OR collection:opensource_audio)' : 'collection:audio_bookspoetry')
      parts.push('-collection:librivoxaudio')
    }
    if (source === 'all') {
      parts.push(
        hasQuery
          ? '(collection:librivoxaudio OR collection:gutenberg OR collection:audio_bookspoetry OR collection:opensource_audio)'
          : '(collection:librivoxaudio OR collection:gutenberg OR collection:audio_bookspoetry)',
      )
    }
    if (language !== 'all') parts.push(LANGUAGE_QUERY[language])
    if (genre) parts.push(`subject:("${genre}")`)
    if (cleaned) parts.push(`(${cleaned})`)

    // IA rejects runtime sorts ([UNSUPPORTED_SORT]); mirror the frontend by
    // sorting a large popular pool client-side, dropping sub-10-minute items.
    const runtimeSort = sort === 'runtimeAsc' || sort === 'runtimeDesc'
    // IA runtimes: "1:12:14", "16:31.09" (hours + decimal minutes), "54:07" (mm:ss).
    const parseRuntime = (value) => {
      if (!value) return 0
      const parts = String(value).trim().split(':')
      if (parts.length === 2) {
        const first = Number.parseFloat(parts[0]) || 0
        const second = Number.parseFloat(parts[1]) || 0
        return parts[1].includes('.') ? first * 3600 + second * 60 : first * 60 + second
      }
      return parts.reduce((total, part) => total * 60 + (Number.parseFloat(part) || 0), 0)
    }
    const params = new URLSearchParams({
      q: parts.join(' AND '),
      page: String(runtimeSort ? 1 : page),
      rows: String(runtimeSort ? Math.max(200, page * rows) : rows),
      output: 'json',
    })
    for (const field of ['identifier', 'title', 'creator', 'downloads', 'date', 'runtime', 'collection', 'subject']) {
      params.append('fl[]', field)
    }
    params.append('sort[]', runtimeSort ? SORT_MAP.popular : SORT_MAP[sort])

    const upstream = await fetchUpstream(`https://archive.org/advancedsearch.php?${params.toString()}`)
    if (!upstream.ok) return res.status(502).json({ error: `Archive search failed (${upstream.status})` })
    const data = await upstream.json()
    if (!runtimeSort || !Array.isArray(data?.response?.docs)) return res.json(data)
    const pool = data.response.docs
      .filter((doc) => parseRuntime(doc.runtime) === 0 || parseRuntime(doc.runtime) >= 600)
      .sort((a, b) => {
        const ra = parseRuntime(a.runtime)
        const rb = parseRuntime(b.runtime)
        if (ra === 0 || rb === 0) return ra === rb ? (b.downloads ?? 0) - (a.downloads ?? 0) : ra === 0 ? 1 : -1
        const diff = ra - rb
        return (sort === 'runtimeAsc' ? diff : -diff) || (b.downloads ?? 0) - (a.downloads ?? 0)
      })
    res.json({
      response: {
        numFound: pool.length,
        docs: pool.slice((page - 1) * rows, page * rows),
      },
    })
  } catch (err) {
    next(err)
  }
})

catalogRouter.get('/book/:identifier', async (req, res, next) => {
  try {
    const { identifier } = req.params
    if (!isValidIdentifier(identifier)) return res.status(400).json({ error: 'Invalid book identifier' })
    const upstream = await fetchUpstream(`https://archive.org/metadata/${encodeURIComponent(identifier)}`)
    if (!upstream.ok) return res.status(upstream.status === 404 ? 404 : 502).json({ error: 'Book not found upstream' })
    res.json(await upstream.json())
  } catch (err) {
    next(err)
  }
})
