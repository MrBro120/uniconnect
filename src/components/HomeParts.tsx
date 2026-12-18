import Link from 'next/link'
import { ArrowRight, ImageOff, MapPin, Search } from 'lucide-react'
import { formatPrice, timeAgo } from '@/lib/format'
import { mediaUrl } from '@/lib/media'

export function SectionHeader({ title, href, linkLabel = 'See all', icon }: { title: string; href?: string; linkLabel?: string; icon?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-lg font-extrabold text-brand-900 sm:text-xl">
        {icon ?? <span className="h-5 w-1.5 rounded bg-gold-500" />}
        {title}
      </h2>
      {href && (
        <Link href={href} className="flex shrink-0 items-center gap-1 text-sm font-semibold text-brand-600 hover:underline">
          {linkLabel} <ArrowRight size={14} />
        </Link>
      )}
    </div>
  )
}

export function EmptyState({ text, href, cta }: { text: string; href?: string; cta?: string }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
      {text}
      {href && cta && <Link href={href} className="ml-1 font-semibold text-brand-600 hover:underline">{cta}</Link>}
    </div>
  )
}

export interface OpportunityRow {
  key: string
  href: string
  badge: string
  title: string
  description: string | null
  meta: string
  price: string | null
  created_at: string
}

export function OpportunityCard({ o }: { o: OpportunityRow }) {
  return (
    <Link href={o.href} className="flex h-full flex-col rounded-xl border border-slate-200 bg-white p-3.5 transition duration-200 hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.99]">
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-bold text-brand-700">{o.badge}</span>
        <span className="text-[11px] text-slate-400">{timeAgo(o.created_at)}</span>
      </div>
      <h3 className="mt-2 line-clamp-1 font-bold text-slate-900">{o.title}</h3>
      {o.description && <p className="mt-1 line-clamp-2 text-sm text-slate-600">{o.description}</p>}
      <p className="mt-2 truncate text-xs text-slate-500">{o.meta}</p>
      <div className="mt-auto flex items-center justify-between gap-2 pt-3">
        <span className="text-base font-extrabold text-brand-600">{o.price ?? ''}</span>
        <span className="rounded-full bg-gold-500 px-3.5 py-1.5 text-xs font-bold text-brand-900">View details</span>
      </div>
    </Link>
  )
}

export interface ServiceRow {
  id: string
  title: string
  starting_price: number | null
  currency: string
  provider: { full_name: string | null } | null
  service_images: { position: number; asset: { object_key: string } | null }[]
}

export function ServiceCard({ s }: { s: ServiceRow }) {
  const key = [...(s.service_images ?? [])].sort((a, b) => a.position - b.position)[0]?.asset?.object_key
  const src = mediaUrl(key)
  return (
    <Link href={`/services/${s.id}`} className="group flex h-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition duration-200 hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.99]">
      <div className="aspect-[4/3] overflow-hidden bg-slate-100">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt={s.title} loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
        ) : (
          <div className="flex h-full items-center justify-center text-slate-300"><ImageOff size={30} /></div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-0.5 p-2.5">
        <h3 className="line-clamp-2 text-[13px] font-semibold leading-snug sm:text-sm">{s.title}</h3>
        <p className="truncate text-xs text-slate-500">{s.provider?.full_name || 'Student'}</p>
        {s.starting_price !== null && <p className="mt-auto pt-1 text-sm font-extrabold text-brand-900"><span className="text-[11px] font-medium text-slate-500">From </span>{formatPrice(s.starting_price, s.currency)}</p>}
      </div>
    </Link>
  )
}

export interface LostRow {
  id: string
  kind: string
  title: string
  location: string | null
  created_at: string
  image: { object_key: string } | null
}

export function LostCard({ r }: { r: LostRow }) {
  const src = mediaUrl(r.image?.object_key)
  return (
    <Link href="/lost-found" className="group flex h-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition duration-200 hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.99]">
      <div className="relative aspect-[4/3] overflow-hidden bg-slate-100">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt={r.title} loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
        ) : (
          <div className="flex h-full items-center justify-center text-slate-300"><Search size={30} /></div>
        )}
        <span className={`absolute left-2 top-2 rounded-md px-2 py-0.5 text-[11px] font-bold text-white ${r.kind === 'found' ? 'bg-emerald-600' : 'bg-rose-600'}`}>{r.kind === 'found' ? 'Found' : 'Lost'}</span>
      </div>
      <div className="flex flex-1 flex-col gap-0.5 p-2.5">
        <h3 className="line-clamp-2 text-[13px] font-semibold leading-snug sm:text-sm">{r.title}</h3>
        <p className="flex items-center gap-1 truncate text-xs text-slate-500"><MapPin size={12} className="shrink-0" />{r.location || 'On campus'}</p>
        <p className="mt-auto pt-1 text-[11px] text-slate-400">{timeAgo(r.created_at)}</p>
      </div>
    </Link>
  )
}

