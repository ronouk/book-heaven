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
    const sort = req.query.sort in SORT_MAP ? req.query.sort : 'popular'
    const page = Math.min(100, Math.max(1, Number.parseInt(req.query.page ?? '1', 10) || 1))
    const rows = Math.min(50, Math.max(1, Number.parseInt(req.query.rows ?? '24', 10) || 24))
    const genre = typeof req.query.genre === 'string' ? req.query.genre.replace(/"/g, '') : ''

    const parts = ['mediatype:audio', 'format:MP3', 'creator:[* TO *]', 'subject:[* TO *]']
    if (source === 'librivox') parts.push('collection:librivoxaudio')
    if (source === 'gutenberg') parts.push('collection:gutenberg')
    if (source === 'archive') parts.push('collection:audio_bookspoetry', '-collection:librivoxaudio')
    if (source === 'all') parts.push('(collection:librivoxaudio OR collection:gutenberg OR collection:audio_bookspoetry)')
    if (language !== 'all') parts.push(LANGUAGE_QUERY[language])
    if (genre) parts.push(`subject:("${genre}")`)
    const cleaned = escapeSolrText(query)
    if (cleaned) parts.push(`(${cleaned})`)

    const params = new URLSearchParams({ q: parts.join(' AND '), page: String(page), rows: String(rows), output: 'json' })
    for (const field of ['identifier', 'title', 'creator', 'downloads', 'date', 'runtime', 'avg_rating', 'collection', 'subject']) {
      params.append('fl[]', field)
    }
    params.append('sort[]', SORT_MAP[sort])

    const upstream = await fetchUpstream(`https://archive.org/advancedsearch.php?${params.toString()}`)
    if (!upstream.ok) return res.status(502).json({ error: `Archive search failed (${upstream.status})` })
    res.json(await upstream.json())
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
