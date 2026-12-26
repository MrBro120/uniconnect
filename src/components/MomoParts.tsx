'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

const btn = 'min-h-[44px] rounded-xl px-5 font-bold transition active:scale-95 disabled:opacity-50'
const input = 'min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-4 outline-none focus:border-brand-500'
const NET: Record<string, string> = { mtn: 'MTN MoMo', airtel: 'Airtel Money' }
export const netLabel = (n: string | null) => (n ? NET[n] ?? n : '')

function useRpc() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function call(name: string, args: Record<string, unknown>) {
    setBusy(true); setError('')
    const { error: e } = await createClient().rpc(name, args)
    setBusy(false)
    if (e) { setError(e.message); return false }
    router.refresh()
    return true
  }
  return { call, busy, error }
}

// ---------- Seller: my merchant code ----------
export function MerchantForm({ current }: { current: { network: string; merchant_code: string; merchant_name: string | null } | null }) {
  const { call, busy, error } = useRpc()
  const [net, setNet] = useState(current?.network ?? 'mtn')
  const [code, setCode] = useState(current?.merchant_code ?? '')
  const [name, setName] = useState(current?.merchant_name ?? '')
  const [saved, setSaved] = useState(false)
  return (
    <form
      onSubmit={async (e) => { e.preventDefault(); setSaved(false); if (await call('set_my_merchant', { p_network: net, p_code: code, p_name: name })) setSaved(true) }}
      className={`rounded-2xl border p-4 ${current ? 'border-slate-200 bg-white' : 'border-amber-300 bg-amber-50'}`}
    >
      <p className="font-bold">{current ? 'Your MoMo merchant code' : 'Add your MoMo merchant code to get paid'}</p>
      <p className="mt-1 text-xs text-slate-600">Buyers who choose UniConnect rider delivery pay this code directly, so the money goes straight to you. Without it, buyers cannot choose rider delivery for your items.</p>
      <div className="mt-3 flex gap-2" role="radiogroup" aria-label="Network">
        {(['mtn', 'airtel'] as const).map((n) => (
          <button type="button" key={n} role="radio" aria-checked={net === n} onClick={() => setNet(n)} className={`min-h-[44px] flex-1 rounded-xl border px-3 text-sm font-bold ${net === n ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white'}`}>{NET[n]}</button>
        ))}
      </div>
      <label htmlFor="mc" className="mt-3 block text-sm font-semibold">Merchant code</label>
      <input id="mc" required inputMode="text" value={code} onChange={(e) => setCode(e.target.value)} className={input} />
      <label htmlFor="mn" className="mt-3 block text-sm font-semibold">Name shown on the code (optional)</label>
      <input id="mn" value={name} onChange={(e) => setName(e.target.value)} placeholder="So the buyer sees the right name" className={input} />
      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
      {saved && <p role="status" className="mt-2 text-sm font-semibold text-green-700">Saved.</p>}
      <button disabled={busy} className={`${btn} mt-3 bg-brand-600 text-white`}>{busy ? 'Saving…' : 'Save code'}</button>
    </form>
  )
}

// ---------- Rider: enter the Transaction ID ----------
export function RiderPayStep({ deliveryId, amount, network, code, name }: { deliveryId: string; amount: number; network: string | null; code: string | null; name: string | null }) {
  const { call, busy, error } = useRpc()
  const [txn, setTxn] = useState('')
  return (
    <div className="mt-3 rounded-xl bg-amber-50 p-3">
      <p className="text-sm font-bold">Step 1: the buyer pays the seller</p>
      <p className="mt-1 text-sm">Ask the buyer to send exactly <b>UGX {Number(amount).toLocaleString()}</b> to {netLabel(network)} merchant code</p>
      <p className="my-1 text-2xl font-extrabold tracking-widest">{code}</p>
      {name && <p className="text-xs text-slate-600">Name on the code: {name}</p>}
      <p className="mt-2 text-xs text-slate-600">Never take cash. The money goes straight to the seller. Check that the name on the buyer&apos;s phone matches, then copy the Transaction ID from their confirmation message.</p>
      <div className="mt-2 flex gap-2">
        <input value={txn} onChange={(e) => setTxn(e.target.value)} placeholder="Transaction ID" autoCapitalize="characters" className={input} />
        <button disabled={busy || txn.trim().length < 6} onClick={() => call('rider_submit_payment', { p_delivery: deliveryId, p_txn: txn, p_amount: amount })} className={`${btn} bg-green-600 text-white`}>Send</button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  )
}

// ---------- Seller: confirm a payment ----------
export function SellerPaymentCard({ orderId, txn, amount, status }: { orderId: string; txn: string; amount: string; status: string }) {
  const { call, busy, error } = useRpc()
  const [sms, setSms] = useState('')
  if (status === 'disputed') return <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">You told us this payment (ID {txn}) did not arrive. UniConnect is checking it.</p>
  return (
    <div className="mt-3 rounded-xl border border-green-300 bg-green-50 p-3">
      <p className="text-sm font-bold">Payment sent: {amount}</p>
      <p className="mt-1 text-sm">The rider entered Transaction ID <b className="tracking-wider">{txn}</b>. Check your {`MoMo`} messages. Did you receive this money?</p>
      <label htmlFor={`sms${orderId}`} className="mt-2 block text-xs font-semibold">Paste the MoMo message (optional, we check the ID matches)</label>
      <textarea id={`sms${orderId}`} rows={2} value={sms} onChange={(e) => setSms(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm outline-none focus:border-brand-500" />
      <div className="mt-2 flex flex-wrap gap-2">
        <button disabled={busy} onClick={() => call('seller_confirm_payment', { p_order: orderId, p_received: true, p_sms: sms })} className={`${btn} bg-green-600 text-white`}>Yes, I received it</button>
        <button disabled={busy} onClick={() => { if (window.confirm('Only say this if the money is NOT in your account. UniConnect will check with the network.')) void call('seller_confirm_payment', { p_order: orderId, p_received: false, p_sms: null }) }} className={`${btn} border border-red-300 bg-white text-red-600`}>Not received</button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  )
}

// ---------- CEO ----------
export function ResolvePayment({ orderId }: { orderId: string }) {
  const { call, busy, error } = useRpc()
  const [note, setNote] = useState('')
  return (
    <div className="mt-2 space-y-2">
      <input aria-label="Reason" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Reason (what you checked)" className={input} />
      <div className="flex flex-wrap gap-2">
        <button disabled={busy} onClick={() => call('admin_resolve_payment', { p_order: orderId, p_outcome: 'confirm', p_note: note })} className="rounded-lg bg-green-600 px-3 py-2 text-sm font-bold text-white">Payment was received</button>
        <button disabled={busy} onClick={() => call('admin_resolve_payment', { p_order: orderId, p_outcome: 'reject', p_note: note })} className="rounded-lg border border-red-300 px-3 py-2 text-sm font-bold text-red-600">Not received</button>
      </div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </div>
  )
}

export function DuePaidButton({ id }: { id: string }) {
  const { call, busy, error } = useRpc()
  return (
    <span>
      <button disabled={busy} onClick={() => call('admin_mark_due_paid', { p_id: id })} className="rounded-lg bg-green-600 px-3 py-2 text-sm font-bold text-white">Mark collected</button>
      {error && <span role="alert" className="ml-2 text-sm text-red-600">{error}</span>}
    </span>
  )
}
