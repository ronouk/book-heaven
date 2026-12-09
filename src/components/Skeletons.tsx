export function BookCardSkeleton() {
  return (
    <div className="flex flex-col gap-2" aria-hidden="true">
      <div className="aspect-[2/3] w-full animate-pulse rounded-xl bg-elevated" />
      <div className="h-4 w-5/6 animate-pulse rounded bg-elevated" />
      <div className="h-3 w-3/5 animate-pulse rounded bg-elevated" />
      <div className="h-3 w-2/5 animate-pulse rounded bg-elevated" />
    </div>
  )
}

export function BookGridSkeleton({ count = 12 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6" role="status" aria-label="Loading books">
      {Array.from({ length: count }, (_, i) => (
        <BookCardSkeleton key={i} />
      ))}
    </div>
  )
}

export function BookRowSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="flex gap-4 overflow-hidden" role="status" aria-label="Loading books">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="w-36 shrink-0 sm:w-44">
          <BookCardSkeleton />
        </div>
      ))}
    </div>
  )
}
