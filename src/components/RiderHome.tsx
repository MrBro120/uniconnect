'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { MapPin, Package } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import type { RiderDelivery } from './RiderParts'

const ugx = (n: number) => `UGX ${Math.round(n).toLocaleString()}`

// Refreshes the page every few seconds while the rider is online, so new offers appear by themselves.
export function AutoRefresh({ active, every = 8000 }: { active: boolean; every?: number }) {
  const router = useRouter()
  useEffect(() => {
    if (!active) return
    const t = setInterval(() => { if (!document.hidden) router.refresh() }, every)
    return () => clearInterval(t)
  }, [active, every, router])
  return null
}

// Shown while online and waiting
export function Searching() {
  return (
    <div className="mt-4 flex flex-col items-center rounded-3xl bg-white p-8 text-center shadow-sm">
      <div className="relative flex h-24 w-24 items-center justify-center">
        <span className="absolute h-24 w-24 animate-ping rounded-full bg-green-400/30" />
        <span className="absolute h-16 w-16 animate-pulse rounded-full bg-green-400/40" />
        <span className="relative flex h-10 w-10 items-center justify-center rounded-full bg-green-500 text-white"><Package size={20} /></span>
      </div>
      <p className="mt-4 text-lg font-extrabold">Looking for orders near you</p>
      <p className="mt-1 text-sm text-slate-500">New orders from sellers close to you appear here automatically. Keep this page open.</p>
    </div>
  )
}

export interface EarningRow { kind: string; amount: number; status: string; created_at: string }

// Earnings with a dropdown: Today / 7 days / 30 days / All time
export function EarningsCard({ rows, completed }: { rows: EarningRow[]; completed: { delivered_at: string | null }[] }) {
  const [range, setRange] = useState<'today' | '7' | '30' | 'all'>('today')
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => setNow(Date.now()), [])
  const t = now ?? 0
  const midnight = new Date(t); midnight.setHours(0, 0, 0, 0)
  const since = range === 'today' ? midnight.getTime() : range === '7' ? t - 7 * 86400e3 : range === '30' ? t - 30 * 86400e3 : 0
  const inRange = (iso: string) => new Date(iso).getTime() >= since
  const earned = rows.filter((r) => r.amount > 0 && inRange(r.created_at)).reduce((s, r) => s + Number(r.amount), 0)
  const trips = completed.filter((d) => d.delivered_at && inRange(d.delivered_at)).length
  const pending = rows.filter((r) => r.status === 'pending').reduce((s, r) => s + Number(r.amount), 0)
  const balance = rows.filter((r) => r.status === 'available' || r.kind === 'payout').reduce((s, r) => s + Number(r.amount), 0)
  return (
    <section className="mt-4 rounded-3xl bg-brand-900 p-5 text-white shadow-sm" aria-label="Earnings">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor="earn-range" className="text-sm font-semibold text-white/70">Earnings</label>
        <select id="earn-range" value={range} onChange={(e) => setRange(e.target.value as typeof range)} className="rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-sm font-bold text-white outline-none">
          <option className="text-slate-900" value="today">Today</option>
          <option className="text-slate-900" value="7">Last 7 days</option>
          <option className="text-slate-900" value="30">Last 30 days</option>
          <option className="text-slate-900" value="all">All time</option>
        </select>
      </div>
      <p className="mt-2 text-4xl font-extrabold tracking-tight text-gold-500">{now === null ? '…' : ugx(earned)}</p>
      <p className="mt-1 text-sm text-white/70">{trips} {trips === 1 ? 'delivery' : 'deliveries'}</p>
      <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-2xl bg-white/10 p-3"><p className="text-xs text-white/60">Waiting for buyer to confirm</p><p className="font-bold">{ugx(pending)}</p></div>
        <div className="rounded-2xl bg-white/10 p-3"><p className="text-xs text-white/60">Balance to receive</p><p className="font-bold">{ugx(balance)}</p></div>
      </div>
    </section>
  )
}

// A new order offered to this rider: one tap to accept, countdown, no reason needed to decline
export function OfferCard({ d }: { d: RiderDelivery }) {
  const router = useRouter()
  const total = 90
  const expires = d.offer_expires_at ? new Date(d.offer_expires_at).getTime() : null
  const [left, setLeft] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!expires) return
    const tick = () => {
      const s = Math.max(0, Math.ceil((expires - Date.now()) / 1000))
      setLeft(s)
      if (s === 0) router.refresh()
    }
    tick()
    const t = setInterval(tick, 1000)
    return () => clearInterval(t)
  }, [expires, router])

  async function answer(accept: boolean) {
    setBusy(true); setError('')
    const { error: e } = await createClient().rpc('rider_respond_delivery', { p_delivery: d.id, p_accept: accept, p_reason: null })
    setBusy(false)
    if (e) setError(e.message)
    router.refresh()
  }

  const pct = left === null ? 100 : Math.min(100, (left / total) * 100)
  return (
    <li className="overflow-hidden rounded-3xl border-2 border-green-500 bg-white shadow-lg">
      <div className="h-1.5 bg-slate-100"><div className="h-full bg-green-500 transition-all duration-1000 ease-linear" style={{ width: `${pct}%` }} /></div>
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-green-700">New order</p>
            <p className="text-3xl font-extrabold">{ugx(Number(d.fee))}</p>
          </div>
          <div className="text-right text-sm text-slate-600">
            {d.distance_km != null && <p className="font-bold text-slate-900">{d.distance_km} km to pickup</p>}
            <p>{d.item_count} item(s)</p>
            {left !== null && <p className="font-semibold text-amber-700">{left}s left</p>}
          </div>
        </div>
        <div className="mt-4 space-y-3 text-sm">
          <p className="flex gap-2"><MapPin size={16} className="mt-0.5 shrink-0 text-green-600" /><span><span className="block text-xs text-slate-500">Pick up</span><span className="font-semibold">{d.pickup_location ?? 'Address not set'}</span></span></p>
          <p className="flex gap-2"><MapPin size={16} className="mt-0.5 shrink-0 text-red-600" /><span><span className="block text-xs text-slate-500">Deliver to</span><span className="font-semibold">{d.dropoff_location}</span></span></p>
        </div>
        <button disabled={busy} onClick={() => answer(true)} className="mt-5 min-h-[56px] w-full rounded-full bg-green-600 text-lg font-extrabold text-white transition active:scale-95 disabled:opacity-60">Accept order</button>
        <button disabled={busy} onClick={() => answer(false)} className="mt-2 min-h-[44px] w-full rounded-full text-sm font-bold text-slate-500 hover:bg-slate-50">Decline</button>
        {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
      </div>
    </li>
  )
}
