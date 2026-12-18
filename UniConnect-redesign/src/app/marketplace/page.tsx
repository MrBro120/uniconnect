import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { PRODUCT_LIST_SELECT, type ProductListItem } from '@/lib/types'
import { CATEGORIES } from '@/lib/constants'
import ProductCard from '@/components/ProductCard'

const PAGE_SIZE = 12

export default async function MarketplacePage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string; page?: string }> }) {
  const sp = await searchParams
  const q = (sp.q ?? '').trim().slice(0, 80)
  const category = CATEGORIES.includes(sp.category as (typeof CATEGORIES)[number]) ? sp.category! : ''
  const page = Math.max(1, Math.min(500, Number(sp.page) || 1))

  const supabase = await createClient()
  let query = supabase
    .from('products')
    .select(PRODUCT_LIST_SELECT)
    .in('status', ['active', 'sold'])
    .order('created_at', { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE) // one extra row tells us if there is a next page

  if (q) query = query.ilike('title', `%${q.replace(/[%_]/g, '')}%`)
  if (category) query = query.eq('category', category)

  const { data } = await query
  const rows = (data ?? []) as unknown as ProductListItem[]
  const hasNext = rows.length > PAGE_SIZE
  const products = rows.slice(0, PAGE_SIZE)

  const link = (p: number, cat = category) => {
    const params = new URLSearchParams()
    if (q) params.set('q', q)
    if (cat) params.set('category', cat)
    if (p > 1) params.set('page', String(p))
    const s = params.toString()
    return `/marketplace${s ? `?${s}` : ''}`
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold">Marketplace</h1>
        <Link href="/sell" className="rounded-xl bg-gold-500 px-5 py-3 font-bold text-brand-900 hover:bg-gold-400">Sell an item</Link>
      </div>

      <form className="mt-4 flex gap-2" action="/marketplace">
        <label htmlFor="q" className="sr-only">Search listings</label>
        <input id="q" name="q" defaultValue={q} placeholder="Search listings…" className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white px-4 outline-none focus:border-brand-500" />
        {category && <input type="hidden" name="category" value={category} />}
        <button className="rounded-xl bg-brand-600 px-6 font-semibold text-white hover:bg-brand-700">Search</button>
      </form>

      <div className="no-scrollbar mt-4 flex gap-2 overflow-x-auto">
        <Link href={link(1, '')} className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium ${!category ? 'bg-brand-600 text-white' : 'bg-white text-slate-700 hover:bg-slate-100'}`}>All</Link>
        {CATEGORIES.map((c) => (
          <Link key={c} href={link(1, c)} className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium ${category === c ? 'bg-brand-600 text-white' : 'bg-white text-slate-700 hover:bg-slate-100'}`}>{c}</Link>
        ))}
      </div>

      {products.length ? (
        <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {products.map((p) => <ProductCard key={p.id} product={p} />)}
        </div>
      ) : (
        <p className="mt-12 text-center text-slate-500">No listings found.</p>
      )}

      <div className="mt-8 flex justify-center gap-3">
        {page > 1 && <Link href={link(page - 1)} className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 font-semibold">Previous</Link>}
        {hasNext && <Link href={link(page + 1)} className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 font-semibold">Next</Link>}
      </div>
    </div>
  )
}
