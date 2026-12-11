import { BarChart3, BookAudio, Compass, Home } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { cn } from '../lib/cn'
import { prefetchBrowse, prefetchRoute, type PrefetchRoute } from '../lib/prefetch'

const TABS = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/browse', label: 'Browse', icon: Compass, end: false },
  { to: '/library', label: 'Library', icon: BookAudio, end: false },
  { to: '/stats', label: 'Stats', icon: BarChart3, end: false },
]

// Same intent warming as the desktop header nav (focus fires just before a
// tap navigates, which still dedupes against the router's own lazy load).
const ROUTE_BY_PATH: Record<string, PrefetchRoute> = {
  '/browse': 'browse',
  '/library': 'library',
  '/stats': 'stats',
}

function warmTab(to: string): void {
  const route = ROUTE_BY_PATH[to]
  if (!route) return
  prefetchRoute(route)
  if (route === 'browse') prefetchBrowse()
}

export default function BottomNav() {
  return (
    <nav
      className="glass fixed inset-x-0 bottom-0 z-40 h-[60px] border-t border-subtle pb-[env(safe-area-inset-bottom)] md:hidden"
      aria-label="Mobile"
    >
      <div className="grid h-full grid-cols-4">
        {TABS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onMouseEnter={() => warmTab(to)}
            onFocus={() => warmTab(to)}
            className={({ isActive }) =>
              cn(
                'menu-glow menu-glow-inset flex min-h-10 sm:min-h-11 flex-col items-center justify-center gap-0.5 text-[0.6875rem] font-medium transition',
                isActive ? 'text-accent' : 'text-muted hover:text-primary',
              )
            }
          >
            <Icon className="h-5 w-5" />
            {label}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
