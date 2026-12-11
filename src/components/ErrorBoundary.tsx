import { Component, type ReactNode } from 'react'

/**
 * Page-level safety net: a render error in a page shows a recoverable fallback
 * (header/footer/nav stay alive) instead of a blank screen. AppShell keys the
 * boundary by pathname, so navigating away resets it.
 */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  render() {
    if (this.state.hasError) {
      return (
        <section className="mx-auto flex max-w-xl flex-col items-start gap-3 py-16" role="alert">
          <h1 className="font-serif text-2xl sm:text-3xl font-bold">Something went wrong</h1>
          <p className="text-secondary">This page hit an error. Your library and downloads are safe.</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="btn-light min-h-10 sm:min-h-11 md:min-h-12 rounded-full bg-accent px-4 sm:px-6 text-sm font-semibold text-white transition hover:bg-accent-hover"
          >
            Reload page
          </button>
        </section>
      )
    }
    return this.props.children
  }
}
