import { createClient } from '@/lib/supabase/server'
import { timeAgo } from '@/lib/format'
import Pager from '@/components/Pager'

const PAGE_SIZE = 15

export default async function AnnouncementsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const sp = await searchParams
  const page = Math.max(1, Math.min(500, Number(sp.page) || 1))
  const supabase = await createClient()
  const { data } = await supabase
    .from('announcements')
    .select('id,title,body,created_at')
    .eq('is_published', true)
    .order('created_at', { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const rows = data ?? []

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-3xl font-extrabold">University Announcements</h1>
      {rows.length ? (
        <ul className="mt-6 space-y-3">
          {rows.slice(0, PAGE_SIZE).map((a) => (
            <li key={a.id} className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="font-bold">{a.title}</h2>
              <p className="text-xs text-slate-400">{timeAgo(a.created_at)}</p>
              {a.body && <p className="mt-2 whitespace-pre-wrap text-slate-700">{a.body}</p>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-12 text-center text-slate-500">No announcements yet.</p>
      )}
      <Pager basePath="/announcements" page={page} hasNext={rows.length > PAGE_SIZE} />
    </div>
  )
}
