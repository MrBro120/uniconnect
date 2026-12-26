'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { MapPin, Navigation } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { navigateLink } from '@/lib/maps'
import { OfferCard } from './RiderHome'
import { RiderPayStep } from './MomoParts'

const btn = 'min-h-[44px] rounded-xl px-5 font-bold transition active:scale-95 disabled:opacity-50'
const input = 'min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-4 outline-none focus:border-brand-500'

// Runs an RPC, shows its error, refreshes the page on success.
function useRpc() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function call(name: string, args: Record<string, unknown>, after?: (data: unknown) => string | void) {
    setBusy(true); setError('')
    const { data, error: e } = await createClient().rpc(name, args)
    setBusy(false)
    if (e) { setError(e.message); return false }
    const msg = after?.(data)
    if (msg) { setError(msg); return false }
    router.refresh()
    return true
  }
  return { call, busy, error, setError }
}

// ---------- Registration ----------
export function RiderRegisterForm() {
  const { call, busy, error } = useRpc()
  const [f, setF] = useState({ name: '', phone: '', vehicle: '', emergency: '', idn: '' })
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })
  const field = (k: keyof typeof f, label: string, hint?: string, req = true) => (
    <div>
      <label htmlFor={`r-${k}`} className="mb-1 block text-sm font-semibold">{label}</label>
      <input id={`r-${k}`} required={req} value={f[k]} onChange={set(k)} className={input} />
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  )
  return (
    <form onSubmit={(e) => { e.preventDefault(); call('register_rider', { p_name: f.name, p_phone: f.phone, p_vehicle: f.vehicle, p_emergency: f.emergency, p_id_number: f.idn }) }} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
      {field('name', 'Full name')}
      {field('phone', 'Phone number')}
      {field('vehicle', 'Motorcycle or vehicle (plate number)', undefined, false)}
      {field('emergency', 'Emergency contact (name and phone)')}
      {field('idn', 'National ID number', 'Only you and UniConnect admins can see this. Used to verify you.')}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <button disabled={busy} className={`${btn} w-full bg-gold-500 text-brand-900`}>{busy ? 'Sending…' : 'Apply to be a rider'}</button>
    </form>
  )
}

// ---------- Online switch + GPS (only runs while ON and this page is open) ----------
export function OnlineSwitch({ online, verified }: { online: boolean; verified: boolean }) {
  const { call, busy, error } = useRpc()
  const [gps, setGps] = useState('')
  const last = useRef(0)

  useEffect(() => {
    if (!online || !navigator.geolocation) return
    const supabase = createClient()
    const id = navigator.geolocation.watchPosition(
      (p) => {
        setGps('GPS is on')
        if (Date.now() - last.current < 20000) return
        last.current = Date.now()
        void supabase.rpc('rider_update_location', { p_lat: p.coords.latitude, p_lng: p.coords.longitude, p_accuracy: p.coords.accuracy })
      },
      () => setGps('blocked'),
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 },
    )
    return () => navigator.geolocation.clearWatch(id)
  }, [online])

  return (
    <div className="rounded-3xl bg-white p-4 shadow-sm">
      <button
        type="button"
        role="switch"
        aria-checked={online}
        disabled={busy || !verified}
        onClick={() => call('rider_set_online', { p_online: !online })}
        className={`relative block h-[64px] w-full overflow-hidden rounded-full transition-colors duration-300 disabled:opacity-50 ${online ? 'bg-green-500' : 'bg-slate-200'}`}
      >
        <span className="absolute top-1.5 flex h-[52px] w-[52px] items-center justify-center rounded-full bg-white text-xl shadow transition-all duration-300" style={{ left: online ? 'calc(100% - 3.5rem)' : '0.375rem' }} aria-hidden="true">{online ? '⚡' : '⏻'}</span>
        <span className={`absolute inset-0 flex items-center text-lg font-extrabold ${online ? 'justify-start pl-8 text-white' : 'justify-end pr-8 text-slate-600'}`}>{busy ? 'Please wait…' : online ? 'Online' : 'Go online'}</span>
      </button>
      <p className="mt-2 text-center text-xs text-slate-500">
        {!verified ? 'You can go online once an admin verifies your account.' : online ? (gps === 'blocked' ? 'Location is blocked. Allow location in your browser so we can find orders near you.' : 'You are visible to nearby orders. Keep this page open.') : 'You are offline. Your location is not tracked.'}
      </p>
      {error && <p role="alert" className="mt-2 text-center text-sm text-red-600">{error}</p>}
    </div>
  )
}

// ---------- A delivery on the rider's dashboard ----------
export interface RiderDelivery {
  id: string; status: string; fee: number; reference: string; item_count: number
  pickup_location: string | null; pickup_lat: number | null; pickup_lng: number | null
  dropoff_location: string; dropoff_lat: number | null; dropoff_lng: number | null
  instructions: string | null; assigned_at: string; delivered_at: string | null
  offer_expires_at?: string; distance_km?: number | null
  amount_due?: number; momo_status?: string | null; momo_txn_id?: string | null
  merchant_network?: string | null; merchant_code?: string | null; merchant_name?: string | null
}

