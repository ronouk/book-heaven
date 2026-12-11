import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { BookOpen, Clock, Flame, Gauge, Settings, Trophy, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { mergeGuestData, savePreferences, useAuth } from '../lib/auth'
import { formatDurationLong } from '../lib/format'
import { useListeningLogs } from '../lib/listening'
import { useAllShelves } from '../lib/localShelves'
import {
  averageDailyMinutesLast30,
  booksFinishedByYear,
  computeStreaks,
  formatDateLong,
  getGoals,
  heatmapDays,
  monthlyMinutes,
  setGoals,
  topCounts,
  totalListenedSeconds,
  useGoals,
  type TopCount,
} from '../lib/stats'
import { cn } from '../lib/cn'

const DAILY_OPTIONS = [15, 30, 45, 60, 120]
const YEARLY_OPTIONS = [3, 6, 12, 24, 52]

function KpiCard({
  icon,
  label,
  value,
  sub,
}: {
  icon: ReactNode
  label: string
  value: string
  sub?: string
}) {
  return (
    <div className="rounded-2xl border border-subtle bg-surface p-4">
      <div className="flex items-center gap-2 text-xs font-medium text-secondary">
        <span className="text-accent">{icon}</span> {label}
      </div>
      <p className="tabular mt-2 font-serif text-2xl sm:text-3xl font-bold">{value}</p>
      {sub && <p className="mt-1 text-xs text-muted">{sub}</p>}
    </div>
  )
}

function SectionCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-2xl border border-subtle bg-surface p-4 md:p-5">
      <h2 className="text-sm font-semibold">{title}</h2>
      <div className="mt-4 min-w-0">{children}</div>
    </section>
  )
}

function VerticalBars({
  data,
  unit,
}: {
  data: Array<{ label: string; value: number; tooltip: string }>
  unit: string
}) {
  const max = Math.max(...data.map((d) => d.value), 0)
  if (data.length === 0) return <p className="text-sm text-secondary">No data yet.</p>
  return (
    <div>
      <div className="flex h-36 items-end gap-1.5" role="img" aria-label={`Bar chart in ${unit}`}>
        {data.map((d) => (
          <div key={d.label} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1" title={d.tooltip}>
            {d.value === max && max > 0 && (
              <span className="tabular text-[0.625rem] font-semibold text-secondary">{d.value}</span>
            )}
            <div
              className="w-full max-w-8 rounded-t bg-accent"
              style={{ height: `${max > 0 ? Math.max(6, (d.value / max) * 104) : 4}px`, opacity: d.value === 0 ? 0.25 : 1 }}
            />
            <span className="tabular truncate text-[0.625rem] text-muted">{d.label}</span>
          </div>
        ))}
      </div>
      <p className="tabular mt-1 text-right text-[0.6875rem] text-muted">max {max} {unit}</p>
    </div>
  )
}

function TopList({ items, emptyText }: { items: TopCount[]; emptyText: string }) {
  const max = Math.max(...items.map((i) => i.count), 0)
  if (items.length === 0) return <p className="text-sm text-secondary">{emptyText}</p>
  return (
    <ul className="flex flex-col gap-2.5">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-3">
          <span className="min-w-0 flex-1 truncate text-sm text-secondary" title={item.label}>
            {item.label}
          </span>
          <span className="h-2.5 w-24 overflow-hidden rounded-full bg-elevated sm:w-32" aria-hidden="true">
            <span className="block h-full rounded-full bg-accent" style={{ width: `${max > 0 ? (item.count / max) * 100 : 0}%` }} />
          </span>
          <span className="tabular w-6 text-right text-sm font-medium">{item.count}</span>
        </li>
      ))}
    </ul>
  )
}

function heatmapLevelClass(seconds: number): string {
  const minutes = seconds / 60
  if (minutes <= 0) return 'bg-elevated'
  if (minutes <= 15) return 'bg-accent/30'
  if (minutes <= 45) return 'bg-accent/60'
  return 'bg-accent'
}

function GoalModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user } = useAuth()
  const [daily, setDaily] = useState(() => getGoals().dailyMinutes)
  const [yearly, setYearly] = useState(() => getGoals().yearlyBooks)
  const [syncError, setSyncError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    const current = getGoals()
    setDaily(current.dailyMinutes)
    setYearly(current.yearlyBooks)
    setSyncError(null)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
    }
  }, [open, onClose])

  if (!open) return null

  const chip = (selected: boolean) =>
    cn(
      'btn-light tabular flex min-h-10 sm:min-h-11 items-center rounded-full border px-4 text-sm font-medium transition',
      selected
        ? 'border-accent bg-accent text-white'
        : 'border-subtle bg-surface text-secondary hover:text-primary',
    )

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center" role="dialog" aria-modal="true" aria-label="Goal settings">
      <button type="button" aria-label="Close goal settings" onClick={onClose} className="absolute inset-0 bg-black/50" />
      <div className="relative w-full max-w-md rounded-t-3xl bg-canvas px-5 pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl md:rounded-3xl">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-xl font-bold">Goal settings</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="btn-light flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full text-secondary transition hover:bg-elevated hover:text-primary"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <h3 className="mt-5 text-sm font-semibold">Daily listening goal</h3>
        <div className="mt-2 flex flex-wrap gap-2">
          {DAILY_OPTIONS.map((minutes) => (
            <button key={minutes} type="button" aria-pressed={daily === minutes} onClick={() => setDaily(minutes)} className={chip(daily === minutes)}>
              {minutes} mins
            </button>
          ))}
        </div>

        <h3 className="mt-6 text-sm font-semibold">Yearly books goal</h3>
        <div className="mt-2 flex flex-wrap gap-2">
          {YEARLY_OPTIONS.map((books) => (
            <button key={books} type="button" aria-pressed={yearly === books} onClick={() => setYearly(books)} className={chip(yearly === books)}>
              {books} books
            </button>
          ))}
        </div>

        {syncError && (
          <p className="mt-4 text-sm text-streak" role="alert">
            {syncError}
          </p>
        )}
        <button
          type="button"
          onClick={() => {
            const goals = { dailyMinutes: daily, yearlyBooks: yearly }
            setGoals(goals)
            if (!user) {
              onClose()
              return
            }
            void savePreferences(goals).then((ok) => {
              if (ok) {
                onClose()
              } else {
                setSyncError('Saved on this device, but could not sync to your account. Check your connection and try again.')
              }
            })
          }}
          className="btn-light mt-7 flex min-h-10 sm:min-h-11 md:min-h-12 w-full items-center justify-center rounded-full bg-accent px-4 sm:px-6 text-sm font-semibold text-white transition hover:bg-accent-hover"
        >
          Save goals
        </button>
      </div>
    </div>
  )
}

