import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { SERVICE_CATEGORIES } from '@/lib/constants'
import { formatPrice } from '@/lib/format'
import MediaImg from '@/components/MediaImg'
import Pager from '@/components/Pager'

const PAGE_SIZE = 12

interface Row {
  id: string
  title: string
  category: string | null
  starting_price: number | null
  currency: string
  provider: { full_name: string | null } | null
  service_images: { position: number; asset: { object_key: string } | null }[]
}

export default async function ServicesPage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string; page?: string }> }) {
  const sp = await searchParams
  const q = (sp.q ?? '').trim().slice(0, 80)
  const category = SERVICE_CATEGORIES.includes(sp.category as (typeof SERVICE_CATEGORIES)[number]) ? sp.category! : ''
  const page = Math.max(1, Math.min(500, Number(sp.page) || 1))

  const supabase = await createClient()
  let query = supabase
    .from('services')
    .select('id,title,category,starting_price,currency,provider:profiles(full_name),service_images(position,asset:storage_assets(object_key))')
    .eq('status', 'active')
    .order('created_at', { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  if (q) query = query.ilike('title', `%${q.replace(/[%_]/g, '')}%`)
  if (category) query = query.eq('category', category)

  const { data } = await query
  const rows = (data ?? []) as unknown as Row[]
  const services = rows.slice(0, PAGE_SIZE)

  const catLink = (c: string) => `/services${c ? `?category=${encodeURIComponent(c)}` : ''}`

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold">Professional Services</h1>
        <Link href="/services/new" className="rounded-xl bg-gold-500 px-5 py-3 font-bold text-brand-900 hover:bg-gold-400">Offer a service</Link>
      </div>
      <form action="/services" className="mt-4 flex gap-2">
        <label htmlFor="q" className="sr-only">Search services</label>
        <input id="q" name="q" defaultValue={q} placeholder="Search services…" className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white px-4 outline-none focus:border-brand-500" />
        {category && <input type="hidden" name="category" value={category} />}
        <button className="rounded-xl bg-brand-600 px-6 font-semibold text-white hover:bg-brand-700">Search</button>
      </form>
      <div className="no-scrollbar mt-4 flex gap-2 overflow-x-auto">
        <Link href={catLink('')} className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium ${!category ? 'bg-brand-600 text-white' : 'bg-white hover:bg-slate-100'}`}>All</Link>
        {SERVICE_CATEGORIES.map((c) => (
          <Link key={c} href={catLink(c)} className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium ${category === c ? 'bg-brand-600 text-white' : 'bg-white hover:bg-slate-100'}`}>{c}</Link>
        ))}
      </div>

      {services.length ? (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {services.map((s) => {
            const key = [...s.service_images].sort((a, b) => a.position - b.position)[0]?.asset?.object_key
            return (
              <Link key={s.id} href={`/services/${s.id}`} className="overflow-hidden rounded-2xl border border-slate-200 bg-white hover:shadow-lg">
                <MediaImg objectKey={key} alt={s.title} className="aspect-[4/3] w-full" />
                <div className="p-4">
                  <p className="text-xs font-semibold text-brand-600">{s.category}</p>
                  <h3 className="line-clamp-2 font-bold">{s.title}</h3>
                  <p className="mt-1 text-sm text-slate-500">{s.provider?.full_name || 'Student'}</p>
                  {s.starting_price !== null && <p className="mt-1 font-extrabold">From {formatPrice(s.starting_price, s.currency)}</p>}
                </div>
              </Link>
            )
          })}
        </div>
      ) : (
        <p className="mt-12 text-center text-slate-500">No services found.</p>
      )}
      <Pager basePath="/services" page={page} hasNext={rows.length > PAGE_SIZE} params={{ ...(q ? { q } : {}), ...(category ? { category } : {}) }} />
    </div>
  )
}
