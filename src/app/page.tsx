import Link from 'next/link'
import { ArrowRight, BookOpen, Flame, Armchair, BedDouble, Dumbbell, Laptop, Megaphone, MoreHorizontal, ShieldCheck, Shirt, UtensilsCrossed, Zap, type LucideIcon } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { FLASH_SELECT, PRODUCT_LIST_SELECT, discountPercent, firstImageKey, type FlashItem, type ProductListItem } from '@/lib/types'
import { mediaUrl } from '@/lib/media'
import { CATEGORIES, JOB_TYPES } from '@/lib/constants'
import { formatPrice } from '@/lib/format'
import ProductCard from '@/components/ProductCard'
import Countdown from '@/components/Countdown'
import HeroCarousel from '@/components/HeroCarousel'
import AutoScrollRow from '@/components/AutoScrollRow'
import Reveal from '@/components/Reveal'
import { EmptyState, LostCard, OpportunityCard, SectionHeader, ServiceCard, type LostRow, type OpportunityRow, type ServiceRow } from '@/components/HomeParts'

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  Electronics: Laptop,
  'Books & Notes': BookOpen,
  Fashion: Shirt,
  'Rooms & Hostels': BedDouble,
  Furniture: Armchair,
  'Sports & Fitness': Dumbbell,
  'Food & Drinks': UtensilsCrossed,
  Other: MoreHorizontal,
}

const grid = 'grid grid-cols-2 gap-2.5 sm:gap-4 md:grid-cols-4'