export default function StatsPage() {
  const logs = useListeningLogs()
  const shelves = useAllShelves()
  const goals = useGoals()
  const [goalsOpen, setGoalsOpen] = useState(false)
  const { user } = useAuth()
  const userId = user?.id ?? null

  // Opening Stats reconciles this device with the account: unsynced local
  // listening uploads, and changes made on other devices pull down.
  useEffect(() => {
    if (userId) void mergeGuestData()
  }, [userId])

  const streaks = useMemo(() => computeStreaks(logs), [logs])
  const totalSeconds = useMemo(() => totalListenedSeconds(logs), [logs])
  const pace30 = useMemo(() => averageDailyMinutesLast30(logs), [logs])
  const monthly = useMemo(() => monthlyMinutes(logs), [logs])
  const byYear = useMemo(() => booksFinishedByYear(shelves), [shelves])
  const heatmap = useMemo(() => heatmapDays(logs), [logs])
  const topGenres = useMemo(() => topCounts(shelves.flatMap((book) => book.genres)), [shelves])
  const topAuthors = useMemo(() => topCounts(shelves.map((book) => book.author)), [shelves])

  const currentYear = new Date().getFullYear()
  const finishedThisYear = byYear.find((y) => y.year === currentYear)?.count ?? 0
  const yearlyPercent = Math.min(100, Math.round((finishedThisYear / goals.yearlyBooks) * 100))
  const totalMinutes = Math.round(totalSeconds / 60)
  const hasData = totalSeconds > 0 || shelves.length > 0

  return (
    <>
      <section className="flex flex-wrap items-start justify-between gap-3 pt-4 md:pt-8">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold md:text-4xl">Statistics</h1>
          <p className="mt-2 text-sm text-secondary">Streaks count days with at least 10 minutes of listening.</p>
        </div>
        <button
          type="button"
          onClick={() => setGoalsOpen(true)}
          className="btn-light flex min-h-10 sm:min-h-11 items-center gap-2 rounded-full border border-subtle bg-surface px-4 text-sm font-medium text-secondary transition hover:bg-elevated hover:text-primary"
        >
          <Settings className="h-4 w-4" /> Goal settings
        </button>
      </section>

      {!hasData && (
        <div className="mt-6 flex flex-col items-start gap-3 rounded-2xl border border-subtle bg-surface px-5 py-8">
          <h2 className="font-serif text-xl font-bold">No listening yet</h2>
          <p className="text-sm text-secondary">Play any free audiobook and your streak, charts, and heatmap will build up here.</p>
          <Link
            to="/browse"
            className="btn-light flex min-h-10 sm:min-h-11 md:min-h-12 items-center rounded-full bg-accent px-4 sm:px-6 text-sm font-semibold text-white transition hover:bg-accent-hover"
          >
            Browse Catalog
          </Link>
        </div>
      )}

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <KpiCard
          icon={<Flame className="h-4 w-4" />}
          label="Current streak"
          value={`${streaks.current}d`}
          sub={`Longest ${streaks.longest} day${streaks.longest === 1 ? '' : 's'}`}
        />
        <KpiCard
          icon={<Trophy className="h-4 w-4" />}
          label="Longest streak"
          value={`${streaks.longest}d`}
          sub="10+ mins/day"
        />
        <KpiCard
          icon={<BookOpen className="h-4 w-4" />}
          label="Books finished"
          value={String(shelves.filter((b) => b.status === 'FINISHED_READING').length)}
          sub={`${finishedThisYear} of ${goals.yearlyBooks} goal this year`}
        />
        <KpiCard
          icon={<Clock className="h-4 w-4" />}
          label="Total listening"
          value={formatDurationLong(totalSeconds)}
          sub={`${totalMinutes} mins all time`}
        />
        <KpiCard
          icon={<Gauge className="h-4 w-4" />}
          label="Avg pace · 30 days"
          value={`${Math.round(pace30)}m`}
          sub={`Daily goal ${goals.dailyMinutes} mins`}
        />
      </div>

      <div className="mt-3 rounded-2xl border border-subtle bg-surface p-4">
        <div className="flex items-center justify-between text-xs text-secondary">
          <span>{currentYear} reading goal</span>
          <span className="tabular">{finishedThisYear}/{goals.yearlyBooks} books • {yearlyPercent}%</span>
        </div>
        <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-elevated" role="progressbar" aria-valuenow={yearlyPercent} aria-valuemin={0} aria-valuemax={100} aria-label="Yearly books goal progress">
          <div className="h-full rounded-full bg-success" style={{ width: `${yearlyPercent}%` }} />
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <SectionCard title="Listening — last 365 days">
          <div className="-mx-1 overflow-x-auto px-1 pb-1">
            <div className="w-max" style={{ display: 'grid', gridTemplateRows: 'repeat(7, 10px)', gridAutoFlow: 'column', gap: 3 }}>
              {/* Today first (leftmost), then backwards — matches the monthly chart. */}
              {[...heatmap].reverse().map((day) => (
                <span
                  key={day.dateKey}
                  title={`${formatDateLong(day.dateKey)}: ${Math.round(day.seconds / 60)} mins`}
                  aria-label={`${day.dateKey}: ${Math.round(day.seconds / 60)} minutes listened`}
                  className={cn('h-[10px] w-[10px] rounded-[3px]', heatmapLevelClass(day.seconds))}
                />
              ))}
            </div>
          </div>
          <div className="tabular mt-3 flex items-center justify-end gap-1.5 text-[0.6875rem] text-muted">
            <span>Less</span>
            <span className="h-[10px] w-[10px] rounded-[3px] bg-elevated" />
            <span className="h-[10px] w-[10px] rounded-[3px] bg-accent/30" />
            <span className="h-[10px] w-[10px] rounded-[3px] bg-accent/60" />
            <span className="h-[10px] w-[10px] rounded-[3px] bg-accent" />
            <span>More</span>
          </div>
        </SectionCard>

        <SectionCard title="Minutes per month">
          <VerticalBars
            unit="mins"
            data={[...monthly].reverse().map((m) => ({ label: m.label, value: m.minutes, tooltip: `${m.key}: ${m.minutes} mins` }))}
          />
        </SectionCard>

        <SectionCard title="Books finished by year">
          <VerticalBars
            unit="books"
            data={byYear.map((y) => ({ label: String(y.year), value: y.count, tooltip: `${y.year}: ${y.count} books` }))}
          />
        </SectionCard>

        <div className="grid grid-cols-1 min-w-0 gap-4">
          <SectionCard title="Top genres">
            <TopList items={topGenres} emptyText="Genres from your library will appear here." />
          </SectionCard>
          <SectionCard title="Top authors">
            <TopList items={topAuthors} emptyText="Authors from your library will appear here." />
          </SectionCard>
        </div>
      </div>

      <GoalModal open={goalsOpen} onClose={() => setGoalsOpen(false)} />
    </>
  )
}
