import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { JOB_TYPES } from '@/lib/constants'
import { formatPrice, timeAgo } from '@/lib/format'
import Pager from '@/components/Pager'

const PAGE_SIZE = 12

type Row = { key: string; href: string; title: string; sub: string; badge: string; badgeClass: string; price: string | null; created_at: string }

export default async function GigsPage({ searchParams }: { searchParams: Promise<{ q?: string; type?: string; page?: string }> }) {
  const sp = await searchParams
  const q = (sp.q ?? '').trim().slice(0, 80)
  const typeParam = sp.type ?? ''
  const jobType = JOB_TYPES.find((t) => t.value === typeParam)?.value ?? ''
  const showGigs = typeParam === '' || typeParam === 'gig'
  const showJobs = typeParam === '' || !!jobType
  const type = showGigs && typeParam === 'gig' ? 'gig' : jobType
  const page = Math.max(1, Math.min(500, Number(sp.page) || 1))
  const upTo = page * PAGE_SIZE + 1
  const like = `%${q.replace(/[%_]/g, '')}%`

  const supabase = await createClient()

  const gigsReq = showGigs
    ? (() => {
        let g = supabase.from('gigs').select('id,title,budget,currency,deadline,created_at,poster:profiles(full_name)').eq('status', 'open').order('created_at', { ascending: false }).range(0, upTo - 1)
        if (q) g = g.ilike('title', like)
        return g
      })()
    : null
  const jobsReq = showJobs
    ? (() => {
        let j = supabase.from('jobs').select('id,title,company,location,job_type,created_at').eq('status', 'open').order('created_at', { ascending: false }).range(0, upTo - 1)
        if (q) j = j.ilike('title', like)
        if (jobType) j = j.eq('job_type', jobType)
        return j
      })()
    : null

  const [gigsRes, jobsRes] = await Promise.all([gigsReq, jobsReq])

  const gigRows: Row[] = ((gigsRes?.data ?? []) as unknown as { id: string; title: string; budget: number | null; currency: string; deadline: string | null; created_at: string; poster: { full_name: string | null } | null }[]).map((g) => ({
    key: `g${g.id}`,
    href: `/gigs/${g.id}`,
    title: g.title,
    sub: `${g.poster?.full_name || 'Student'} • ${timeAgo(g.created_at)}${g.deadline ? ` • due ${new Date(g.deadline).toLocaleDateString()}` : ''}`,
    badge: 'Gig',
    badgeClass: 'bg-violet-50 text-violet-700',
    price: g.budget !== null ? formatPrice(g.budget, g.currency) : null,
    created_at: g.created_at,
  }))
  const jobRows: Row[] = ((jobsRes?.data ?? []) as unknown as { id: string; title: string; company: string | null; location: string | null; job_type: string | null; created_at: string }[]).map((j) => ({
    key: `j${j.id}`,
    href: `/jobs/${j.id}`,
    title: j.title,
    sub: `${[j.company, j.location].filter(Boolean).join(' • ') || 'Campus'} • ${timeAgo(j.created_at)}`,
    badge: JOB_TYPES.find((t) => t.value === j.job_type)?.label ?? 'Job',
    badgeClass: 'bg-orange-50 text-orange-700',
    price: null,
    created_at: j.created_at,
  }))

  const all = [...gigRows, ...jobRows].sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at))
  const rows = all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const hasNext = all.length > page * PAGE_SIZE

  const chips = [{ value: '', label: 'All' }, { value: 'gig', label: 'Gigs' }, ...JOB_TYPES]
  const chipHref = (v: string) => `/gigs${v || q ? '?' : ''}${[v ? `type=${v}` : '', q ? `q=${encodeURIComponent(q)}` : ''].filter(Boolean).join('&')}`

  return (
    <div className="mx-auto max-w-4xl px-3 py-4 sm:px-4 sm:py-8">
      <h1 className="text-2xl font-extrabold sm:text-3xl">Gigs &amp; Jobs</h1>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:w-auto">
        <Link href="/gigs/new" className="rounded-xl bg-gold-500 px-3 py-2.5 text-center text-sm font-bold text-brand-900 hover:bg-gold-400">Post a gig</Link>
        <Link href="/jobs/new" className="rounded-xl bg-brand-900 px-3 py-2.5 text-center text-sm font-bold text-white hover:bg-brand-700">Post a job</Link>
      </div>

      <form action="/gigs" className="mt-3 flex gap-2">
        <label htmlFor="q" className="sr-only">Search gigs and jobs</label>
        <input id="q" name="q" defaultValue={q} placeholder="Search…" className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-4 text-base outline-none focus:border-brand-500" />
        {type && <input type="hidden" name="type" value={type} />}
        <button className="shrink-0 rounded-xl bg-brand-600 px-5 font-semibold text-white hover:bg-brand-700">Search</button>
      </form>

      <div className="no-scrollbar -mx-3 mt-3 flex gap-2 overflow-x-auto px-3 sm:mx-0 sm:px-0">
        {chips.map((c) => (
          <Link key={c.value} href={chipHref(c.value)} className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium ${type === c.value ? 'bg-brand-600 text-white' : 'bg-white hover:bg-slate-100'}`}>{c.label}</Link>
        ))}
      </div>

      {rows.length ? (
        <ul className="mt-4 space-y-2.5">
          {rows.map((r) => (
            <li key={r.key}>
              <Link href={r.href} className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 active:bg-slate-50 hover:shadow">
                <div className="min-w-0">
                  <span className={`mb-1 inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${r.badgeClass}`}>{r.badge}</span>
                  <p className="line-clamp-2 font-bold">{r.title}</p>
                  <p className="truncate text-sm text-slate-500">{r.sub}</p>
                </div>
                {r.price && <p className="shrink-0 text-base font-extrabold text-brand-600">{r.price}</p>}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-12 text-center text-slate-500">Nothing here yet.</p>
      )}
      <Pager basePath="/gigs" page={page} hasNext={hasNext} params={{ ...(q ? { q } : {}), ...(type ? { type } : {}) }} />
    </div>
  )
}