export default async function HomePage() {
  const supabase = await createClient()
  const nowIso = new Date().toISOString()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const profile = user ? (await supabase.from('profiles').select('university_id').eq('id', user.id).maybeSingle()).data : null
  const universityId = (profile?.university_id as string | null | undefined) ?? null

  const [flashRes, topRes, catPhotosRes, recentRes, campusRes, gigsRes, jobsRes, servicesRes, lostRes, annRes, unisRes, savedRes] = await Promise.all([
    supabase.from('flash_sales').select(FLASH_SELECT).eq('is_active', true).lte('starts_at', nowIso).gt('ends_at', nowIso).order('ends_at').limit(12),
    supabase.rpc('top_selling', { p_limit: 12, p_days: 30 }),
    supabase.from('products').select('category,product_images(position,asset:storage_assets(object_key))').eq('status', 'active').order('created_at', { ascending: false }).limit(120),
    supabase.from('products').select(PRODUCT_LIST_SELECT).eq('status', 'active').order('created_at', { ascending: false }).limit(8),
    universityId
      ? supabase.from('products').select(PRODUCT_LIST_SELECT).eq('status', 'active').eq('university_id', universityId).order('created_at', { ascending: false }).limit(12)
      : Promise.resolve({ data: [] }),
    supabase.from('gigs').select('id,title,description,budget,currency,created_at').eq('status', 'open').order('created_at', { ascending: false }).limit(4),
    supabase.from('jobs').select('id,title,description,company,location,job_type,created_at').eq('status', 'open').order('created_at', { ascending: false }).limit(4),
    supabase
      .from('services')
      .select('id,title,starting_price,currency,provider:profiles(full_name),service_images(position,asset:storage_assets(object_key))')
      .eq('status', 'active')
      .order('created_at', { ascending: false })
      .limit(4),
    supabase.from('lost_found_reports').select('id,kind,title,location,created_at,image:storage_assets(object_key)').eq('status', 'open').order('created_at', { ascending: false }).limit(4),
    supabase.from('announcements').select('id,title').eq('is_published', true).order('created_at', { ascending: false }).limit(1),
    supabase.from('universities').select('id,name'),
    user ? supabase.from('saved_listings').select('target_id').eq('user_id', user.id).eq('target_type', 'product').limit(100) : Promise.resolve({ data: [] }),
  ])

  const campusName = new Map(((unisRes.data ?? []) as { id: string; name: string }[]).map((u) => [u.id, u.name]))
  const savedIds = new Set(((savedRes.data ?? []) as { target_id: string }[]).map((s) => s.target_id))

  // Flash sales: only real, live campaigns whose product is still for sale and genuinely cheaper.
  const flash = ((flashRes.data ?? []) as unknown as FlashItem[]).filter(
    (f) => f.product && f.product.status === 'active' && discountPercent(Number(f.product.price), Number(f.sale_price)) > 0
  )
  const soonest = flash.length ? flash.reduce((a, b) => (new Date(a.ends_at) < new Date(b.ends_at) ? a : b)).ends_at : null

  // Top selling: admin pins first, then the biggest sellers of the last 30 days.
  const topRows = (topRes.data ?? []) as { product_id: string; units: number | string; pinned: boolean }[]
  let topItems: { product: ProductListItem; units: number }[] = []
  if (topRows.length) {
    const { data: topProducts } = await supabase.from('products').select(PRODUCT_LIST_SELECT).in('id', topRows.map((r) => r.product_id))
    const byId = new Map(((topProducts ?? []) as unknown as ProductListItem[]).map((p) => [p.id, p]))
    topItems = topRows.flatMap((r) => { const p = byId.get(r.product_id); return p ? [{ product: p, units: Number(r.units) }] : [] })
  }

  // One real item photo per category (newest listing that has a photo)
  const catPhoto = new Map<string, string>()
  for (const row of (catPhotosRes.data ?? []) as unknown as { category: string; product_images: { position: number; asset: { object_key: string } | null }[] }[]) {
    if (catPhoto.has(row.category)) continue
    const key = firstImageKey({ product_images: row.product_images })
    const url = mediaUrl(key)
    if (url) catPhoto.set(row.category, url)
  }

  const recent = (recentRes.data ?? []) as unknown as ProductListItem[]
  const shownIds = new Set(recent.map((p) => p.id))
  const campus = ((campusRes.data ?? []) as unknown as ProductListItem[]).filter((p) => !shownIds.has(p.id)).slice(0, 4)

  // Recommended: other items in the categories of things this student has saved.
  let recommended: ProductListItem[] = []
  if (user && savedIds.size) {
    const { data: savedProducts } = await supabase.from('products').select('category').in('id', [...savedIds])
    const cats = [...new Set(((savedProducts ?? []) as { category: string }[]).map((p) => p.category))]
    if (cats.length) {
      const { data } = await supabase.from('products').select(PRODUCT_LIST_SELECT).eq('status', 'active').in('category', cats).neq('seller_id', user.id).order('created_at', { ascending: false }).limit(16)
      const skip = new Set([...shownIds, ...campus.map((p) => p.id), ...savedIds])
      recommended = ((data ?? []) as unknown as ProductListItem[]).filter((p) => !skip.has(p.id)).slice(0, 4)
    }
  }

  const heart = (p: ProductListItem) => ({ saved: savedIds.has(p.id), loggedIn: !!user })
  const campusOf = (p: ProductListItem) => (p.university_id ? campusName.get(p.university_id) ?? null : null)

  const opportunities: OpportunityRow[] = [
    ...((gigsRes.data ?? []) as { id: string; title: string; description: string | null; budget: number | null; currency: string; created_at: string }[]).map((g) => ({
      key: `g${g.id}`,
      href: `/gigs/${g.id}`,
      badge: 'Gig',
      title: g.title,
      description: g.description,
      meta: 'Paid gig',
      price: g.budget !== null ? formatPrice(g.budget, g.currency) : null,
      created_at: g.created_at,
    })),
    ...((jobsRes.data ?? []) as { id: string; title: string; description: string | null; company: string | null; location: string | null; job_type: string | null; created_at: string }[]).map((j) => ({
      key: `j${j.id}`,
      href: `/jobs/${j.id}`,
      badge: JOB_TYPES.find((t) => t.value === j.job_type)?.label ?? 'Job',
      title: j.title,
      description: j.description,
      meta: [j.company, j.location].filter(Boolean).join(' • ') || 'Campus',
      price: null,
      created_at: j.created_at,
    })),
  ]
    .sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at))
    .slice(0, 4)

  const services = (servicesRes.data ?? []) as unknown as ServiceRow[]
  const lost = (lostRes.data ?? []) as unknown as LostRow[]
  const latestAnn = annRes.data?.[0]?.title as string | undefined

  return (
    <div className="bg-white pb-6">
      <div className="mx-auto max-w-7xl space-y-6 px-3 pt-3 sm:space-y-8 sm:px-4 sm:pt-4">
        <HeroCarousel />

        {/* FLASH SALES (real campaigns set by approved sellers) */}
        <section id="flash-sales">
          {flash.length && soonest ? (
            <div className="overflow-hidden rounded-2xl border border-gold-500">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-gold-500 px-3 py-2 text-brand-900 sm:px-4">
                <h2 className="flex items-center gap-1.5 text-lg font-extrabold sm:text-xl"><Zap size={20} className="fill-brand-900" />Flash Sales</h2>
                <span className="flex items-center gap-2 text-xs font-semibold">Ends in <Countdown endsAt={soonest} variant="clock" /></span>
              </div>
              <AutoScrollRow className="bg-white p-2.5 sm:p-3" speed={36}>
                {flash.map((f) => (
                  <div key={f.id} className="w-[150px] shrink-0 sm:w-[190px]">
                    <ProductCard product={f.product!} campus={campusOf(f.product!)} heart={heart(f.product!)} flash={{ salePrice: Number(f.sale_price), endsAt: f.ends_at }} />
                  </div>
                ))}
              </AutoScrollRow>
            </div>
          ) : (
            <div className="flex items-center gap-3 rounded-2xl border border-gold-500/40 bg-amber-50 p-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gold-500"><Zap size={22} className="fill-brand-900 text-brand-900" /></span>
              <div className="min-w-0">
                <h2 className="font-extrabold text-brand-900">Flash Sales</h2>
                <p className="text-sm text-slate-600">No flash sale is running right now. Limited-time deals appear here when they start.</p>
              </div>
            </div>
          )}
        </section>

        {/* PROMO CARDS */}
        <section className="grid gap-3 sm:grid-cols-2">
          <Link href="/announcements" className="flex items-center gap-3 rounded-2xl bg-brand-900 p-3 sm:p-4 text-white transition hover:bg-brand-700 active:scale-[0.99]">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gold-500 sm:h-12 sm:w-12"><Megaphone size={22} className="text-brand-900" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-extrabold leading-tight sm:text-base">University Announcements</span>
              <span className="line-clamp-1 text-sm text-slate-200">{latestAnn ?? 'Stay updated with the latest campus news.'}</span>
            </span>
            <span className="shrink-0 rounded-full bg-gold-500 px-3 py-1.5 text-[11px] font-bold text-brand-900 sm:px-3.5 sm:text-xs">View Updates</span>
          </Link>
          <Link href="/help" className="flex items-center gap-3 rounded-2xl bg-gold-500 p-3 sm:p-4 text-brand-900 transition hover:bg-gold-400 active:scale-[0.99]">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-900 sm:h-12 sm:w-12"><ShieldCheck size={22} className="text-gold-500" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-extrabold leading-tight sm:text-base">Shop Safely on UniConnect</span>
              <span className="line-clamp-1 text-sm">Meet on campus and check items before paying.</span>
            </span>
            <span className="shrink-0 rounded-full bg-brand-900 px-3 py-1.5 text-[11px] font-bold text-white sm:px-3.5 sm:text-xs">Learn More</span>
          </Link>
        </section>

        {/* CATEGORIES */}
        <Reveal>
          <section>
            <SectionHeader title="Top Categories" href="/marketplace" />
            <div className="grid grid-cols-4 gap-2 sm:gap-3 lg:grid-cols-8">
              {CATEGORIES.map((c) => {
                const Icon = CATEGORY_ICONS[c] ?? MoreHorizontal
                const photo = catPhoto.get(c)
                return photo ? (
                  <Link key={c} href={`/marketplace?category=${encodeURIComponent(c)}`} className="group relative block aspect-square overflow-hidden rounded-xl bg-slate-100 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md active:scale-95">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photo} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
                    <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-1.5 pb-1.5 pt-6 text-center text-[11px] font-bold leading-tight text-white sm:text-xs">{c}</span>
                  </Link>
                ) : (
                  <Link key={c} href={`/marketplace?category=${encodeURIComponent(c)}`} className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-1 text-center transition duration-200 hover:-translate-y-0.5 hover:border-brand-500 hover:shadow-md active:scale-95">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-50 text-brand-600"><Icon size={21} /></span>
                    <span className="line-clamp-2 text-[11px] font-semibold leading-tight text-slate-700 sm:text-xs">{c}</span>
                  </Link>
                )
              })}
            </div>
          </section>
        </Reveal>

        {/* TOP SELLING */}
        <Reveal>
          <section id="top-selling">
            <div className="overflow-hidden rounded-2xl bg-gradient-to-br from-orange-500 via-rose-500 to-fuchsia-600 p-0.5">
              <div className="rounded-[14px] bg-gradient-to-br from-orange-50 via-white to-rose-50">
                <div className="flex items-center justify-between gap-2 px-3 pt-3 sm:px-4">
                  <h2 className="flex items-center gap-2 text-lg font-extrabold text-rose-700 sm:text-xl"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-orange-500 to-rose-600 text-white"><Flame size={18} /></span>Top Selling</h2>
                  <span className="rounded-full bg-rose-100 px-2.5 py-1 text-[11px] font-bold text-rose-700">Most bought this month</span>
                </div>
                {topItems.length ? (
                  <AutoScrollRow className="p-2.5 sm:p-3" speed={30}>
                    {topItems.map((t, i) => (
                      <div key={t.product.id} className="w-[150px] shrink-0 sm:w-[190px]">
                        <ProductCard product={t.product} campus={campusOf(t.product)} heart={heart(t.product)} rank={i + 1} sold={t.units} />
                      </div>
                    ))}
                  </AutoScrollRow>
                ) : (
                  <p className="p-4 text-sm text-slate-600">Best sellers appear here automatically as orders are completed on UniConnect.</p>
                )}
              </div>
            </div>
          </section>
        </Reveal>

        {/* RECENTLY LISTED */}
        <Reveal>
          <section>
            <SectionHeader title="Recently Listed" href="/marketplace" />
            {recent.length ? (
              <div className={grid}>
                {recent.map((p) => <ProductCard key={p.id} product={p} campus={campusOf(p)} heart={heart(p)} />)}
              </div>
            ) : (
              <EmptyState text="No items listed yet." href="/sell" cta="Be the first to sell something." />
            )}
          </section>
        </Reveal>

        {campus.length > 0 && (
          <Reveal>
            <section>
              <SectionHeader title="Around Your Campus" href={`/marketplace`} />
              <div className={grid}>
                {campus.map((p) => <ProductCard key={p.id} product={p} campus={campusOf(p)} heart={heart(p)} />)}
              </div>
            </section>
          </Reveal>
        )}

        {recommended.length > 0 && (
          <Reveal>
            <section>
              <SectionHeader title="Recommended for You" href="/saved" linkLabel="Saved items" />
              <div className={grid}>
                {recommended.map((p) => <ProductCard key={p.id} product={p} campus={campusOf(p)} heart={heart(p)} />)}
              </div>
            </section>
          </Reveal>
        )}

        {/* GIGS */}
        <Reveal>
          <section>
            <SectionHeader title="Opportunities for Students" href="/gigs" />
            {opportunities.length ? (
              <div className="grid gap-2.5 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
                {opportunities.map((o) => <OpportunityCard key={o.key} o={o} />)}
              </div>
            ) : (
              <EmptyState text="No gigs or jobs posted yet." href="/gigs/new" cta="Post the first gig." />
            )}
          </section>
        </Reveal>

        {/* SERVICES */}
        <Reveal>
          <section>
            <SectionHeader title="Student Services" href="/services" />
            {services.length ? (
              <div className={grid}>
                {services.map((s) => <ServiceCard key={s.id} s={s} />)}
              </div>
            ) : (
              <EmptyState text="No services listed yet." href="/services/new" cta="Offer your service." />
            )}
          </section>
        </Reveal>

        {/* LOST & FOUND */}
        <Reveal>
          <section>
            <SectionHeader title="Lost & Found" href="/lost-found" />
            {lost.length ? (
              <div className={grid}>
                {lost.map((r) => <LostCard key={r.id} r={r} />)}
              </div>
            ) : (
              <EmptyState text="No open lost or found reports." href="/lost-found/new" cta="Report something." />
            )}
          </section>
        </Reveal>

        {!user && (
          <Reveal>
            <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-brand-900 p-5 text-white">
              <div>
                <h2 className="text-xl font-extrabold">Be more connected at <span className="text-gold-500">UniConnect</span></h2>
                <p className="text-sm text-slate-200">Join students who buy, sell and grow together.</p>
              </div>
              <Link href="/signup" className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-gold-500 px-6 text-sm font-bold text-brand-900 transition hover:bg-gold-400 active:scale-95">Create Free Account <ArrowRight size={16} /></Link>
            </section>
          </Reveal>
        )}
      </div>
    </div>
  )
}
