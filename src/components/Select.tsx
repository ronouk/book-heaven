import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '../lib/cn'

export type SelectOption = { value: string; label: string }

/**
 * Themed replacement for the native <select> (whose popup is OS-styled and
 * ignores the app theme). Trigger keeps the pill look of the old select;
 * the popup panel matches it and closes on outside click, Escape, or pick.
 */
export default function Select({
  id,
  label,
  value,
  options,
  onChange,
  ariaLabel,
  align = 'left',
  className,
}: {
  id?: string
  label?: string
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  ariaLabel?: string
  align?: 'left' | 'right'
  className?: string
}) {
  const labelId = useId()
  const [open, setOpen] = useState(false)
  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  )
  const [activeIndex, setActiveIndex] = useState(selectedIndex)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([])

  const selected = options[selectedIndex]

  // Outside click closes; Escape handled in onKeyDown below.
  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => document.removeEventListener('mousedown', onPointerDown)
  }, [open])

  // Keep keyboard focus on the active option while the panel is open.
  useEffect(() => {
    if (open) optionRefs.current[activeIndex]?.focus({ preventScroll: true })
  }, [open, activeIndex])

  const choose = (index: number) => {
    const option = options[index]
    if (!option) return
    onChange(option.value)
    setOpen(false)
    buttonRef.current?.focus()
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && open) {
      event.preventDefault()
      setOpen(false)
      buttonRef.current?.focus()
      return
    }
    if (!open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault()
      setActiveIndex(selectedIndex)
      setOpen(true)
      return
    }
    if (!open) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((index) => Math.min(options.length - 1, index + 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((index) => Math.max(0, index - 1))
    }
  }

  return (
    <div
      ref={rootRef}
      onKeyDown={onKeyDown}
      className={cn('relative', label && 'flex flex-col gap-1.5', className)}
    >
      {label && (
        <span id={labelId} className="text-xs font-medium text-secondary">
          {label}
        </span>
      )}
      <button
        ref={buttonRef}
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        aria-labelledby={label ? labelId : undefined}
        onClick={() => {
          setActiveIndex(selectedIndex)
          setOpen((value) => !value)
        }}
        className={cn(
          'btn-light flex h-10 w-full items-center justify-between gap-2 rounded-full border border-subtle bg-surface pr-5 pl-3 text-sm text-primary transition focus:border-accent focus:ring-2 focus:ring-accent/30 focus:outline-none sm:h-11',
          open && 'border-accent ring-2 ring-accent/30',
        )}
      >
        <span className="truncate">{selected?.label ?? ''}</span>
        <ChevronDown
          className={cn(
            'h-4 w-4 shrink-0 text-muted transition-transform',
            open && 'rotate-180',
          )}
        />
      </button>
      {open && (
        <div
          role="listbox"
          aria-label={ariaLabel ?? label}
          className={cn(
            'thin-scroll menu-pop absolute top-[calc(100%+6px)] z-40 max-h-64 w-max min-w-full max-w-[85vw] overflow-y-auto rounded-2xl border border-subtle bg-surface p-1 shadow-xl',
            align === 'right' ? 'right-0' : 'left-0',
          )}
        >
          {options.map((option, index) => {
            const isSelected = option.value === value
            return (
              <button
                key={option.value}
                ref={(el) => {
                  optionRefs.current[index] = el
                }}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => choose(index)}
                onMouseEnter={() => setActiveIndex(index)}
                className={cn(
                  'btn-light flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm whitespace-nowrap transition-colors',
                  index === activeIndex && 'bg-elevated',
                  isSelected ? 'font-semibold text-accent' : 'text-primary',
                )}
              >
                <span className="truncate">{option.label}</span>
                {isSelected && <Check className="h-4 w-4 shrink-0" />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
