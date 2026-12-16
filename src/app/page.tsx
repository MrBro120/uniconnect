import Link from 'next/link'
import {
  ArrowRight, Briefcase, Calendar, Laptop, Megaphone, MessageSquare, Search, ShoppingCart, Users, Wrench, Zap, MapPin,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { PRODUCT_LIST_SELECT, type ProductListItem } from '@/lib/types'
import { timeAgo } from '@/lib/format'
import ProductCard from '@/components/ProductCard'

const CATEGORY_TILES = [
  { href: '/marketplace', label: 'Buy & Sell', icon: ShoppingCart, tint: 'bg-blue-50 text-blue-600' },
  { href: '/gigs', label: 'Gigs', icon: Zap, tint: 'bg-violet-50 text-violet-600' },
  { href: '/services', label: 'Services', icon: Wrench, tint: 'bg-emerald-50 text-emerald-600' },
  { href: '/jobs', label: 'Jobs', icon: Briefcase, tint: 'bg-orange-50 text-orange-600' },
  { href: '/community', label: 'Community', icon: MessageSquare, tint: 'bg-sky-50 text-sky-600' },
  { href: '/lost-found', label: 'Lost & Found', icon: Search, tint: 'bg-rose-50 text-rose-600' },
  { href: '/events', label: 'Events', icon: Calendar, tint: 'bg-teal-50 text-teal-600' },
  { href: '/announcements', label: 'Announcements', icon: Megaphone, tint: 'bg-indigo-50 text-indigo-600' },
]

const TRENDING = ['Laptops', 'Textbooks', 'Graphic Design', 'Part-time Jobs', 'Lost Wallet']

export default async function HomePage() {
  const supabase = await createClient()
  const nowIso = new Date().toISOString()

  const [products, announcements, events, posts, lost] = await Promise.all([
    supabase.from('products').select(PRODUCT_LIST_SELECT).eq('status', 'active').order('created_at', { ascending: false }).limit(4),
    supabase.from('announcements').select('id,title,body,created_at').eq('is_published', true).order('created_at', { ascending: false }).limit(3),
    supabase.from('campus_events').select('id,title,venue,starts_at').gte('starts_at', nowIso).order('starts_at').limit(1),
    supabase.from('community_posts').select('id,body,created_at,author:profiles(full_name)').eq('status', 'published').order('created_at', { ascending: false }).limit(1),
    supabase.from('lost_found_reports').select('id,kind,title,location,created_at').eq('status', 'open').order('created_at', { ascending: false }).limit(1),
  ])

  const featured = (products.data ?? []) as unknown as ProductListItem[]
  const event = events.data?.[0]
  const post = posts.data?.[0] as unknown as { id: string; body: string; created_at: string; author: { full_name: string | null } | null } | undefined
  const lostItem = lost.data?.[0]

  return (
    <div>
      {/* HERO. Drop your own photo at public/hero.jpg and it will appear automatically. */}
      <section
        className="relative overflow-hidden bg-brand-900 text-white"
        style={{ backgroundImage: "linear-gradient(90deg, rgba(10,31,92,.95) 35%, rgba(10,31,92,.55)), url('/hero.jpg')", backgroundSize: 'cover', backgroundPosition: 'center' }}
      >
        <div className="mx-auto max-w-7xl px-4 py-14 sm:py-20">
          <h1 className="max-w-3xl text-4xl font-extrabold leading-tight sm:text-5xl">
            Your University <span className="block text-gold-500">Marketplace &amp; Community</span>
          </h1>
          <p className="mt-4 text-xl font-bold">Buy. Sell. Work. Connect. All in one place!</p>
          <p className="mt-2 max-w-xl text-slate-200">Discover amazing deals, find gigs, get services, track jobs and be part of your campus community.</p>

          <form action="/marketplace" className="mt-8 flex max-w-2xl overflow-hidden rounded-2xl bg-white p-1.5 shadow-lg">
            <label htmlFor="hero-search" className="sr-only">Search products, services, gigs, jobs</label>
            <div className="flex flex-1 items-center gap-2 px-3 text-slate-400">
              <Search size={20} />
              <input id="hero-search" name="q" placeholder="Search for products, services, gigs, jobs or anything…" className="min-h-[44px] w-full bg-transparent text-slate-900 outline-none" />
            </div>
            <button className="rounded-xl bg-brand-600 px-6 font-bold hover:bg-brand-700">Search</button>
          </form>

          <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
            <span className="font-semibold">Trending:</span>
            {TRENDING.map((t) => (
              <Link key={t} href={`/marketplace?q=${encodeURIComponent(t)}`} className="rounded-full bg-white/15 px-3 py-1.5 hover:bg-white/25">{t}</Link>
            ))}
          </div>
        </div>
      </section>

      {/* CATEGORIES */}
      <section className="mx-auto -mt-6 max-w-7xl px-4">
        <div className="rounded-2xl bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-xl font-extrabold"><span className="h-6 w-1.5 rounded bg-gold-500" />Browse Categories</h2>
            <Link href="/marketplace" className="flex items-center gap-1 text-sm font-semibold text-brand-600">View all <ArrowRight size={14} /></Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
            {CATEGORY_TILES.map(({ href, label, icon: Icon, tint }) => (
              <Link key={label} href={href} className="flex flex-col items-center gap-2 rounded-xl p-3 text-center text-sm font-semibold hover:bg-slate-50">
                <span className={`flex h-14 w-14 items-center justify-center rounded-2xl ${tint}`}><Icon size={26} /></span>
                {label}
              </Link>
            ))}
          </div>
        </div>
      </section>

      <div className="mx-auto mt-6 grid max-w-7xl gap-6 px-4 lg:grid-cols-3">
        {/* FEATURED PRODUCTS */}
        <section className="rounded-2xl bg-white p-5 shadow-sm lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-xl font-extrabold"><span className="h-6 w-1.5 rounded bg-gold-500" />Featured Products</h2>
            <Link href="/marketplace" className="flex items-center gap-1 text-sm font-semibold text-brand-600">View all products <ArrowRight size={14} /></Link>
          </div>
          {featured.length ? (
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              {featured.map((p) => <ProductCard key={p.id} product={p} />)}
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

          <section className="rounded-2xl bg-white p-5 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-extrabold"><Calendar size={18} className="text-gold-500" />Upcoming Campus Events</h2>
              <Link href="/events" className="text-sm font-semibold text-brand-600">View all</Link>
            </div>
            {event ? (
              <div className="rounded-xl bg-brand-900 p-4 text-white">
                <p className="font-bold">{event.title}</p>
                <p className="mt-1 text-sm text-slate-200">{new Date(event.starts_at).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' })}{event.venue ? ` • ${event.venue}` : ''}</p>
              </div>
            ) : (
              <p className="text-sm text-slate-500">No upcoming events.</p>
            )}
          </section>
        </aside>

        {/* COMMUNITY + LOST & FOUND */}
        <section className="rounded-2xl bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-extrabold"><Users size={18} className="text-gold-500" />Community Feed</h2>
            <Link href="/community" className="text-sm font-semibold text-brand-600">See more posts</Link>
          </div>
          {post ? (
            <div>
              <p className="font-semibold">{post.author?.full_name || 'Student'}</p>
              <p className="text-xs text-slate-400">{timeAgo(post.created_at)}</p>
              <p className="mt-2 line-clamp-4 text-slate-700">{post.body}</p>
            </div>
          ) : (
            <p className="text-sm text-slate-500">No posts yet.</p>
          )}
        </section>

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
