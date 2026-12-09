import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { cn } from '../lib/cn'
import Logo from './Logo'

function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return online
}

const FOOTER_LINKS = [
  { to: '/', label: 'Discover' },
  { to: '/browse', label: 'Browse' },
  { to: '/library', label: 'My Library' },
  { to: '/stats', label: 'Stats' },
]

export default function Footer() {
  const online = useOnline()

  return (
    <footer className="border-t border-subtle">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-4 py-8 text-sm text-secondary md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2.5">
            <Logo className="h-6 text-muted" />
            <span className="font-serif font-semibold text-primary">Book Heaven</span>
          </div>
          <p className="max-w-md">
            Free public-domain audiobooks from LibriVox, Internet Archive, and Open Library.
          </p>
        </div>

        <nav className="flex flex-wrap items-center gap-x-5 gap-y-2" aria-label="Footer">
          {FOOTER_LINKS.map((link) => (
            <Link key={link.to} to={link.to} className="flex min-h-11 items-center transition hover:text-primary">
              {link.label}
            </Link>
          ))}
          <span
            className="flex min-h-11 items-center gap-2"
            role="status"
            aria-label={online ? 'Online' : 'Offline mode'}
          >
            <span className={cn('h-2 w-2 rounded-full', online ? 'bg-success' : 'bg-streak')} />
            {online ? 'Online' : 'Offline mode'}
          </span>
        </nav>
      </div>
    </footer>
  )
}
