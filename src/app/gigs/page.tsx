import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { formatPrice, timeAgo } from '@/lib/format'
import Pager from '@/components/Pager'

const PAGE_SIZE = 12

export default async function GigsPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const sp = await searchParams
  const q = (sp.q ?? '').trim().slice(0, 80)
  const page = Math.max(1, Math.min(500, Number(sp.page) || 1))

  const supabase = await createClient()
  let query = supabase
    .from('gigs')
    .select('id,title,budget,currency,deadline,status,created_at,poster:profiles(full_name)')
    .eq('status', 'open')
    .order('created_at', { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  if (q) query = query.ilike('title', `%${q.replace(/[%_]/g, '')}%`)

  const { data } = await query
  const rows = (data ?? []) as unknown as { id: string; title: string; budget: number | null; currency: string; deadline: string | null; created_at: string; poster: { full_name: string | null } | null }[]
  const gigs = rows.slice(0, PAGE_SIZE)

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold">Gigs</h1>
        <Link href="/gigs/new" className="rounded-xl bg-gold-500 px-5 py-3 font-bold text-brand-900 hover:bg-gold-400">Post a gig</Link>
      </div>
      <form action="/gigs" className="mt-4 flex gap-2">
        <label htmlFor="q" className="sr-only">Search gigs</label>
        <input id="q" name="q" defaultValue={q} placeholder="Search gigs…" className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white px-4 outline-none focus:border-brand-500" />
        <button className="rounded-xl bg-brand-600 px-6 font-semibold text-white hover:bg-brand-700">Search</button>
      </form>

      {gigs.length ? (
        <ul className="mt-6 space-y-3">
          {gigs.map((g) => (
            <li key={g.id}>
              <Link href={`/gigs/${g.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 hover:shadow">
                <div>
                  <p className="font-bold">{g.title}</p>
                  <p className="text-sm text-slate-500">{g.poster?.full_name || 'Student'} • {timeAgo(g.created_at)}{g.deadline ? ` • due ${new Date(g.deadline).toLocaleDateString()}` : ''}</p>
                </div>
                {g.budget !== null && <p className="text-lg font-extrabold text-brand-600">{formatPrice(g.budget, g.currency)}</p>}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-12 text-center text-slate-500">No open gigs right now.</p>
      )}
      <Pager basePath="/gigs" page={page} hasNext={rows.length > PAGE_SIZE} params={q ? { q } : {}} />
    </div>
  )
}
