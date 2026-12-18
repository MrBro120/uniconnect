import Link from 'next/link'
import { MapPin } from 'lucide-react'
import { getViewer } from '@/lib/auth'
import { timeAgo } from '@/lib/format'
import MediaImg from '@/components/MediaImg'
import Pager from '@/components/Pager'
import { DeleteListingButton, StatusButton } from '@/components/ListingActions'

const PAGE_SIZE = 12

interface Row {
  id: string
  reporter_id: string
  kind: string
  title: string
  description: string | null
  location: string | null
  status: string
  created_at: string
  reporter: { full_name: string | null } | null
  image: { object_key: string } | null
}

export default async function LostFoundPage({ searchParams }: { searchParams: Promise<{ kind?: string; page?: string }> }) {
  const sp = await searchParams
  const kind = sp.kind === 'lost' || sp.kind === 'found' ? sp.kind : ''
  const page = Math.max(1, Math.min(500, Number(sp.page) || 1))
  const { supabase, user } = await getViewer()

  let query = supabase
    .from('lost_found_reports')
    .select('id,reporter_id,kind,title,description,location,status,created_at,reporter:profiles(full_name),image:storage_assets(object_key)')
    .eq('status', 'open')
    .order('created_at', { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  if (kind) query = query.eq('kind', kind)
  const { data } = await query
  const rows = (data ?? []) as unknown as Row[]
  const reports = rows.slice(0, PAGE_SIZE)

  const tab = (k: string, label: string) => (
    <Link href={k ? `/lost-found?kind=${k}` : '/lost-found'} className={`rounded-full px-4 py-2 text-sm font-medium ${kind === k ? 'bg-brand-600 text-white' : 'bg-white hover:bg-slate-100'}`}>{label}</Link>
  )

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold">Lost &amp; Found</h1>
        <Link href="/lost-found/new" className="rounded-xl bg-gold-500 px-5 py-3 font-bold text-brand-900 hover:bg-gold-400">Report an item</Link>
      </div>
      <div className="mt-4 flex gap-2">{tab('', 'All')}{tab('lost', 'Lost')}{tab('found', 'Found')}</div>

      {reports.length ? (
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {reports.map((r) => (
            <article key={r.id} className="flex gap-4 rounded-2xl border border-slate-200 bg-white p-4">
              <MediaImg objectKey={r.image?.object_key} alt={r.title} className="h-24 w-24 shrink-0 rounded-xl" />
              <div className="min-w-0 flex-1">
                <p className={`text-xs font-bold uppercase ${r.kind === 'found' ? 'text-emerald-600' : 'text-rose-600'}`}>{r.kind}</p>
                <h2 className="font-bold">{r.title}</h2>
                <p className="flex items-center gap-1 text-sm text-slate-500"><MapPin size={14} />{r.location || 'On campus'} • {timeAgo(r.created_at)}</p>
                {r.description && <p className="mt-1 line-clamp-2 text-sm text-slate-600">{r.description}</p>}
                <div className="mt-2 flex flex-wrap gap-2">
                  {user?.id === r.reporter_id ? (
                    <>
                      <StatusButton table="lost_found_reports" id={r.id} status="resolved" label="Mark resolved" />
                      <DeleteListingButton id={r.id} type="lostfound" />
                    </>
                  ) : (
                    <Link href={user ? `/u/${r.reporter_id}` : '/login?next=/lost-found'} className="inline-flex min-h-[40px] items-center rounded-lg bg-brand-600 px-3 text-sm font-bold text-white">{r.kind === 'found' ? 'Claim this item' : 'I found it'}</Link>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="mt-12 text-center text-slate-500">No open reports.</p>
      )}
      <Pager basePath="/lost-found" page={page} hasNext={rows.length > PAGE_SIZE} params={kind ? { kind } : {}} />
    </div>
  )
}
