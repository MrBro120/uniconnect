import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getViewer, isSaved } from '@/lib/auth'
import { formatPrice, timeAgo } from '@/lib/format'
import { ApplicationActions, ApplyGigForm, WithdrawButton } from '@/components/ApplicationParts'
import { MessageSellerButton, StatusButton } from '@/components/ListingActions'
import { ReportButton, SaveButton } from '@/components/SaveReport'

export default async function GigPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const { supabase, user } = await getViewer()

  const { data } = await supabase
    .from('gigs')
    .select('id,poster_id,title,description,budget,currency,deadline,status,created_at,poster:profiles(full_name)')
    .eq('id', id)
    .maybeSingle()
  if (!data) notFound()
  const g = data as unknown as { id: string; poster_id: string; title: string; description: string | null; budget: number | null; currency: string; deadline: string | null; status: string; created_at: string; poster: { full_name: string | null } | null }
  const isOwner = user?.id === g.poster_id

  // Row Level Security: the poster sees all applications, an applicant sees only their own.
  const { data: apps } = await supabase
    .from('gig_applications')
    .select('id,applicant_id,message,status,created_at,applicant:profiles(full_name)')
    .eq('gig_id', id)
    .order('created_at', { ascending: false })
    .limit(50)
  const applications = (apps ?? []) as unknown as { id: string; applicant_id: string; message: string | null; status: string; created_at: string; applicant: { full_name: string | null } | null }[]
  const mine = applications.find((a) => a.applicant_id === user?.id)
  const saved = await isSaved(supabase, user?.id, 'gig', id)

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <Link href="/gigs" className="text-sm font-semibold text-brand-600">← All gigs</Link>
      <h1 className="mt-2 text-3xl font-extrabold">{g.title}</h1>
      <p className="mt-1 text-sm text-slate-500">
        Posted by <Link href={`/u/${g.poster_id}`} className="font-semibold hover:text-brand-600">{g.poster?.full_name || 'Student'}</Link> • {timeAgo(g.created_at)} • {g.status}
        {g.deadline ? ` • due ${new Date(g.deadline).toLocaleDateString()}` : ''}
      </p>
      {g.budget !== null && <p className="mt-3 text-3xl font-extrabold text-brand-600">{formatPrice(g.budget, g.currency)}</p>}
      {g.description && <p className="mt-4 whitespace-pre-wrap text-slate-700">{g.description}</p>}

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <SaveButton targetType="gig" targetId={g.id} initialSaved={saved} loggedIn={!!user} />
        {!isOwner && <ReportButton targetType="gig" targetId={g.id} loggedIn={!!user} />}
        {isOwner && g.status === 'open' && <StatusButton table="gigs" id={g.id} status="closed" label="Close gig" />}
      </div>

      <div className="mt-8 space-y-4">
        {isOwner ? (
          <section>
            <h2 className="text-xl font-extrabold">Applications ({applications.length})</h2>
            {applications.length ? (
              <ul className="mt-3 space-y-3">
                {applications.map((a) => (
                  <li key={a.id} className="rounded-2xl border border-slate-200 bg-white p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link href={`/u/${a.applicant_id}`} className="font-semibold hover:text-brand-600">{a.applicant?.full_name || 'Student'}</Link>
                      <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold capitalize">{a.status}</span>
                    </div>
                    {a.message && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{a.message}</p>}
                    <div className="mt-3 flex flex-wrap gap-2">
                      {a.status === 'pending' && <ApplicationActions table="gig_applications" id={a.id} options={[{ status: 'accepted', label: 'Accept' }, { status: 'rejected', label: 'Reject' }]} />}
                      <div className="w-48"><MessageSellerButton sellerId={a.applicant_id} label="Message" /></div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-slate-500">No applications yet.</p>
            )}
          </section>
        ) : user ? (
          mine ? (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-5">
              <p>Your application: <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold capitalize">{mine.status}</span></p>
              {mine.status === 'pending' && <WithdrawButton table="gig_applications" id={mine.id} />}
            </div>
          ) : g.status === 'open' ? (
            <ApplyGigForm gigId={g.id} userId={user.id} />
          ) : (
            <p className="text-slate-500">This gig is closed.</p>
          )
        ) : (
          <Link href={`/login?next=/gigs/${g.id}`} className="block rounded-xl bg-brand-600 px-6 py-3.5 text-center font-bold text-white">Log in to apply</Link>
        )}
      </div>
    </div>
  )
}
