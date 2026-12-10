import { useState } from 'react'
import { Download, LogOut, Moon, Search, Sun, UserRound } from 'lucide-react'
import { Link, NavLink } from 'react-router-dom'
import { usePwaInstall } from '../hooks/usePwaInstall'
import { useTheme } from '../hooks/useTheme'
import { logout, startGoogleSignIn, useAuth } from '../lib/auth'
import { cn } from '../lib/cn'
import { prefetchBrowse, prefetchRoute, type PrefetchRoute } from '../lib/prefetch'
import { useGoals } from '../lib/stats'
import ConfirmDialog from './ConfirmDialog'
import Logo from './Logo'
import SearchBar from './SearchBar'

const DESKTOP_LINKS = [
  { to: '/', label: 'Discover', end: true },
  { to: '/browse', label: 'Browse', end: false },
  { to: '/library', label: 'My Library', end: false },
  { to: '/stats', label: 'Stats', end: false },
]

// Hover/focus intent warms the target route (and Browse's default search),
// so the click lands on an already-loaded page.
const ROUTE_BY_PATH: Record<string, PrefetchRoute> = {
  '/browse': 'browse',
  '/library': 'library',
  '/stats': 'stats',
}

function warmNavLink(to: string): void {
  const route = ROUTE_BY_PATH[to]
  if (!route) return
  prefetchRoute(route)
  if (route === 'browse') prefetchBrowse()
}

