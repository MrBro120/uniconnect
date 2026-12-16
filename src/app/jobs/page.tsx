import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { JOB_TYPES } from '@/lib/constants'
import { timeAgo } from '@/lib/format'
import Pager from '@/components/Pager'

const PAGE_SIZE = 12

export default async function JobsPage({ searchParams }: { searchParams: Promise<{ q?: string; type?: string; page?: string }> }) {
  const sp = await searchParams
  const q = (sp.q ?? '').trim().slice(0, 80)
  const type = JOB_TYPES.some((t) => t.value === sp.type) ? sp.type! : ''
  const page = Math.max(1, Math.min(500, Number(sp.page) || 1))

  const supabase = await createClient()
  let query = supabase
    .from('jobs')
    .select('id,title,company,location,job_type,apply_deadline,created_at')
    .eq('status', 'open')
    .order('created_at', { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  if (q) query = query.ilike('title', `%${q.replace(/[%_]/g, '')}%`)
  if (type) query = query.eq('job_type', type)

  const { data } = await query
  const rows = data ?? []
  const jobs = rows.slice(0, PAGE_SIZE)
  const typeLabel = (v: string | null) => JOB_TYPES.find((t) => t.value === v)?.label

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold">Jobs &amp; Internships</h1>
        <Link href="/jobs/new" className="rounded-xl bg-gold-500 px-5 py-3 font-bold text-brand-900 hover:bg-gold-400">Post a job</Link>
      </div>
      <form action="/jobs" className="mt-4 flex gap-2">
        <label htmlFor="q" className="sr-only">Search jobs</label>
        <input id="q" name="q" defaultValue={q} placeholder="Search jobs…" className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white px-4 outline-none focus:border-brand-500" />
        {type && <input type="hidden" name="type" value={type} />}
        <button className="rounded-xl bg-brand-600 px-6 font-semibold text-white hover:bg-brand-700">Search</button>
      </form>
      <div className="no-scrollbar mt-4 flex gap-2 overflow-x-auto">
        <Link href="/jobs" className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium ${!type ? 'bg-brand-600 text-white' : 'bg-white hover:bg-slate-100'}`}>All</Link>
        {JOB_TYPES.map((t) => (
          <Link key={t.value} href={`/jobs?type=${t.value}`} className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium ${type === t.value ? 'bg-brand-600 text-white' : 'bg-white hover:bg-slate-100'}`}>{t.label}</Link>
        ))}
      </div>

      {jobs.length ? (
        <ul className="mt-6 space-y-3">
          {jobs.map((j) => (
            <li key={j.id}>
              <Link href={`/jobs/${j.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 hover:shadow">
                <div>
                  <p className="font-bold">{j.title}</p>
                  <p className="text-sm text-slate-500">{[j.company, j.location].filter(Boolean).join(' • ') || 'Campus'} • {timeAgo(j.created_at)}</p>
                </div>
                {j.job_type && <span className="rounded-full bg-orange-50 px-3 py-1 text-xs font-bold text-orange-700">{typeLabel(j.job_type)}</span>}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-12 text-center text-slate-500">No jobs found.</p>
      )}
      <Pager basePath="/jobs" page={page} hasNext={rows.length > PAGE_SIZE} params={{ ...(q ? { q } : {}), ...(type ? { type } : {}) }} />
    </div>
  )
}
