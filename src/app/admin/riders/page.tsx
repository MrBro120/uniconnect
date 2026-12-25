import Link from 'next/link'
import { redirect } from 'next/navigation'
import { requireUser } from '@/lib/auth'
import { timeAgo } from '@/lib/format'
import { distanceKm, viewLink } from '@/lib/maps'
import { AssignRider, LedgerForm, OverrideButtons, RiderStatusButtons } from '@/components/RiderParts'
import StatusBadge from '@/components/StatusBadge'

export const metadata = { title: 'Riders and deliveries' }

interface Rider { id: string; rider_code: string; full_name: string; phone: string; residential_area: string; operating_area: string; vehicle: string | null; emergency_contact: string; id_number: string; status: string; is_online: boolean; last_lat: number | null; last_lng: number | null; last_located_at: string | null }

export default async function AdminRidersPage() {
  const { supabase, user } = await requireUser('/admin/riders')
  const { data: me } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
  if (me?.role !== 'admin') redirect('/')

  const [{ data: rd, error }, { data: ord }, { data: dels }, { data: earn }] = await Promise.all([
    supabase.from('riders').select('*').order('created_at', { ascending: false }),
    supabase.from('orders').select('id,reference,status,payment_status,pickup_location,pickup_lat,pickup_lng,delivery_location').eq('delivery_method', 'uniconnect').in('status', ['ready_for_pickup', 'accepted', 'preparing', 'pending_acceptance']).order('created_at', { ascending: false }).limit(30),
    supabase.from('deliveries').select('id,status,rider_id,order:orders(reference)').in('status', ['assigned', 'accepted', 'collected']),
    supabase.from('rider_earnings').select('rider_id,amount,status'),
  ])
  if (error) return <div className="mx-auto max-w-3xl px-4 py-8"><p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Riders are not set up yet. Run supabase/phase2_riders.sql in Supabase.</p></div>

  const riders = (rd ?? []) as unknown as Rider[]
  const busyIds = new Set(((dels ?? []) as unknown as { rider_id: string }[]).map((d) => d.rider_id))
  const free = riders.filter((r) => r.status === 'verified' && r.is_online && !busyIds.has(r.id))
  const orders = (ord ?? []) as unknown as { id: string; reference: string; status: string; payment_status: string; pickup_location: string | null; pickup_lat: number | null; pickup_lng: number | null; delivery_location: string }[]
  const bal = (id: string) => ((earn ?? []) as { rider_id: string; amount: number; status: string }[]).filter((e) => e.rider_id === id && e.status !== 'pending').reduce((s, e) => s + Number(e.amount), 0)

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <Link href="/admin" className="text-sm font-semibold text-brand-600">← Admin</Link>
      <h1 className="mt-2 text-3xl font-extrabold">Riders and deliveries</h1>

      <h2 className="mt-6 text-xl font-extrabold">Deliveries to assign</h2>
      <p className="text-sm text-slate-500">A rider can only be assigned after the seller marks the order ready, gives a pickup place, and payment is verified.</p>
      {orders.length ? (
        <ul className="mt-3 space-y-3">
          {orders.map((o) => {
            const ready = o.status === 'ready_for_pickup' && o.payment_status === 'verified' && !!o.pickup_location
            const opts = free.map((r) => {
              const km = o.pickup_lat != null && o.pickup_lng != null && r.last_lat != null && r.last_lng != null ? distanceKm(o.pickup_lat, o.pickup_lng, r.last_lat, r.last_lng) : null
              return { id: r.id, km, label: `${r.rider_code} ${r.full_name} · ${r.operating_area}${km != null ? ` · ${km.toFixed(1)} km away` : ''}` }
            }).sort((a, b) => (a.km ?? 1e9) - (b.km ?? 1e9))
            return (
              <li key={o.id} className="rounded-2xl bg-white p-4">
                <div className="flex items-center justify-between gap-2"><Link href={`/orders/${o.id}`} className="font-bold">{o.reference}</Link><StatusBadge status={o.status} /></div>
                <p className="mt-1 text-sm text-slate-600">Pickup: {o.pickup_location ?? 'not set'} → {o.delivery_location}</p>
                <p className="text-sm text-slate-600">Payment: {o.payment_status === 'verified' ? 'verified' : 'not verified (online payments not live yet)'}</p>
                <div className="mt-2">{ready ? <AssignRider orderId={o.id} riders={opts} /> : <p className="text-sm text-slate-500">Not ready to assign yet.</p>}</div>
              </li>
            )
          })}
        </ul>
      ) : <p className="mt-3 text-slate-500">No UniConnect delivery orders waiting.</p>}

      <h2 className="mt-8 text-xl font-extrabold">Active deliveries</h2>
      {(dels ?? []).length ? (
        <ul className="mt-3 space-y-3">
          {((dels ?? []) as unknown as { id: string; status: string; rider_id: string; order: { reference: string } | null }[]).map((d) => {
            const r = riders.find((x) => x.id === d.rider_id)
            return (
              <li key={d.id} className="rounded-2xl bg-white p-4 text-sm">
                <p className="font-bold">{d.order?.reference} · {d.status} · rider {r?.rider_code} {r?.full_name}</p>
                {r?.last_lat != null && r.last_lng != null && <p><a className="font-semibold text-brand-600 underline" target="_blank" rel="noopener noreferrer" href={viewLink(r.last_lat, r.last_lng)}>See rider on map</a> <span className="text-slate-500">({r.last_located_at ? timeAgo(r.last_located_at) : ''})</span></p>}
                {['assigned', 'accepted', 'collected'].includes(d.status) && <div className="mt-2"><OverrideButtons deliveryId={d.id} status={d.status} /></div>}
              </li>
            )
          })}
        </ul>
      ) : <p className="mt-3 text-slate-500">None.</p>}

      <h2 className="mt-8 text-xl font-extrabold">Riders ({riders.length})</h2>
      <ul className="mt-3 space-y-3">
        {riders.map((r) => (
          <li key={r.id} className="rounded-2xl bg-white p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-bold">{r.rider_code} · {r.full_name}</p><span className="font-semibold">{r.status}{r.status === 'verified' && (r.is_online ? ' · online' : ' · offline')}</span></div>
            <p className="text-slate-600">{r.phone} · lives in {r.residential_area} · delivers in {r.operating_area}{r.vehicle ? ` · ${r.vehicle}` : ''}</p>
            <p className="text-slate-600">Emergency: {r.emergency_contact} · ID no: {r.id_number}</p>
            <p className="text-slate-600">Balance to pay out: UGX {Math.round(bal(r.id)).toLocaleString()}</p>
            <div className="mt-2 space-y-2"><RiderStatusButtons riderId={r.id} status={r.status} /><LedgerForm riderId={r.id} /></div>
          </li>
        ))}
        {!riders.length && <p className="text-slate-500">No riders have applied yet.</p>}
      </ul>
    </div>
  )
}
