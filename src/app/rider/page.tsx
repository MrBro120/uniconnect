import { requireUser } from '@/lib/auth'
import { timeAgo } from '@/lib/format'
import { DeliveryCard, OnlineSwitch, RiderRegisterForm, type RiderDelivery } from '@/components/RiderParts'
import { AutoRefresh, EarningsCard, Searching, type EarningRow } from '@/components/RiderHome'

export const metadata = { title: 'Rider dashboard' }

const ugx = (n: number) => `UGX ${Math.round(n).toLocaleString()}`

export default async function RiderPage() {
  const { supabase, user } = await requireUser('/rider')
  const { data: rider, error } = await supabase.from('riders').select('*').eq('id', user.id).maybeSingle()

  if (error) {
    return <div className="mx-auto max-w-xl px-4 py-8"><h1 className="text-3xl font-extrabold">Rider dashboard</h1><p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Riders are not set up yet. Run supabase/phase2_riders.sql in Supabase.</p></div>
  }
  if (!rider) {
    return (
      <div className="mx-auto max-w-xl px-4 py-8">
        <h1 className="text-3xl font-extrabold">Become a UniConnect rider</h1>
        <p className="mt-2 text-slate-600">Deliver items between sellers and buyers on campus and earn per delivery. An admin verifies every rider before they get deliveries. Riders only transport items and never collect payment.</p>
        <div className="mt-5"><RiderRegisterForm /></div>
      </div>
    )
  }

  const [{ data: dl }, { data: earn }] = await Promise.all([
    supabase.rpc('rider_deliveries'),
    supabase.from('rider_earnings').select('kind,amount,status,created_at').eq('rider_id', user.id),
  ])
  const deliveries = (dl ?? []) as RiderDelivery[]
  const active = deliveries.filter((d) => ['assigned', 'accepted', 'collected'].includes(d.status))
  const done = deliveries.filter((d) => d.status === 'delivered')
  const rows = (earn ?? []) as EarningRow[]
  const { data: ratings } = await supabase.from('deliveries').select('rating').eq('rider_id', user.id).not('rating', 'is', null)
  const rated = (ratings ?? []) as { rating: number }[]
  const avg = rated.length ? (rated.reduce((s, r) => s + r.rating, 0) / rated.length).toFixed(1) : null
  const verified = rider.status === 'verified'

  return (
    <div className="mx-auto max-w-md px-4 py-6">
      <AutoRefresh active={rider.is_online} />
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-xl font-extrabold">Hi, {rider.full_name.split(' ')[0]}</p>
          <p className="text-xs text-slate-500">{verified ? 'Verified rider' : rider.status === 'pending' ? 'Waiting for admin verification' : 'Suspended'}</p>
        </div>
        <div className="rounded-xl bg-white px-3 py-1.5 text-right shadow-sm"><p className="text-[10px] font-semibold uppercase text-slate-500">Rider ID</p><p className="text-lg font-extrabold tracking-widest text-brand-900">{rider.rider_code}</p></div>
      </div>

      <div className="mt-4"><OnlineSwitch online={rider.is_online} verified={verified} /></div>

      {active.length > 0 && <ul className="mt-4 space-y-3">{active.map((d) => <DeliveryCard key={d.id} d={d} />)}</ul>}
      {!active.length && rider.is_online && <Searching />}

      <EarningsCard rows={rows} completed={done.map((d) => ({ delivered_at: d.delivered_at }))} />

      <div className="mt-4 grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-white p-4 shadow-sm"><p className="text-xs text-slate-500">Deliveries done</p><p className="text-2xl font-extrabold">{done.length}</p></div>
        <div className="rounded-2xl bg-white p-4 shadow-sm"><p className="text-xs text-slate-500">Customer rating</p><p className="text-2xl font-extrabold">{avg ? `${avg} ★` : '–'}</p></div>
      </div>

      <h2 className="mt-8 text-lg font-extrabold">Recent deliveries</h2>
      {done.length ? <ul className="mt-2 space-y-2">{done.slice(0, 30).map((d) => <li key={d.id} className="flex justify-between rounded-2xl bg-white p-3 text-sm shadow-sm"><span className="font-semibold">{d.reference}</span><span className="text-slate-500">{ugx(Number(d.fee))} · {d.delivered_at ? timeAgo(d.delivered_at) : ''}</span></li>)}</ul> : <p className="mt-2 text-slate-500">No completed deliveries yet.</p>}
    </div>
  )
}
