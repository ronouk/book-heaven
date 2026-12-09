import { Router } from 'express'
import { requireAuth } from '../auth.js'
import { prisma } from '../db.js'
import { DATE_KEY_RE, safeJsonParse, toCappedInt } from '../validate.js'

export const statsRouter = Router()

const STREAK_THRESHOLD_SECONDS = 600
const HEARTBEAT_CAP_SECONDS = 60

function addDaysToKey(dateKey, deltaDays) {
  const [year, month, day] = dateKey.split('-').map(Number)
  const date = new Date(Date.UTC(year, (month ?? 1) - 1, day ?? 1))
  date.setUTCDate(date.getUTCDate() + deltaDays)
  return date.toISOString().slice(0, 10)
}

function utcTodayKey() {
  return new Date().toISOString().slice(0, 10)
}

function computeStreaks(logMap, anchor) {
  const qualifies = (key) => (logMap[key] ?? 0) >= STREAK_THRESHOLD_SECONDS
  let cursor = qualifies(anchor) ? anchor : addDaysToKey(anchor, -1)
  let current = 0
  while (qualifies(cursor)) {
    current += 1
    cursor = addDaysToKey(cursor, -1)
  }
  let longest = 0
  for (const day of Object.keys(logMap).sort()) {
    if (!qualifies(day) || qualifies(addDaysToKey(day, -1))) continue
    let run = 0
    let walker = day
    while (qualifies(walker)) {
      run += 1
      walker = addDaysToKey(walker, 1)
    }
    longest = Math.max(longest, run)
  }
  return { current, longest: Math.max(longest, current) }
}

function topCounts(values, limit = 5) {
  const counts = new Map()
  for (const value of values) {
    const label = String(value).trim()
    if (label) counts.set(label, (counts.get(label) ?? 0) + 1)
  }
  return [...counts.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, limit)
}

statsRouter.post('/heartbeat', requireAuth, async (req, res, next) => {
  try {
    const seconds = Math.min(HEARTBEAT_CAP_SECONDS, toCappedInt(req.body?.seconds, 0, HEARTBEAT_CAP_SECONDS, 0))
    const date = DATE_KEY_RE.test(req.body?.dateKey ?? '') ? req.body.dateKey : utcTodayKey()
    if (seconds <= 0) return res.json({ ok: true, date, seconds: 0 })
    const row = await prisma.listeningLog.upsert({
      where: { userId_date: { userId: req.user.id, date } },
      create: { userId: req.user.id, date, seconds },
      update: { seconds: { increment: seconds } },
    })
    res.json({ ok: true, date, seconds: row.seconds })
  } catch (err) {
    next(err)
  }
})

statsRouter.get('/summary', requireAuth, async (req, res, next) => {
  try {
    const [logRows, books] = await Promise.all([
      prisma.listeningLog.findMany({ where: { userId: req.user.id } }),
      prisma.userBook.findMany({ where: { userId: req.user.id } }),
    ])

    const logMap = {}
    for (const row of logRows) logMap[row.date] = row.seconds

    const sortedDates = Object.keys(logMap).sort()
    const anchor = sortedDates.length > 0 ? sortedDates[sortedDates.length - 1] : utcTodayKey()
    const streaks = computeStreaks(logMap, anchor)
    const totalSeconds = Object.values(logMap).reduce((sum, s) => sum + s, 0)

    let last30Seconds = 0
    for (let i = 0; i < 30; i += 1) last30Seconds += logMap[addDaysToKey(anchor, -i)] ?? 0

    const heatmap = []
    for (let offset = 364; offset >= 0; offset -= 1) {
      const date = addDaysToKey(anchor, -offset)
      heatmap.push({ date, seconds: logMap[date] ?? 0 })
    }

    const monthlyMinutes = []
    const [anchorYear, anchorMonth] = anchor.split('-').map(Number)
    for (let offset = 11; offset >= 0; offset -= 1) {
      const monthDate = new Date(Date.UTC(anchorYear, (anchorMonth ?? 1) - 1 - offset, 1))
      const key = monthDate.toISOString().slice(0, 7)
      let seconds = 0
      for (const [logKey, value] of Object.entries(logMap)) {
        if (logKey.startsWith(key)) seconds += value
      }
      monthlyMinutes.push({ month: key, minutes: Math.round(seconds / 60) })
    }

    const finished = books.filter((b) => b.status === 'FINISHED_READING')
    const yearCounts = new Map()
    for (const book of finished) {
      const year = (book.finishedAt ?? book.updatedAt).getFullYear()
      yearCounts.set(year, (yearCounts.get(year) ?? 0) + 1)
    }
    const currentYear = new Date().getFullYear()
    if (!yearCounts.has(currentYear)) yearCounts.set(currentYear, 0)
    const booksByYear = [...yearCounts.entries()]
      .map(([year, count]) => ({ year, count }))
      .sort((a, b) => a.year - b.year)

    res.json({
      streak: streaks,
      totalSeconds,
      averageDailyMinutesLast30: last30Seconds / 30 / 60,
      finishedCount: finished.length,
      booksByYear,
      monthlyMinutes,
      heatmap,
      topGenres: topCounts(books.flatMap((b) => safeJsonParse(b.genresJson, []))),
      topAuthors: topCounts(books.map((b) => b.author)),
      preferences: { dailyMinutes: req.user.dailyMinutes, yearlyBooks: req.user.yearlyBooks },
    })
  } catch (err) {
    next(err)
  }
})
