import { useEffect, useId, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { UserRound } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { startGoogleSignIn, useAuth } from '../lib/auth'

type GateKind = 'stats' | 'library' | 'shelf'

const COPY: Record<
  GateKind,
  { heading: string; placeholder: string; title: string; description: string }
> = {
  stats: {
    heading: 'Statistics',
    placeholder: 'Sign in to view your listening stats.',
    title: 'Sign in to see your stats',
    description:
      'Your listening stats are saved to your account, so your streaks, goals, and reading history stay preserved and in sync across devices. You can keep listening as a guest, but signing in will merge your reading-habit statistics across devices, so nothing you\'ve listened to here is lost.',
  },
  library: {
    heading: 'My Library',
    placeholder: 'Sign in to view your library.',
    title: 'Sign in to see your library',
    description:
      'Your bookshelves are saved to your account, so your reading history stays preserved and in sync across devices. You can keep browsing and listening as a guest, but signing in will merge this device\'s shelves into your account, so your library follows you everywhere.',
  },
  shelf: {
    heading: 'My Bookshelf',
    placeholder: 'Sign in to use your bookshelf.',
    title: 'Sign in to use your bookshelf',
    description:
      'Your bookshelves are saved to your account, so your reading list stays preserved and in sync across devices. Sign in to add this book to your library — you can keep browsing and listening as a guest in the meantime.',
  },
}

export function SignInDialog({
  kind,
  open,
  onClose,
}: {
  kind: GateKind
  open: boolean
  onClose: () => void
}) {
  const titleId = useId()
  const descId = useId()
  const { firebaseConfigured, loading: authLoading } = useAuth()
  const [signingIn, setSigningIn] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const copy = COPY[kind]

  useEffect(() => {
    if (!open) return
    setSigningIn(false)
    setError(null)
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

  const handleSignIn = () => {
    if (signingIn || authLoading) return
    if (!firebaseConfigured) {
      setError('Google sign-in is not configured yet. Add the Firebase web config to continue.')
      return
    }
    setSigningIn(true)
    setError(null)
    void startGoogleSignIn().then((result) => {
      // On success the gate swaps this dialog for the page as soon as auth
      // state updates; only failures/cancels re-enable the button here.
      if (!result.ok) {
        setSigningIn(false)
        if (result.error) setError(`Sign-in failed: ${result.error}`)
      }
    })
  }

  // Portal to <body> for the same reason as ConfirmDialog: fixed positioning
  // must be relative to the viewport, never to a blurred ancestor.
  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descId}
    >
      <button type="button" aria-label="Close sign-in prompt" onClick={onClose} className="absolute inset-0 bg-black/50" />
      <div className="relative w-full max-w-sm rounded-3xl bg-canvas px-5 py-6 shadow-2xl">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-accent/10 text-accent">
          <UserRound className="h-6 w-6" />
        </div>
        <h2 id={titleId} className="mt-4 font-serif text-xl font-bold">
          {copy.title}
        </h2>
        <p id={descId} className="mt-2 text-sm leading-relaxed text-secondary">
          {copy.description}
        </p>
        {error && (
          <p className="mt-3 text-sm text-streak" role="alert">
            {error}
          </p>
        )}
        <div className="mt-6 flex flex-col gap-3">
          <button
            type="button"
            autoFocus={firebaseConfigured}
            disabled={signingIn || authLoading || !firebaseConfigured}
            onClick={handleSignIn}
            className="btn-light flex min-h-10 sm:min-h-11 md:min-h-12 w-full items-center justify-center gap-2 rounded-full bg-accent px-4 sm:px-5 text-sm font-semibold text-white transition hover:bg-accent-hover disabled:cursor-default disabled:opacity-60"
          >
            <UserRound className="h-5 w-5" />
            {signingIn ? 'Signing in…' : 'Sign in with Google'}
          </button>
          <button
            type="button"
            autoFocus={!firebaseConfigured}
            onClick={onClose}
            className="btn-light flex min-h-10 sm:min-h-11 md:min-h-12 w-full items-center justify-center rounded-full border border-subtle bg-surface px-4 sm:px-5 text-sm font-semibold text-primary transition hover:bg-elevated"
          >
            Maybe later
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

/**
 * Library and Stats live in the account: signed-out visitors get a sign-in
 * dialog instead of the page (this also covers direct links and bookmarks).
 */
export default function AuthGate({ kind, children }: { kind: GateKind; children: ReactNode }) {
  const { user, loading } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const copy = COPY[kind]

  // A non-'default' location key means the visitor arrived via in-app
  // navigation, so dismissing the dialog returns to the page they came
  // from; a direct load/bookmark has no in-app page to return to.
  const handleClose = () =>
    location.key !== 'default' ? navigate(-1) : navigate('/', { replace: true })

  if (loading) {
    return (
      <div className="py-16 text-sm text-secondary" role="status">
        Checking sign-in…
      </div>
    )
  }

  if (!user) {
    return (
      <>
        <section className="mx-auto flex max-w-xl flex-col items-start gap-3 py-16">
          <h1 className="font-serif text-2xl sm:text-3xl font-bold">{copy.heading}</h1>
          <p className="text-secondary">{copy.placeholder}</p>
        </section>
        <SignInDialog kind={kind} open onClose={handleClose} />
      </>
    )
  }

  return children
}
