import { Link } from 'react-router-dom'
import { prefetchRoute } from '../lib/prefetch'
import Logo from './Logo'

const FOOTER_LINKS = [
  { to: '/', label: 'Discover' },
  { to: '/browse', label: 'Browse' },
  { to: '/library', label: 'My Library' },
  { to: '/stats', label: 'Stats' },
  { to: '/about', label: 'About' },
]

export default function Footer() {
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
            <Link
              key={link.to}
              to={link.to}
              onMouseEnter={() => link.to === '/about' && prefetchRoute('about')}
              onFocus={() => link.to === '/about' && prefetchRoute('about')}
              className="menu-glow -mx-2 flex min-h-10 sm:min-h-11 items-center rounded-full px-2 transition hover:text-primary"
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  )
}
