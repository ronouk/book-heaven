import { Router } from 'express'
import { requireAuth } from '../auth.js'
import { prisma } from '../db.js'
import {
  DATE_KEY_RE,
  isValidIdentifier,
  safeJsonParse,
  SHELF_STATUSES,
  toCappedInt,
  toNonNegativeNumber,
  toStringArray,
} from '../validate.js'

export const libraryRouter = Router()

function serializeBook(row) {
  return {
    identifier: row.identifier,
    title: row.title,
    author: row.author,
    coverUrl: row.coverUrl,
    genres: safeJsonParse(row.genresJson, []),
    status: row.status,
    totalChapters: row.totalChapters,
    totalDurationSeconds: row.totalDurationSeconds,
    currentChapter: row.currentChapter,
    currentSeconds: row.currentSeconds,
    chapterWatched: safeJsonParse(row.chapterWatchedJson, {}),
    finishedAt: row.finishedAt,
    updatedAt: row.updatedAt,
  }
}

function parseBookMeta(body) {
  if (!isValidIdentifier(body?.identifier)) return null
  return {
    identifier: body.identifier,
    title: typeof body.title === 'string' && body.title.trim() ? body.title : 'Untitled',
    author: typeof body.author === 'string' && body.author.trim() ? body.author : 'Unknown author',
    coverUrl: typeof body.coverUrl === 'string' ? body.coverUrl.slice(0, 1000) : '',
    genresJson: JSON.stringify(toStringArray(body.genres)),
    totalChapters: toCappedInt(body.totalChapters, 0, 100000, 0),
  }
}

function parseProgressFields(body) {
  const watchedRaw = body?.chapterWatched && typeof body.chapterWatched === 'object' ? body.chapterWatched : {}
  const chapterWatched = {}
  for (const [key, value] of Object.entries(watchedRaw).slice(0, 10000)) {
    const idx = Number.parseInt(key, 10)
    const secs = toNonNegativeNumber(value, 0)
    if (Number.isInteger(idx) && idx >= 0 && secs > 0) chapterWatched[idx] = secs
  }
  return {
    currentChapter: toCappedInt(body?.currentChapter, 0, 100000, 0),
    currentSeconds: toNonNegativeNumber(body?.currentSeconds, 0),
    totalDurationSeconds: toNonNegativeNumber(body?.totalDurationSeconds, 0),
    chapterWatchedJson: JSON.stringify(chapterWatched),
  }
}

async function upsertBook(userId, meta, extra) {
  const existing = await prisma.userBook.findUnique({
    where: { userId_identifier: { userId, identifier: meta.identifier } },
  })
  if (!existing) {
    return prisma.userBook.create({ data: { userId, ...meta, ...extra } })
  }
  return prisma.userBook.update({
    where: { id: existing.id },
    data: { ...meta, ...extra },
  })
}

libraryRouter.use(requireAuth)

libraryRouter.get('/', async (req, res, next) => {
  try {
    const books = await prisma.userBook.findMany({
      where: { userId: req.user.id },
      orderBy: { updatedAt: 'desc' },
    })
    res.json({ books: books.map(serializeBook) })
  } catch (err) {
    next(err)
  }
})

libraryRouter.post('/status', async (req, res, next) => {
  try {
    const meta = parseBookMeta(req.body)
    if (!meta) return res.status(400).json({ error: 'Invalid book identifier' })
    const { status } = req.body ?? {}
    if (status === null) {
      await prisma.userBook.deleteMany({ where: { userId: req.user.id, identifier: meta.identifier } })
      return res.json({ ok: true, removed: true })
    }
    if (!SHELF_STATUSES.includes(status)) return res.status(400).json({ error: 'Invalid shelf status' })

    const existing = await prisma.userBook.findUnique({
      where: { userId_identifier: { userId: req.user.id, identifier: meta.identifier } },
    })
    const finishedAt =
      status === 'FINISHED_READING'
        ? existing?.status === 'FINISHED_READING' && existing.finishedAt
          ? existing.finishedAt
          : new Date()
        : null
    const book = await upsertBook(req.user.id, meta, { status, finishedAt })
    res.json({ book: serializeBook(book) })
  } catch (err) {
    next(err)
  }
})