export function DeliveryCard({ d }: { d: RiderDelivery }) {
  return d.status === 'assigned' ? <OfferCard d={d} /> : <ActiveDelivery d={d} />
}

function ActiveDelivery({ d }: { d: RiderDelivery }) {
  const { call, busy, error } = useRpc()
  const [code, setCode] = useState('')
  const nav = (lat: number | null, lng: number | null, text: string | null) => (
    <a href={navigateLink(lat, lng, text)} target="_blank" rel="noopener noreferrer" className={`${btn} inline-flex items-center gap-2 bg-brand-600 text-white`}><Navigation size={17} />Navigate</a>
  )
  const verify = (fn: 'rider_verify_pickup' | 'rider_verify_delivery') =>
    call(fn, { p_delivery: d.id, p_code: code }, (res) => {
      if (res === 'wrong') return 'Wrong code. Ask again and check carefully.'
      if (res === 'locked') return 'Too many wrong codes. Contact UniConnect admin to verify this delivery.'
    }).then((okk) => okk && setCode(''))

  return (
    <li className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="font-bold">{d.reference}</span>
        <span className="rounded-full bg-indigo-100 px-2.5 py-1 text-xs font-bold text-indigo-800">{d.status}</span>
      </div>
      <ol className="mt-3 flex items-center gap-1 text-[11px] font-bold" aria-label="Delivery progress">
        {['Go to pickup', 'Collected', 'Delivered'].map((t, i) => {
          const at = d.status === 'accepted' ? 0 : d.status === 'collected' ? 1 : 2
          return <li key={t} className={`flex-1 rounded-full px-2 py-1.5 text-center ${i < at ? 'bg-green-100 text-green-800' : i === at ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-400'}`}>{t}</li>
        })}
      </ol>
      <p className="mt-2 text-sm text-slate-600">{d.item_count} item(s) · You earn UGX {Number(d.fee).toLocaleString()}</p>
      <div className="mt-3 space-y-2 text-sm">
        <p><MapPin size={14} className="mr-1 inline text-green-600" /><span className="font-semibold">Pick up:</span> {d.pickup_location ?? 'Address not set'}</p>
        <p><MapPin size={14} className="mr-1 inline text-red-600" /><span className="font-semibold">Deliver to:</span> {d.dropoff_location}</p>
        {d.instructions && <p className="text-slate-600">Note: {d.instructions}</p>}
      </div>

      {d.status === 'accepted' && (
        <div className="mt-3 space-y-2">
          {nav(d.pickup_lat, d.pickup_lng, d.pickup_location)}
          <p className="text-sm text-slate-600">After the seller hands you the item, ask for their 6-digit pickup code.</p>
          <div className="flex gap-2"><input inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} placeholder="Pickup code" className={input} /><button disabled={busy || code.length !== 6} onClick={() => verify('rider_verify_pickup')} className={`${btn} bg-brand-600 text-white`}>Confirm</button></div>
        </div>
      )}
      {d.status === 'collected' && (
        <div className="mt-3 space-y-2">
          {nav(d.dropoff_lat, d.dropoff_lng, d.dropoff_location)}
          {!d.momo_status && d.amount_due != null && <RiderPayStep deliveryId={d.id} amount={d.amount_due} network={d.merchant_network ?? null} code={d.merchant_code ?? null} name={d.merchant_name ?? null} />}
          {d.momo_status && <p className="rounded-xl bg-green-50 p-3 text-sm font-semibold text-green-800">Payment ID {d.momo_txn_id} sent to the seller. Now finish below.</p>}
          <p className="text-sm text-slate-600">{d.momo_status ? 'Step 2: ask the buyer for their 6-digit delivery code.' : 'Step 2 (after payment): the buyer’s 6-digit delivery code.'}</p>
          <div className="flex gap-2"><input inputMode="numeric" maxLength={6} value={code} disabled={!d.momo_status} onChange={(e) => setCode(e.target.value)} placeholder="Delivery code" className={input} /><button disabled={busy || code.length !== 6 || !d.momo_status} onClick={() => verify('rider_verify_delivery')} className={`${btn} bg-green-600 text-white`}>Confirm</button></div>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
    </li>
  )
}

// ---------- Seller: pickup address (+ optional GPS pin) ----------
export function SellerPickupForm({ orderId, current }: { orderId: string; current: string | null }) {
  const { call, busy, error } = useRpc()
  const [text, setText] = useState(current ?? '')
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null)
  const [msg, setMsg] = useState('')
  return (
    <div className="mt-3 space-y-2 rounded-xl bg-slate-50 p-3">
      <label htmlFor={`pk${orderId}`} className="block text-sm font-semibold">Where should the rider collect it?</label>
      <p className="text-xs text-slate-500">Tap “Pin my current location” while you are at the pickup place. This is how UniConnect finds the nearest rider for you.</p>
      <input id={`pk${orderId}`} value={text} onChange={(e) => setText(e.target.value)} placeholder="Shop / hostel / landmark" className={input} />
      <button type="button" onClick={() => navigator.geolocation?.getCurrentPosition((p) => { setPin({ lat: p.coords.latitude, lng: p.coords.longitude }); setMsg('Location pinned.') }, () => setMsg('Could not get your location.'), { enableHighAccuracy: true, timeout: 15000 })} className="text-sm font-semibold text-brand-600 underline">Pin my current location</button>
      {msg && <span className="ml-2 text-xs text-slate-600">{msg}</span>}
      <div><button disabled={busy} onClick={() => call('seller_set_pickup', { p_order: orderId, p_location: text, p_lat: pin?.lat ?? null, p_lng: pin?.lng ?? null })} className={`${btn} bg-brand-600 text-white`}>Save pickup place</button></div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </div>
  )
}

