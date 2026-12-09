import { BrowserRouter, Route, Routes } from 'react-router-dom'
import AppShell from './components/AppShell'
import AuthSync from './components/AuthSync'
import BookDetailPage from './pages/BookDetailPage'
import BrowsePage from './pages/BrowsePage'
import HomePage from './pages/HomePage'
import LibraryPage from './pages/LibraryPage'
import PlaceholderPage from './pages/PlaceholderPage'
import StatsPage from './pages/StatsPage'
import PlayerProvider from './player/PlayerContext'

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
            <Route path="library" element={<LibraryPage />} />
            <Route path="stats" element={<StatsPage />} />
            <Route path="*" element={<PlaceholderPage title="Page not found" step="This page does not exist in Book Heaven." />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </PlayerProvider>
  )
}
