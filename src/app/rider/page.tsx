import { requireUser } from '@/lib/auth'
import { timeAgo } from '@/lib/format'
import { DeliveryCard, OnlineSwitch, RiderRegisterForm, type RiderDelivery } from '@/components/RiderParts'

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
  const rows = (earn ?? []) as { kind: string; amount: number; status: string; created_at: string }[]
  const now = Date.now()
  const sum = (f: (r: (typeof rows)[number]) => boolean) => rows.filter(f).reduce((s, r) => s + Number(r.amount), 0)
  const earned = (days: number) => sum((r) => r.amount > 0 && r.status !== 'pending' && now - new Date(r.created_at).getTime() < days * 86400e3)
  const { data: ratings } = await supabase.from('deliveries').select('rating').eq('rider_id', user.id).not('rating', 'is', null)
  const rated = (ratings ?? []) as { rating: number }[]
  const avg = rated.length ? (rated.reduce((s, r) => s + r.rating, 0) / rated.length).toFixed(1) : null

  const stat = (label: string, value: string) => <div className="rounded-xl bg-white p-3"><p className="text-xs text-slate-500">{label}</p><p className="font-extrabold">{value}</p></div>

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-3xl font-extrabold">Rider dashboard</h1>
      <div className="mt-4 rounded-2xl bg-brand-900 p-4 text-white">
        <p className="text-sm text-white/70">{rider.full_name}</p>
        <p className="text-sm text-white/70">Rider ID</p>
        <p className="text-3xl font-extrabold tracking-widest text-gold-500">{rider.rider_code}</p>
        <p className="mt-1 text-sm">Status: <span className="font-bold">{rider.status === 'verified' ? 'Verified' : rider.status === 'pending' ? 'Waiting for admin verification' : 'Suspended'}</span></p>
      </div>
      <div className="mt-4"><OnlineSwitch online={rider.is_online} verified={rider.status === 'verified'} /></div>

      <h2 className="mt-8 text-lg font-extrabold">Current deliveries</h2>
      {active.length ? <ul className="mt-2 space-y-3">{active.map((d) => <DeliveryCard key={d.id} d={d} />)}</ul> : <p className="mt-2 text-slate-500">No active delivery. Stay online to receive one.</p>}

      <h2 className="mt-8 text-lg font-extrabold">Earnings</h2>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {stat('Last 24 hours', ugx(earned(1)))}{stat('Last 7 days', ugx(earned(7)))}{stat('Last 30 days', ugx(earned(30)))}
        {stat('Total earned', ugx(sum((r) => r.amount > 0 && r.status !== 'pending')))}
        {stat('Pending (buyer not confirmed yet)', ugx(sum((r) => r.status === 'pending')))}
        {stat('Paid out', ugx(-sum((r) => r.kind === 'payout')))}
        {stat('Balance to receive', ugx(sum((r) => r.status === 'available' || r.kind === 'payout')))}
      </div>

      <h2 className="mt-8 text-lg font-extrabold">Performance</h2>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {stat('Completed deliveries', String(done.length))}
        {stat('Customer rating', avg ? `${avg} / 5 (${rated.length})` : 'No ratings yet')}
      </div>

      <h2 className="mt-8 text-lg font-extrabold">History</h2>
      {done.length ? <ul className="mt-2 space-y-2">{done.slice(0, 30).map((d) => <li key={d.id} className="flex justify-between rounded-xl bg-white p-3 text-sm"><span>{d.reference}</span><span className="text-slate-500">{ugx(Number(d.fee))} · {d.delivered_at ? timeAgo(d.delivered_at) : ''}</span></li>)}</ul> : <p className="mt-2 text-slate-500">No completed deliveries yet.</p>}
    </div>
  )
}
