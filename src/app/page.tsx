import Link from 'next/link'
import {
  ArrowRight, Megaphone, Search, MapPin,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { PRODUCT_LIST_SELECT, type ProductListItem } from '@/lib/types'
import { timeAgo } from '@/lib/format'
import ProductCard from '@/components/ProductCard'
import CategoryMenu from '@/components/CategoryMenu'
import Reveal from '@/components/Reveal'

export default async function HomePage() {
  const supabase = await createClient()
  const [products, announcements, lost] = await Promise.all([
    supabase.from('products').select(PRODUCT_LIST_SELECT).eq('status', 'active').order('created_at', { ascending: false }).limit(8),
    supabase.from('announcements').select('id,title,body,created_at').eq('is_published', true).order('created_at', { ascending: false }).limit(3),
    supabase.from('lost_found_reports').select('id,kind,title,location,created_at').eq('status', 'open').order('created_at', { ascending: false }).limit(1),
  ])

  const featured = (products.data ?? []) as unknown as ProductListItem[]
  const lostItem = lost.data?.[0]

  return (
    <div>
      {/* HERO. Drop your own photo at public/hero.jpg and it will appear automatically. */}
      <section
        className="relative overflow-hidden bg-brand-900 text-white"
        style={{ backgroundImage: "linear-gradient(90deg, rgba(10,31,92,.95) 35%, rgba(10,31,92,.55)), url('/hero.jpg')", backgroundSize: 'cover', backgroundPosition: 'center' }}
      >
        <div className="mx-auto max-w-7xl px-4 py-6 sm:py-10">
          <h1 className="max-w-3xl text-2xl font-extrabold leading-tight sm:text-4xl">
            Your University <span className="block text-gold-500">Marketplace</span>
          </h1>

          <form action="/marketplace" className="mt-4 flex max-w-2xl overflow-hidden rounded-2xl bg-white p-1.5 shadow-lg">
            <label htmlFor="hero-search" className="sr-only">Search products</label>
            <div className="flex min-w-0 flex-1 items-center gap-2 px-2 text-slate-400">
              <Search size={20} />
              <input id="hero-search" name="q" placeholder="Search products…" className="min-h-[44px] w-full min-w-0 bg-transparent text-slate-900 outline-none" />
            </div>
            <button className="shrink-0 rounded-xl bg-brand-600 px-4 font-bold hover:bg-brand-700">Search</button>
          </form>

        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 pt-3">
        <CategoryMenu />
      </div>

      <div className="mx-auto mt-3 grid max-w-7xl gap-4 px-4 lg:grid-cols-3">
        {/* FEATURED PRODUCTS */}
        <section className="rounded-2xl bg-white p-3 shadow-sm sm:p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-xl font-extrabold"><span className="h-6 w-1.5 rounded bg-gold-500" />Featured Products</h2>
            <Link href="/marketplace" className="flex items-center gap-1 text-sm font-semibold text-brand-600">View all <ArrowRight size={14} /></Link>
          </div>
          {featured.length ? (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {featured.map((p) => <Reveal key={p.id}><ProductCard product={p} /></Reveal>)}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-slate-500">
              No listings yet. <Link href="/sell" className="font-semibold text-brand-600">Be the first to sell something.</Link>
            </div>
          )}
        </section>

        {/* ANNOUNCEMENTS + EVENT */}
        <aside className="space-y-6">
          <section className="rounded-2xl bg-white p-5 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-extrabold"><Megaphone size={18} className="text-brand-600" />University Announcements</h2>
              <Link href="/announcements" className="text-sm font-semibold text-brand-600">View all</Link>
            </div>
            {announcements.data?.length ? (
              <ul className="divide-y divide-slate-100">
                {announcements.data.map((a) => (
                  <li key={a.id} className="py-3">
                    <p className="font-semibold">{a.title}</p>
                    {a.body && <p className="line-clamp-1 text-sm text-slate-600">{a.body}</p>}
                    <p className="text-xs text-slate-400">{timeAgo(a.created_at)}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">No announcements yet.</p>
            )}
          </section>

        </aside>

        <section className="rounded-2xl bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-extrabold"><Search size={18} className="text-gold-500" />Lost &amp; Found</h2>
            <Link href="/lost-found" className="text-sm font-semibold text-brand-600">View all</Link>
          </div>
          {lostItem ? (
            <div>
              <p className="font-semibold">{lostItem.kind === 'found' ? 'Found' : 'Lost'}: {lostItem.title}</p>
              <p className="mt-1 flex items-center gap-1 text-sm text-slate-500"><MapPin size={14} />{lostItem.location || 'On campus'} • {timeAgo(lostItem.created_at)}</p>
            </div>
          ) : (
            <p className="text-sm text-slate-500">No open reports.</p>
          )}
        </section>

        <section className="rounded-2xl bg-brand-900 p-6 text-white">
          <h2 className="text-2xl font-extrabold">Be More Connected at <span className="text-gold-500">UniConnect</span></h2>
          <p className="mt-2 text-sm text-slate-200">Join students who buy, sell, share and grow together.</p>
          <Link href="/signup" className="mt-4 inline-flex items-center gap-2 rounded-xl bg-gold-500 px-5 py-3 text-sm font-bold text-brand-900 hover:bg-gold-400">
            Create Free Account <ArrowRight size={16} />
          </Link>
        </section>
      </div>
    </div>
  )
}
