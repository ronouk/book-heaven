import { Suspense } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { usePlayer } from '../player/PlayerContext'
import { cn } from '../lib/cn'
import BottomNav from './BottomNav'
import ErrorBoundary from './ErrorBoundary'
import Footer from './Footer'
import Header from './Header'
import MiniPlayer from './player/MiniPlayer'
import PlayerSheet from './player/PlayerSheet'
import { BookGridSkeleton } from './Skeletons'

export default function AppShell() {
  const { book } = usePlayer()
  const location = useLocation()

  return (
    <div className="flex min-h-dvh flex-col">
      <Header />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-6 pb-16 md:pb-12">
        <ErrorBoundary key={location.pathname}>
          <Suspense fallback={<BookGridSkeleton count={12} />}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>
      <Footer />
      {/* Spacer clears the fixed mobile tab bar, plus the mini-player when one is loaded. */}
      <div
        className={cn('shrink-0', book ? 'h-[150px] md:h-[92px]' : 'h-[60px] md:h-0')}
        aria-hidden="true"
      />
      <MiniPlayer />
      <PlayerSheet />
      <BottomNav />
    </div>
  )
}
