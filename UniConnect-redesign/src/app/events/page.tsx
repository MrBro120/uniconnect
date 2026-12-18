import Link from 'next/link'
import { Calendar, MapPin } from 'lucide-react'
import { getViewer } from '@/lib/auth'
import MediaImg from '@/components/MediaImg'
import Pager from '@/components/Pager'
import { DeleteListingButton } from '@/components/ListingActions'

const PAGE_SIZE = 10

interface Row {
  id: string
  organizer_id: string | null
  title: string
  description: string | null
  venue: string | null
  starts_at: string
  poster: { object_key: string } | null
}

export default async function EventsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const sp = await searchParams
  const page = Math.max(1, Math.min(500, Number(sp.page) || 1))
  const { supabase, user } = await getViewer()

  const since = new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString()
  const { data } = await supabase
    .from('campus_events')
    .select('id,organizer_id,title,description,venue,starts_at,poster:storage_assets(object_key)')
    .gte('starts_at', since)
    .order('starts_at')
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const rows = (data ?? []) as unknown as Row[]
  const events = rows.slice(0, PAGE_SIZE)

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold">Campus Events</h1>
        <Link href="/events/new" className="rounded-xl bg-gold-500 px-5 py-3 font-bold text-brand-900 hover:bg-gold-400">Create an event</Link>
      </div>
      {events.length ? (
        <div className="mt-6 space-y-4">
          {events.map((e) => (
            <article key={e.id} className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row">
              <MediaImg objectKey={e.poster?.object_key} alt={`${e.title} poster`} className="h-40 w-full shrink-0 rounded-xl sm:w-56" />
              <div className="flex-1">
                <h2 className="text-xl font-extrabold">{e.title}</h2>
                <p className="mt-1 flex items-center gap-2 text-sm text-slate-600"><Calendar size={16} />{new Date(e.starts_at).toLocaleString('en', { dateStyle: 'full', timeStyle: 'short' })}</p>
                {e.venue && <p className="flex items-center gap-2 text-sm text-slate-600"><MapPin size={16} />{e.venue}</p>}
                {e.description && <p className="mt-2 whitespace-pre-wrap text-slate-700">{e.description}</p>}
                {user?.id === e.organizer_id && <div className="mt-3"><DeleteListingButton id={e.id} type="event" /></div>}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="mt-12 text-center text-slate-500">No upcoming events.</p>
      )}
      <Pager basePath="/events" page={page} hasNext={rows.length > PAGE_SIZE} />
    </div>
  )
}
