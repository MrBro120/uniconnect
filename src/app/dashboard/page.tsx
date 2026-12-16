import Link from 'next/link'
import { requireUser } from '@/lib/auth'
import { formatPrice, timeAgo } from '@/lib/format'
import { DeleteListingButton, MarkSoldButton } from '@/components/ListingActions'
import { ApplicationsLive } from '@/components/ApplicationParts'

export default async function DashboardPage() {
  const { supabase, user, profile } = await requireUser('/dashboard')

  const [{ data: listings }, { data: gigApps }, { data: jobApps }, { data: myGigs }, { data: myJobs }, { data: myServices }] = await Promise.all([
    supabase.from('products').select('id,title,price,currency,status,created_at').eq('seller_id', user.id).order('created_at', { ascending: false }).limit(50),
    supabase.from('gig_applications').select('id,status,gig:gigs(id,title)').eq('applicant_id', user.id).order('created_at', { ascending: false }).limit(20),
    supabase.from('job_applications').select('id,status,job:jobs(id,title)').eq('applicant_id', user.id).order('created_at', { ascending: false }).limit(20),
    supabase.from('gigs').select('id,title,status').eq('poster_id', user.id).order('created_at', { ascending: false }).limit(10),
    supabase.from('jobs').select('id,title,status').eq('poster_id', user.id).order('created_at', { ascending: false }).limit(10),
    supabase.from('services').select('id,title').eq('provider_id', user.id).order('created_at', { ascending: false }).limit(10),
  ])

  const applications = [
    ...((gigApps ?? []) as unknown as { id: string; status: string; gig: { id: string; title: string } | null }[]).map((a) => ({ id: a.id, title: a.gig?.title ?? 'Gig', href: `/gigs/${a.gig?.id}`, status: a.status, kind: 'Gig' as const })),
    ...((jobApps ?? []) as unknown as { id: string; status: string; job: { id: string; title: string } | null }[]).map((a) => ({ id: a.id, title: a.job?.title ?? 'Job', href: `/jobs/${a.job?.id}`, status: a.status, kind: 'Job' as const })),
  ]

  const quick = [
    { href: '/sell', label: 'Sell an item' },
    { href: '/gigs/new', label: 'Post a gig' },
    { href: '/services/new', label: 'Offer a service' },
    { href: '/jobs/new', label: 'Post a job' },
    { href: '/events/new', label: 'Create an event' },
    { href: '/lost-found/new', label: 'Report lost/found' },
    { href: '/saved', label: 'Saved' },
    { href: `/u/${user.id}`, label: 'My profile' },
    { href: '/settings', label: 'Settings' },
  ]

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold">Hi, {profile?.full_name || 'there'} 👋</h1>
          <p className="text-sm text-slate-500">{user.email}</p>
        </div>
        <form action="/auth/signout" method="post">
          <button className="rounded-xl border border-slate-300 bg-white px-5 py-3 font-semibold hover:bg-slate-50">Log out</button>
        </form>
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        {quick.map((q) => (
          <Link key={q.href} href={q.href} className="rounded-full border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-brand-50">{q.label}</Link>
        ))}
      </div>

      <section className="mt-8">
        <h2 className="text-xl font-extrabold">My applications <span className="text-sm font-normal text-slate-500">(updates live)</span></h2>
        <ApplicationsLive userId={user.id} initial={applications} />
      </section>

      <section className="mt-8">
        <h2 className="text-xl font-extrabold">My listings</h2>
        {listings?.length ? (
          <ul className="mt-3 space-y-3">
            {listings.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
                <div>
                  <Link href={`/marketplace/${l.id}`} className="font-semibold hover:text-brand-600">{l.title}</Link>
                  <p className="text-sm text-slate-500">{formatPrice(l.price, l.currency)} • {l.status} • {timeAgo(l.created_at)}</p>
                </div>
                <div className="flex gap-2">
                  <MarkSoldButton id={l.id} sold={l.status === 'sold'} />
                  <DeleteListingButton id={l.id} type="product" />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-slate-500">You have not posted anything yet.</p>
        )}
      </section>

      {(myGigs?.length || myJobs?.length || myServices?.length) ? (
        <section className="mt-8 grid gap-6 sm:grid-cols-3">
          {[
            { title: 'My gigs', base: '/gigs', rows: myGigs ?? [] },
            { title: 'My jobs', base: '/jobs', rows: myJobs ?? [] },
            { title: 'My services', base: '/services', rows: myServices ?? [] },
          ].filter((g) => g.rows.length).map((g) => (
            <div key={g.title}>
              <h2 className="font-extrabold">{g.title}</h2>
              <ul className="mt-2 space-y-2">
                {g.rows.map((r) => <li key={r.id}><Link href={`${g.base}/${r.id}`} className="block rounded-xl bg-white p-3 text-sm font-semibold hover:shadow">{r.title}</Link></li>)}
              </ul>
            </div>
          ))}
        </section>
      ) : null}
    </div>
  )
}
