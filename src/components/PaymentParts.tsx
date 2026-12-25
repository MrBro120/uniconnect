'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

const btn = 'min-h-[44px] rounded-xl px-5 font-bold transition active:scale-95 disabled:opacity-50'

export function PayButton({ orderId, amountLabel }: { orderId: string; amountLabel: string }) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  async function pay() {
    setBusy(true); setMsg('')
    const res = await fetch('/api/payments/initiate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orderId }) })
    const j = await res.json().catch(() => ({}))
    setBusy(false)
    if (res.ok && j.redirectUrl) { window.location.href = j.redirectUrl; return }
    setMsg(j.message || j.error || 'Could not start the payment.')
  }
  return (
    <div className="mt-3">
      <button disabled={busy} onClick={pay} className={`${btn} bg-gold-500 text-brand-900`}>{busy ? 'Please wait…' : `Pay ${amountLabel}`}</button>
      {msg && <p role="status" className="mt-2 text-sm text-slate-700">{msg}</p>}
    </div>
  )
}

function useAdminRpc() {
  const router = useRouter()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function call(name: string, args: Record<string, unknown>) {
    setBusy(true); setError('')
    const { error: e } = await createClient().rpc(name, args)
    setBusy(false)
    if (e) setError(e.message); else router.refresh()
  }
  return { call, error, busy }
}

export function RefundForm({ paymentId, max }: { paymentId: string; max: number }) {
  const { call, error, busy } = useAdminRpc()
  const [amount, setAmount] = useState(String(max))
  const [reason, setReason] = useState('')
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <input aria-label="Refund amount" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} className="min-h-[44px] w-28 rounded-xl border border-slate-300 px-3 text-sm" />
      <input aria-label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason" className="min-h-[44px] w-44 rounded-xl border border-slate-300 px-3 text-sm" />
      <button disabled={busy} onClick={() => call('admin_record_refund', { p_payment: paymentId, p_amount: Number(amount), p_reason: reason })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold">Record refund</button>
      {error && <p role="alert" className="w-full text-sm text-red-600">{error}</p>}
    </div>
  )
}

export function SettlementPaidButton({ id }: { id: string }) {
  const { call, error, busy } = useAdminRpc()
  return (
    <span>
      <button disabled={busy} onClick={() => call('admin_mark_settlement_paid', { p_id: id })} className="rounded-lg bg-green-600 px-3 py-2 text-sm font-bold text-white">Mark paid</button>
      {error && <span role="alert" className="ml-2 text-sm text-red-600">{error}</span>}
    </span>
  )
}

export function CommissionForm({ rates }: { rates: { kind: string; percent: number }[] }) {
  const router = useRouter()
  const [vals, setVals] = useState<Record<string, string>>(Object.fromEntries(rates.map((r) => [r.kind, String(r.percent)])))
  const [msg, setMsg] = useState('')
  async function save() {
    setMsg('')
    for (const r of rates) {
      const n = Number(vals[r.kind])
      if (!Number.isFinite(n) || n < 0 || n > 100) { setMsg('Use a number from 0 to 100.'); return }
      const { error } = await createClient().from('commission_rates').update({ percent: n }).eq('kind', r.kind)
      if (error) { setMsg(error.message); return }
    }
    setMsg('Saved.'); router.refresh()
  }
  const label: Record<string, string> = { product: 'Marketplace products', service: 'Services', gig: 'Gigs' }
  return (
    <div className="space-y-3">
      {rates.map((r) => (
        <div key={r.kind} className="flex items-center gap-3">
          <label htmlFor={`rate-${r.kind}`} className="w-44 text-sm font-semibold">{label[r.kind] ?? r.kind} (%)</label>
          <input id={`rate-${r.kind}`} inputMode="decimal" value={vals[r.kind]} onChange={(e) => setVals({ ...vals, [r.kind]: e.target.value })} className="min-h-[44px] w-24 rounded-xl border border-slate-300 px-3" />
        </div>
      ))}
      <button onClick={save} className={`${btn} bg-brand-600 text-white`}>Save commission rates</button>
      {msg && <p role="status" className="text-sm text-slate-600">{msg}</p>}
      <p className="text-xs text-slate-500">Only marketplace product commission is applied automatically for now. Services and gigs rates are stored for when those payments are added.</p>
    </div>
  )
}
