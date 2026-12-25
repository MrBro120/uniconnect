'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { MapPin, Navigation } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { navigateLink } from '@/lib/maps'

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
  const [f, setF] = useState({ name: '', phone: '', residential: '', operating: '', vehicle: '', emergency: '', idn: '' })
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })
  const field = (k: keyof typeof f, label: string, hint?: string, req = true) => (
    <div>
      <label htmlFor={`r-${k}`} className="mb-1 block text-sm font-semibold">{label}</label>
      <input id={`r-${k}`} required={req} value={f[k]} onChange={set(k)} className={input} />
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  )
  return (
    <form onSubmit={(e) => { e.preventDefault(); call('register_rider', { p_name: f.name, p_phone: f.phone, p_residential: f.residential, p_operating: f.operating, p_vehicle: f.vehicle, p_emergency: f.emergency, p_id_number: f.idn }) }} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
      {field('name', 'Full name')}
      {field('phone', 'Phone number')}
      {field('residential', 'Where you live')}
      {field('operating', 'Area you will deliver in')}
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
        setGps(`GPS on, accurate to about ${Math.round(p.coords.accuracy)} m`)
        if (Date.now() - last.current < 20000) return
        last.current = Date.now()
        void supabase.rpc('rider_update_location', { p_lat: p.coords.latitude, p_lng: p.coords.longitude, p_accuracy: p.coords.accuracy })
      },
      () => setGps('Location blocked. Allow location access in your browser so buyers and admins can see you.'),
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 },
    )
    return () => navigator.geolocation.clearWatch(id)
  }, [online])

  return (
    <div className="rounded-2xl bg-white p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="font-bold">{online ? 'You are online' : 'You are offline'}</p>
          <p className="text-xs text-slate-500">{online ? 'Your location is shared with UniConnect while this page is open.' : 'Your location is not tracked while offline.'}</p>
        </div>
        <button disabled={busy || !verified} onClick={() => call('rider_set_online', { p_online: !online })} className={`${btn} ${online ? 'bg-red-600 text-white' : 'bg-green-600 text-white'}`}>{online ? 'Go offline' : 'Go online'}</button>
      </div>
      {!verified && <p className="mt-2 text-sm text-amber-700">You can go online once an admin verifies your account.</p>}
      {online && gps && <p className="mt-2 text-xs text-slate-600">{gps}</p>}
      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  )
}

// ---------- A delivery on the rider's dashboard ----------
export interface RiderDelivery {
  id: string; status: string; fee: number; reference: string; item_count: number
  pickup_location: string | null; pickup_lat: number | null; pickup_lng: number | null
  dropoff_location: string; dropoff_lat: number | null; dropoff_lng: number | null
  instructions: string | null; assigned_at: string; delivered_at: string | null
}

export function DeliveryCard({ d }: { d: RiderDelivery }) {
  const { call, busy, error, setError } = useRpc()
  const [code, setCode] = useState('')
  const [reason, setReason] = useState('')
  const [declining, setDeclining] = useState(false)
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
      <p className="mt-1 text-sm text-slate-600">{d.item_count} item(s) · You earn UGX {Number(d.fee).toLocaleString()}</p>
      <div className="mt-3 space-y-2 text-sm">
        <p><MapPin size={14} className="mr-1 inline text-green-600" /><span className="font-semibold">Pick up:</span> {d.pickup_location ?? 'Address not set'}</p>
        <p><MapPin size={14} className="mr-1 inline text-red-600" /><span className="font-semibold">Deliver to:</span> {d.dropoff_location}</p>
        {d.instructions && <p className="text-slate-600">Note: {d.instructions}</p>}
      </div>

      {d.status === 'assigned' && !declining && (
        <div className="mt-3 flex gap-2">
          <button disabled={busy} onClick={() => call('rider_respond_delivery', { p_delivery: d.id, p_accept: true, p_reason: null })} className={`${btn} bg-green-600 text-white`}>Accept</button>
          <button onClick={() => setDeclining(true)} className={`${btn} border border-red-300 bg-white text-red-600`}>Reject</button>
        </div>
      )}
      {d.status === 'assigned' && declining && (
        <div className="mt-3 space-y-2">
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Short reason" className={input} />
          <div className="flex gap-2">
            <button disabled={busy} onClick={() => call('rider_respond_delivery', { p_delivery: d.id, p_accept: false, p_reason: reason })} className={`${btn} bg-red-600 text-white`}>Confirm</button>
            <button onClick={() => { setDeclining(false); setError('') }} className={`${btn} bg-white`}>Back</button>
          </div>
        </div>
      )}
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
          <p className="text-sm text-slate-600">When you reach the buyer, ask for their 6-digit delivery code.</p>
          <div className="flex gap-2"><input inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} placeholder="Delivery code" className={input} /><button disabled={busy || code.length !== 6} onClick={() => verify('rider_verify_delivery')} className={`${btn} bg-green-600 text-white`}>Confirm</button></div>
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
