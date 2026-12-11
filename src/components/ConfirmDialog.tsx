import { useEffect, useId } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '../lib/cn'

export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  destructive = false,
  onConfirm,
  onClose,
}: {
  open: boolean
  title: string
  message: string
  confirmLabel: string
  destructive?: boolean
  onConfirm: () => void
  onClose: () => void
}) {
  const titleId = useId()
  const descId = useId()

  useEffect(() => {
    if (!open) return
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

  // Portal to <body>: the sign-out dialog renders inside <header class="glass">,
  // whose backdrop-filter would otherwise trap `fixed` positioning inside the
  // header box and push the dialog off the top of the screen.
  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descId}
    >
      <button type="button" aria-label="Cancel" onClick={onClose} className="absolute inset-0 bg-black/50" />
      <div className="relative w-full max-w-sm rounded-3xl bg-canvas px-5 py-5 shadow-2xl">
        <h2 id={titleId} className="font-serif text-xl font-bold">
          {title}
        </h2>
        <p id={descId} className="mt-2 text-sm leading-relaxed text-secondary">
          {message}
        </p>
        <div className="mt-5 flex gap-3">
          <button
            type="button"
            autoFocus
            onClick={onClose}
            className="btn-light flex min-h-10 sm:min-h-11 md:min-h-12 flex-1 items-center justify-center rounded-full border border-subtle bg-surface px-4 text-sm font-semibold text-primary transition hover:bg-elevated"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={cn(
              'btn-light flex min-h-10 sm:min-h-11 md:min-h-12 flex-1 items-center justify-center rounded-full px-4 text-sm font-semibold transition',
              destructive
                ? 'bg-streak text-black hover:opacity-90'
                : 'bg-accent text-white hover:bg-accent-hover',
            )}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
