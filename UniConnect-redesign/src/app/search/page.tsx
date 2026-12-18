import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { PRODUCT_LIST_SELECT, type ProductListItem } from '@/lib/types'
import { JOB_TYPES } from '@/lib/constants'
import { formatPrice } from '@/lib/format'
import ProductCard from '@/components/ProductCard'
import { EmptyState, OpportunityCard, SectionHeader, ServiceCard, type OpportunityRow, type ServiceRow } from '@/components/HomeParts'

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const sp = await searchParams
  const q = (sp.q ?? '').trim().slice(0, 80)
  const like = `%${q.replace(/[%_]/g, '')}%`
  const supabase = await createClient()

  const empty = { data: [] as unknown[] }
  const [p, g, j, s] = q
    ? await Promise.all([
        supabase.from('products').select(PRODUCT_LIST_SELECT).in('status', ['active', 'sold']).ilike('title', like).order('created_at', { ascending: false }).limit(8),
        supabase.from('gigs').select('id,title,description,budget,currency,created_at').eq('status', 'open').ilike('title', like).order('created_at', { ascending: false }).limit(6),
        supabase.from('jobs').select('id,title,description,company,location,job_type,created_at').eq('status', 'open').ilike('title', like).order('created_at', { ascending: false }).limit(6),
        supabase.from('services').select('id,title,starting_price,currency,provider:profiles(full_name),service_images(position,asset:storage_assets(object_key))').eq('status', 'active').ilike('title', like).order('created_at', { ascending: false }).limit(8),
      ])
    : [empty, empty, empty, empty]

  const products = (p.data ?? []) as unknown as ProductListItem[]
  const services = (s.data ?? []) as unknown as ServiceRow[]
  const opps: OpportunityRow[] = [
    ...((g.data ?? []) as { id: string; title: string; description: string | null; budget: number | null; currency: string; created_at: string }[]).map((x) => ({ key: `g${x.id}`, href: `/gigs/${x.id}`, badge: 'Gig', title: x.title, description: x.description, meta: 'Paid gig', price: x.budget !== null ? formatPrice(x.budget, x.currency) : null, created_at: x.created_at })),
    ...((j.data ?? []) as { id: string; title: string; description: string | null; company: string | null; location: string | null; job_type: string | null; created_at: string }[]).map((x) => ({ key: `j${x.id}`, href: `/jobs/${x.id}`, badge: JOB_TYPES.find((t) => t.value === x.job_type)?.label ?? 'Job', title: x.title, description: x.description, meta: [x.company, x.location].filter(Boolean).join(' • ') || 'Campus', price: null, created_at: x.created_at })),
  ]
  const total = products.length + services.length + opps.length

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-3 py-4 sm:px-4 sm:py-6">
      <h1 className="text-xl font-extrabold text-brand-900 sm:text-2xl">{q ? <>Results for “{q}”</> : 'Search'}</h1>
      {!q && <EmptyState text="Type something in the search box to find products, gigs and services." />}
      {q && total === 0 && (
        <EmptyState text="Nothing matched your search. Try a shorter word." href="/marketplace" cta="Browse all items" />
      )}
      {products.length > 0 && (
        <section>
          <SectionHeader title="Products" href={`/marketplace?q=${encodeURIComponent(q)}`} linkLabel="See all" />
          <div className="grid grid-cols-2 gap-2.5 sm:gap-4 md:grid-cols-4">{products.map((x) => <ProductCard key={x.id} product={x} />)}</div>
        </section>
      )}
      {opps.length > 0 && (
        <section>
          <SectionHeader title="Gigs & Jobs" href={`/gigs?q=${encodeURIComponent(q)}`} linkLabel="See all" />
          <div className="grid gap-2.5 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">{opps.map((o) => <OpportunityCard key={o.key} o={o} />)}</div>
        </section>
      )}
      {services.length > 0 && (
        <section>
          <SectionHeader title="Services" href={`/services?q=${encodeURIComponent(q)}`} linkLabel="See all" />
          <div className="grid grid-cols-2 gap-2.5 sm:gap-4 md:grid-cols-4">{services.map((x) => <ServiceCard key={x.id} s={x} />)}</div>
        </section>
      )}
      <p className="text-sm text-slate-500">Looking for something else? <Link href="/lost-found" className="font-semibold text-brand-600">Check Lost &amp; Found</Link></p>
    </div>
  )
}
