import { useEffect, useRef, useState } from 'react'
import { BarChart3, BookOpen, Languages, Tags, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { prefetchBrowse, type BrowsePrefetchParams } from '../lib/prefetch'
import type { BookSource } from '../lib/archive'

interface StatsSlice {
  label: string
  count: number
  to: string
  prefetch: BrowsePrefetchParams
}

interface CatalogueStatsData {
  total: number
  sources: Array<{ id: BookSource; label: string; count: number }>
  languages: Array<{ code: string; label: string; count: number }>
  categories: Array<{ id: string; label: string; count: number }>
}

/** Counts 0 → value with an ease-out tween once `active` flips (section seen). */
function AnimatedNumber({ value, active, delay = 0 }: { value: number; active: boolean; delay?: number }) {
  const [display, setDisplay] = useState(0)

  useEffect(() => {
    if (!active) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    let timer = 0
    timer = window.setTimeout(() => {
      if (reduced) {
        setDisplay(value)
        return
      }
      const duration = 1200
      const start = performance.now()
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / duration)
        const eased = 1 - Math.pow(1 - t, 3)
        setDisplay(Math.round(value * eased))
        if (t < 1) raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
    }, delay)
    return () => {
      window.clearTimeout(timer)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [active, delay, value])

  return <>{display.toLocaleString('en-US')}</>
}

function StatsGroup({
  title,
  icon: Icon,
  rows,
  active,
}: {
  title: string
  icon: LucideIcon
  rows: StatsSlice[]
  active: boolean
}) {
  const max = Math.max(1, ...rows.map((r) => r.count))
  return (
    <div className="min-w-0">
      <h3 className="flex items-center gap-2 text-xs font-semibold tracking-wider text-secondary uppercase">
        <Icon className="h-4 w-4 text-accent" aria-hidden="true" />
        {title}
      </h3>
      <ul className="mt-3 space-y-1">
        {rows.map((row, i) => (
          <li key={row.label}>
            <Link
              to={row.to}
              onMouseEnter={() => prefetchBrowse(row.prefetch)}
              onFocus={() => prefetchBrowse(row.prefetch)}
              className="btn-light group block rounded-xl px-2 py-1.5"
            >
              <span className="flex items-baseline justify-between gap-3 text-sm">
                <span className="truncate font-medium text-primary transition group-hover:text-accent">{row.label}</span>
                <span className="tabular shrink-0 font-semibold text-secondary">
                  <AnimatedNumber value={row.count} active={active} delay={i * 70} />
                </span>
              </span>
              <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-elevated" aria-hidden="true">
                <span
                  className="block h-full rounded-full bg-accent transition-[width] duration-1000 ease-out"
                  style={{
                    width: active ? `${Math.max(2, Math.round((row.count / max) * 100))}%` : '0%',
                    transitionDelay: `${i * 70}ms`,
                  }}
                />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * Catalogue-wide book counts (total / by source / by language / by category),
 * generated offline once a day into catalogue-stats.json. The JSON is lazy:
 * it is only fetched when this section approaches the viewport, and the
 * count-up/bar animations start on first sight — so it costs nothing until
 * the reader reaches the end of the homepage, and nothing at all in Browse.
 */
export default function CatalogueStats() {
  const ref = useRef<HTMLElement>(null)
  const [near, setNear] = useState(() => typeof IntersectionObserver === 'undefined')
  const [stats, setStats] = useState<CatalogueStatsData | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setNear(true)
          observer.disconnect()
        }
      },
      { rootMargin: '600px 0px 600px 0px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!near || stats || failed) return
    let cancelled = false
    import('../data/catalogue-stats.json')
      .then((mod) => {
        if (!cancelled) setStats(mod.default as unknown as CatalogueStatsData)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [near, stats, failed])

  if (failed) return null

  const active = near && stats !== null

  return (
    <section ref={ref} className="relative mt-12 overflow-hidden rounded-[2rem] border border-subtle bg-surface p-4 sm:mt-16 sm:p-6" aria-label="Catalogue statistics">
      <div aria-hidden="true" className="pointer-events-none absolute -top-32 left-1/3 h-56 w-96 rounded-full bg-accent/10 blur-3xl" />
      <div className="relative">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
            <BarChart3 className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="font-serif text-xl leading-tight font-bold sm:text-2xl">Catalogue by the Numbers</h2>
            <p className="mt-0.5 text-sm text-secondary">
              No noise, no filler — just real audiobooks. Every title here earns its place on your shelf: credited to
              an author, tagged with a category, and long enough to be a proper listen. Tap any row to dive in.
            </p>
          </div>
        </div>

        <p className="tabular mt-6 text-center font-serif text-4xl leading-none font-bold sm:text-5xl" aria-label={stats ? `${stats.total.toLocaleString('en-US')} audiobooks in the catalogue` : undefined}>
          <span aria-hidden="true">{stats ? <AnimatedNumber value={stats.total} active={active} /> : '—'}</span>
        </p>
        <p className="mt-2 text-center text-sm font-medium text-secondary">audiobooks ready to listen — every one a real book</p>

        {stats ? (
          <div className="mt-8 grid grid-cols-1 gap-8 md:grid-cols-3">
            <StatsGroup title="By Source" icon={BookOpen} rows={stats.sources.map((s) => ({ ...s, to: `/browse?source=${s.id}`, prefetch: { source: s.id } }))} active={active} />
            <StatsGroup title="By Language" icon={Languages} rows={stats.languages.map((l) => ({ ...l, to: `/browse?language=${l.code}`, prefetch: { language: l.code } }))} active={active} />
            <StatsGroup title="By Category" icon={Tags} rows={stats.categories.map((c) => ({ ...c, to: `/browse?genre=${c.id}`, prefetch: { genre: c.id } }))} active={active} />
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-8 md:grid-cols-3" aria-hidden="true">
            {[0, 1, 2].map((g) => (
              <div key={g}>
                <div className="h-4 w-28 animate-pulse rounded bg-elevated" />
                <div className="mt-4 space-y-3">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="h-8 animate-pulse rounded-lg bg-elevated" style={{ width: `${92 - i * 9 - g * 4}%` }} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        <p className="mt-8 text-center text-xs leading-relaxed text-muted">
          We are picky on purpose. The Internet Archive holds millions of uploads — stray recordings, clipped
          fragments, and odds and ends that were never meant to be books. To keep your listening experience clean,
          we serve only items with a credited author and at least one category subject attached, and we filter out
          anything that does not measure up as a real audiobook. Even when that subject is one we have not given
          its own shelf yet — those genuine books live proudly under Other Categories below. These counts are
          refreshed daily — a book may sit in more than one category, and books without a language tag are counted
          only in the total above.
        </p>
      </div>
    </section>
  )
}