export function RateRider({ orderId }: { orderId: string }) {
  const { call, busy, error } = useRpc()
  return (
    <div className="mt-3 rounded-xl bg-white p-3">
      <p className="text-sm font-semibold">Rate your rider</p>
      <div className="mt-1 flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => <button key={n} disabled={busy} aria-label={`${n} stars`} onClick={() => call('rate_rider', { p_order: orderId, p_stars: n })} className="h-11 w-11 rounded-lg border border-slate-300 text-lg hover:bg-gold-500/20">{n}★</button>)}
      </div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </div>
  )
}

// ---------- Admin ----------
export function RiderStatusButtons({ riderId, status }: { riderId: string; status: string }) {
  const { call, busy, error } = useRpc()
  return (
    <div className="flex flex-wrap gap-2">
      {status !== 'verified' && <button disabled={busy} onClick={() => call('admin_set_rider_status', { p_rider: riderId, p_status: 'verified' })} className="rounded-lg bg-green-600 px-3 py-2 text-sm font-bold text-white">Verify</button>}
      {status !== 'suspended' && <button disabled={busy} onClick={() => call('admin_set_rider_status', { p_rider: riderId, p_status: 'suspended' })} className="rounded-lg border border-red-300 px-3 py-2 text-sm font-bold text-red-600">Suspend</button>}
      {error && <span role="alert" className="text-sm text-red-600">{error}</span>}
    </div>
  )
}

export function AssignRider({ orderId, riders }: { orderId: string; riders: { id: string; label: string }[] }) {
  const { call, busy, error } = useRpc()
  const [rider, setRider] = useState(riders[0]?.id ?? '')
  if (!riders.length) return <p className="text-sm text-amber-700">No verified online rider is free right now.</p>
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select aria-label="Rider" value={rider} onChange={(e) => setRider(e.target.value)} className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm">{riders.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select>
      <button disabled={busy} onClick={() => call('admin_assign_rider', { p_order: orderId, p_rider: rider })} className={`${btn} bg-brand-600 text-white`}>Assign</button>
      {error && <p role="alert" className="w-full text-sm text-red-600">{error}</p>}
    </div>
  )
}

export function OverrideButtons({ deliveryId, status }: { deliveryId: string; status: string }) {
  const { call, busy, error } = useRpc()
  const [note, setNote] = useState('')
  const step = status === 'collected' ? 'delivery' : 'pickup'
  return (
    <div className="space-y-2">
      <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Reason for manual verification" className={input} />
      <button disabled={busy} onClick={() => call('admin_override_verify', { p_delivery: deliveryId, p_step: step, p_note: note })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold">Verify {step} manually</button>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </div>
  )
}

export function LedgerForm({ riderId }: { riderId: string }) {
  const { call, busy, error } = useRpc()
  const [kind, setKind] = useState('payout')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select aria-label="Type" value={kind} onChange={(e) => setKind(e.target.value)} className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-2 text-sm"><option value="payout">Payout made</option><option value="bonus">Bonus</option><option value="adjustment">Adjustment (+/-)</option></select>
      <input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="UGX" className="min-h-[44px] w-28 rounded-xl border border-slate-300 px-3 text-sm" />
      <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note" className="min-h-[44px] w-40 rounded-xl border border-slate-300 px-3 text-sm" />
      <button disabled={busy} onClick={() => call('admin_ledger_entry', { p_rider: riderId, p_kind: kind, p_amount: Number(amount), p_note: note })} className="rounded-lg bg-brand-600 px-3 py-2 text-sm font-bold text-white">Record</button>
      {error && <p role="alert" className="w-full text-sm text-red-600">{error}</p>}
    </div>
  )
}
