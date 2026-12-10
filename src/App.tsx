import { lazy } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import AppShell from './components/AppShell'
import AuthSync from './components/AuthSync'
import AuthGate from './components/AuthGate'
import HomePage from './pages/HomePage'
import NotFoundPage from './pages/NotFoundPage'
import PlayerProvider from './player/PlayerContext'

// Lazy routes keep the landing bundle small; src/lib/prefetch.ts warms these
// chunks during idle time / on link intent so navigation stays instant.
const AboutPage = lazy(() => import('./pages/AboutPage'))
const BrowsePage = lazy(() => import('./pages/BrowsePage'))
const BookDetailPage = lazy(() => import('./pages/BookDetailPage'))
const LibraryPage = lazy(() => import('./pages/LibraryPage'))
const StatsPage = lazy(() => import('./pages/StatsPage'))

export default function App() {
  return (
    <PlayerProvider>
      <AuthSync />
      <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '') || undefined}>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<HomePage />} />
            <Route path="browse" element={<BrowsePage />} />
            <Route path="book/:identifier" element={<BookDetailPage />} />
            <Route
              path="library"
              element={
                <AuthGate kind="library">
                  <LibraryPage />
                </AuthGate>
              }
            />
            <Route
              path="stats"
              element={
                <AuthGate kind="stats">
                  <StatsPage />
                </AuthGate>
              }
            />
            <Route path="about" element={<AboutPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </PlayerProvider>
  )
}
