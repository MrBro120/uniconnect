export default function Loading() {
  const card = <div className="aspect-[3/4] animate-pulse rounded-xl bg-slate-100" />
  return (
    <div className="mx-auto max-w-7xl space-y-5 px-3 pt-4 sm:px-4" aria-busy="true" aria-label="Loading">
      <div className="h-8 w-48 animate-pulse rounded-lg bg-slate-100" />
      <div className="grid grid-cols-2 gap-2.5 sm:gap-4 md:grid-cols-4">
        {card}{card}{card}{card}
      </div>
    </div>
  )
}