export default function Header() {
  const { theme, toggleTheme } = useTheme()
  const { canInstall, promptInstall } = usePwaInstall()
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false)
  const { user, firebaseConfigured, loading: authLoading } = useAuth()
  const goals = useGoals()
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [signInNotice, setSignInNotice] = useState<string | null>(null)
  const [confirmSignOut, setConfirmSignOut] = useState(false)

  const handleSignIn = () => {
    if (authLoading) return
    if (!firebaseConfigured) {
      setSignInNotice('Google sign-in is not configured yet. Fill in src/lib/firebaseConfig.ts with your Firebase web app config.')
      return
    }
    void startGoogleSignIn().then((result) => {
      if (!result.ok && result.error) setSignInNotice(`Sign-in failed: ${result.error}`)
    })
  }

  const handleLogout = () => {
    setUserMenuOpen(false)
    setConfirmSignOut(true)
  }

  const iconButton =
    'flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-full text-secondary transition hover:bg-elevated hover:text-primary'

  return (
    <header className="glass sticky top-0 z-40 border-b border-subtle">
      <div className="mx-auto flex h-14 w-full max-w-7xl items-center gap-2 px-4 md:h-16 md:gap-4">
        <Link to="/" className="flex min-h-10 sm:min-h-11 items-center gap-2.5" aria-label="Book Heaven home">
          <Logo className="h-8" />
          <span className="font-serif text-lg font-bold whitespace-nowrap text-primary">Book Heaven</span>
        </Link>

        <SearchBar className="mx-auto hidden max-w-xl flex-1 md:block" />

        <nav className="ml-auto hidden items-center gap-1 lg:flex" aria-label="Primary">
          {DESKTOP_LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              onMouseEnter={() => warmNavLink(link.to)}
              onFocus={() => warmNavLink(link.to)}
              className={({ isActive }) =>
                cn(
                  'menu-glow flex min-h-10 sm:min-h-11 items-center rounded-full px-3 text-sm font-medium transition',
                  isActive ? 'text-accent' : 'text-secondary hover:bg-elevated hover:text-primary',
                )
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1 lg:ml-0">
          <button
            type="button"
            onClick={() => setMobileSearchOpen((open) => !open)}
            aria-label="Toggle search"
            aria-expanded={mobileSearchOpen}
            className={cn(iconButton, 'menu-glow md:hidden')}
          >
            <Search className="h-5 w-5" />
          </button>

          {canInstall && (
            <button
              type="button"
              onClick={promptInstall}
              className="menu-glow flex h-10 items-center gap-2 rounded-full px-3 text-sm font-medium text-accent transition hover:bg-elevated max-sm:px-2 sm:h-11"
            >
              <Download className="h-5 w-5" />
              <span className="hidden sm:inline">Install app</span>
            </button>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            aria-pressed={theme === 'dark'}
            title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className={cn(iconButton, 'theme-toggle border border-subtle bg-elevated hover:border-accent')}
          >
            <span key={theme} className="theme-icon-in">
              {theme === 'dark' ? (
                <Sun className="h-5 w-5 text-streak" />
              ) : (
                <Moon className="h-5 w-5 text-accent" />
              )}
            </span>
          </button>

          {user ? (
            <div
              className="relative"
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setUserMenuOpen(false)
              }}
            >
              <button
                type="button"
                onClick={() => setUserMenuOpen((open) => !open)}
                aria-haspopup="menu"
                aria-expanded={userMenuOpen}
                aria-label={`Account menu for ${user.name ?? user.email ?? 'your account'}`}
                className="menu-glow flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-full border border-subtle bg-elevated transition hover:border-accent"
              >
                {user.avatarUrl ? (
                  <span className="absolute inset-0 overflow-hidden rounded-full">
                    <img src={user.avatarUrl} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" />
                  </span>
                ) : (
                  <span className="text-sm font-bold text-accent">
                    {(user.name ?? user.email ?? '?').trim().charAt(0).toUpperCase()}
                  </span>
                )}
              </button>
              {userMenuOpen && (
                <div
                  role="menu"
                  className="absolute top-[calc(100%+8px)] right-0 z-50 w-[268px] max-w-[calc(100vw-2rem)] rounded-2xl border border-subtle bg-surface p-4 shadow-xl"
                >
                  <p className="truncate text-sm font-semibold">{user.name ?? 'Book Heaven member'}</p>
                  {user.email && <p className="truncate text-xs text-muted">{user.email}</p>}
                  <p className="tabular mt-3 text-xs text-secondary">
                    Daily goal: {goals.dailyMinutes} mins • Yearly: {goals.yearlyBooks} books
                  </p>
                  <Link
                    to="/stats"
                    onClick={() => setUserMenuOpen(false)}
                    className="menu-glow mt-3 flex min-h-10 sm:min-h-11 items-center rounded-full border border-subtle px-4 text-sm font-medium text-secondary transition hover:bg-elevated hover:text-primary"
                  >
                    My statistics
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="menu-glow mt-2 flex min-h-10 sm:min-h-11 w-full items-center gap-2 rounded-full px-4 text-sm font-medium text-secondary transition hover:bg-elevated hover:text-primary"
                  >
                    <LogOut className="h-4 w-4" /> Sign out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div
              className="relative"
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setUserMenuOpen(false)
              }}
            >
              <button
                type="button"
                onClick={() => setUserMenuOpen((open) => !open)}
                aria-haspopup="menu"
                aria-expanded={userMenuOpen}
                aria-label="Account menu"
                className={cn(iconButton, 'menu-glow border border-subtle bg-elevated')}
              >
                <UserRound className="h-5 w-5" />
              </button>
              {userMenuOpen && (
                <div
                  role="menu"
                  className="absolute top-[calc(100%+8px)] right-0 z-50 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-subtle bg-surface p-4 shadow-xl"
                >
                  <p className="text-sm font-semibold">Browsing as guest</p>
                  <p className="mt-1 text-xs text-muted">
                    Listen without an account. Sign in to keep your bookshelf and stats synced across devices.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false)
                      handleSignIn()
                    }}
                    className="menu-glow mt-3 flex min-h-10 w-full items-center justify-center rounded-full bg-accent px-4 text-sm font-semibold text-white transition hover:bg-accent-hover sm:min-h-11"
                  >
                    Sign in with Google
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {signInNotice && (
        <p className="border-t border-subtle px-4 py-2 text-xs text-secondary" role="status">
          {signInNotice}
        </p>
      )}

      {mobileSearchOpen && (
        <div className="border-t border-subtle px-4 py-3 md:hidden">
          <SearchBar autoFocus onSubmitted={() => setMobileSearchOpen(false)} />
        </div>
      )}

      <ConfirmDialog
        open={confirmSignOut}
        title="Sign out?"
        message="You'll be signed out on this device. Your bookshelf and listening history stay saved in your account."
        confirmLabel="Sign out"
        onConfirm={() => {
          setConfirmSignOut(false)
          void logout()
        }}
        onClose={() => setConfirmSignOut(false)}
      />
    </header>
  )
}