libraryRouter.post('/progress', async (req, res, next) => {
  try {
    const meta = parseBookMeta(req.body)
    if (!meta) return res.status(400).json({ error: 'Invalid book identifier' })
    const fields = parseProgressFields(req.body)
    const existing = await prisma.userBook.findUnique({
      where: { userId_identifier: { userId: req.user.id, identifier: meta.identifier } },
    })
    const book = await upsertBook(req.user.id, meta, {
      ...fields,
      ...(existing ? {} : { status: 'CURRENTLY_READING' }),
    })
    res.json({ book: serializeBook(book) })
  } catch (err) {
    next(err)
  }
})

libraryRouter.post('/merge', async (req, res, next) => {
  try {
    const shelves = Array.isArray(req.body?.shelves) ? req.body.shelves.slice(0, 500) : []
    const progressList = Array.isArray(req.body?.progress) ? req.body.progress.slice(0, 500) : []
    const logs = req.body?.logs && typeof req.body.logs === 'object' ? req.body.logs : {}

    // Newer updatedAt wins so a re-login from another device cannot clobber fresher server state.
    for (const item of shelves) {
      const meta = parseBookMeta(item)
      if (!meta || !SHELF_STATUSES.includes(item.status)) continue
      const existing = await prisma.userBook.findUnique({
        where: { userId_identifier: { userId: req.user.id, identifier: meta.identifier } },
      })
      const incomingUpdatedAt = item.updatedAt ? new Date(item.updatedAt) : null
      if (existing && incomingUpdatedAt && !Number.isNaN(incomingUpdatedAt.getTime()) && existing.updatedAt >= incomingUpdatedAt) continue
      const finishedAt =
        item.status === 'FINISHED_READING'
          ? existing?.finishedAt ?? (incomingUpdatedAt && !Number.isNaN(incomingUpdatedAt.getTime()) ? incomingUpdatedAt : new Date())
          : null
      await upsertBook(req.user.id, meta, {
        status: item.status,
        finishedAt,
        ...(incomingUpdatedAt && !Number.isNaN(incomingUpdatedAt.getTime()) ? { updatedAt: incomingUpdatedAt } : {}),
      })
    }

    for (const item of progressList) {
      const meta = parseBookMeta(item)
      if (!meta) continue
      const existing = await prisma.userBook.findUnique({
        where: { userId_identifier: { userId: req.user.id, identifier: meta.identifier } },
      })
      const incomingUpdatedAt = item.updatedAt ? new Date(item.updatedAt) : null
      // Strictly-greater: a shelf upserted moments earlier can share this timestamp, and its progress must still apply.
      if (existing && incomingUpdatedAt && !Number.isNaN(incomingUpdatedAt.getTime()) && existing.updatedAt > incomingUpdatedAt) continue
      const effectiveMeta = existing
        ? {
            ...meta,
            genresJson:
              safeJsonParse(existing.genresJson, []).length > safeJsonParse(meta.genresJson, []).length
                ? existing.genresJson
                : meta.genresJson,
            coverUrl: meta.coverUrl || existing.coverUrl,
          }
        : meta
      await upsertBook(req.user.id, effectiveMeta, {
        ...parseProgressFields(item),
        ...(!existing ? { status: 'CURRENTLY_READING' } : {}),
        ...(incomingUpdatedAt && !Number.isNaN(incomingUpdatedAt.getTime()) ? { updatedAt: incomingUpdatedAt } : {}),
      })
    }

    for (const [date, seconds] of Object.entries(logs).slice(0, 2000)) {
      if (!DATE_KEY_RE.test(date)) continue
      const value = toCappedInt(seconds, 0, 86400, 0)
      if (value <= 0) continue
      const existing = await prisma.listeningLog.findUnique({
        where: { userId_date: { userId: req.user.id, date } },
      })
      // Max (not sum) keeps repeated merges idempotent.
      const merged = Math.max(existing?.seconds ?? 0, value)
      if (existing) {
        if (merged !== existing.seconds) {
          await prisma.listeningLog.update({ where: { id: existing.id }, data: { seconds: merged } })
        }
      } else {
        await prisma.listeningLog.create({ data: { userId: req.user.id, date, seconds: merged } })
      }
    }

    const books = await prisma.userBook.findMany({
      where: { userId: req.user.id },
      orderBy: { updatedAt: 'desc' },
    })
    const logRows = await prisma.listeningLog.findMany({ where: { userId: req.user.id } })
    const mergedLogs = {}
    for (const row of logRows) mergedLogs[row.date] = row.seconds
    res.json({ books: books.map(serializeBook), logs: mergedLogs })
  } catch (err) {
    next(err)
  }
})
