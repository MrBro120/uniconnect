import { LogoMark } from '@/components/Logo'

// Shown while a page loads: the UniConnect mark gently breathes inside a soft ring.
export default function Loading() {
  const card = <div className="aspect-[3/4] animate-pulse rounded-xl bg-slate-100" />
  return (
    <div className="mx-auto max-w-7xl px-3 pt-6 sm:px-4" aria-busy="true" aria-label="Loading">
      <div className="flex flex-col items-center py-6" role="status">
        <div className="relative flex h-20 w-20 items-center justify-center">
          <span className="absolute inset-0 animate-ping rounded-3xl bg-brand-600/15" />
          <span className="absolute inset-1 rounded-3xl border-2 border-gold-500/40" />
          <LogoMark size={56} className="relative animate-pulse" />
        </div>
        <p className="mt-3 text-sm font-semibold text-slate-500">Loading…</p>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:gap-4 md:grid-cols-4">{card}{card}{card}{card}</div>
    </div>
  )
}
