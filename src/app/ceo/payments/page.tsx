import Link from 'next/link'
import { redirect } from 'next/navigation'
import { requireUser } from '@/lib/auth'
import { formatPrice, timeAgo } from '@/lib/format'
import { CommissionForm, RefundForm, SettlementPaidButton } from '@/components/PaymentParts'
import { DuePaidButton, ResolvePayment } from '@/components/MomoParts'

export const metadata = { title: 'Payments and settlements' }

export default async function AdminPaymentsPage() {
  const { supabase, user } = await requireUser('/ceo/payments')
  const { data: me } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
  if (me?.role !== 'admin') redirect('/')

  const [pays, sets, rates, events, refunds, dues, open] = await Promise.all([
    supabase.from('payments').select('id,reference,amount,currency,status,provider,created_at,order:orders(reference)').order('created_at', { ascending: false }).limit(30),
    supabase.from('seller_settlements').select('id,seller_id,gross,commission_percent,commission,net,status,created_at,order:orders(reference)').order('created_at', { ascending: false }).limit(30),
    supabase.from('commission_rates').select('kind,percent').order('kind'),
    supabase.from('payment_events').select('id,provider,result,created_at').order('created_at', { ascending: false }).limit(15),
    supabase.from('refunds').select('id,amount,reason,created_at').order('created_at', { ascending: false }).limit(15),
    supabase.from('seller_dues').select('id,seller_id,commission,delivery_fee,amount_due,status,created_at,order:orders(reference)').order('created_at', { ascending: false }).limit(60),
    supabase.from('orders').select('id,reference,total,currency,momo_txn_id,momo_status,merchant_network,merchant_code,seller_id,momo_submitted_at').in('momo_status', ['submitted', 'disputed']).order('momo_submitted_at', { ascending: true }).limit(40),
  ])
  if (pays.error) return <div className="mx-auto max-w-3xl px-4 py-8"><p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Payments are not set up yet. Run supabase/phase3_payments_calls.sql in Supabase.</p></div>

  type Pay = { id: string; reference: string; amount: number; currency: string; status: string; provider: string | null; created_at: string; order: { reference: string } | null }
  type Set = { id: string; gross: number; commission_percent: number; commission: number; net: number; status: string; created_at: string; order: { reference: string } | null; seller_id: string }
  type Due = { id: string; seller_id: string; commission: number; delivery_fee: number; amount_due: number; status: string; created_at: string; order: { reference: string } | null }
  type Open = { id: string; reference: string; total: number; currency: string; momo_txn_id: string | null; momo_status: string; merchant_network: string | null; merchant_code: string | null; seller_id: string; momo_submitted_at: string | null }
  const setRows = (sets.data ?? []) as unknown as Set[]
  const dueRows = (dues.data ?? []) as unknown as Due[]
  const openRows = (open.data ?? []) as unknown as Open[]
  // seller_id points at auth.users, so names are fetched separately
  const ids = Array.from(new Set([...dueRows.map((d) => d.seller_id), ...openRows.map((d) => d.seller_id), ...setRows.map((d) => d.seller_id)]))
  const { data: names } = ids.length ? await supabase.from('profiles').select('id,full_name').in('id', ids) : { data: [] as { id: string; full_name: string | null }[] }
  const nameOf = new Map((names ?? []).map((n) => [n.id, n.full_name || 'Seller']))
  const owed = dueRows.filter((d) => d.status === 'pending').reduce((s, d) => s + Number(d.amount_due), 0)
  const payRows = (pays.data ?? []) as unknown as Pay[]

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <Link href="/ceo" className="text-sm font-semibold text-brand-600">← CEO dashboard</Link>
      <h1 className="mt-2 text-3xl font-extrabold">Payments and settlements</h1>
      <p className="mt-2 rounded-xl bg-blue-50 p-3 text-sm text-blue-900">Buyers pay each seller&apos;s MTN or Airtel merchant code directly. UniConnect never holds the money. Sellers owe UniConnect the commission plus the delivery fee (the buyer paid it to the seller).</p>

      <h2 className="mt-6 text-xl font-extrabold">Payments needing attention ({openRows.length})</h2>
      {openRows.length ? <ul className="mt-2 space-y-2">{openRows.map((o) => (
        <li key={o.id} className={`rounded-xl p-3 text-sm ${o.momo_status === 'disputed' ? 'bg-red-50' : 'bg-white'}`}>
          <p className="font-semibold">{o.reference} · {formatPrice(o.total, o.currency)} · ID {o.momo_txn_id} · {o.momo_status === 'disputed' ? 'SELLER SAYS NOT RECEIVED' : 'waiting for seller'}</p>
          <p className="text-slate-600">Seller {nameOf.get(o.seller_id)} · {o.merchant_network?.toUpperCase()} code {o.merchant_code}{o.momo_submitted_at ? ` · ${timeAgo(o.momo_submitted_at)}` : ''}</p>
          <p className="text-xs text-slate-500">Check the Transaction ID in your own MTN/Airtel merchant statement or ask the network, then decide.</p>
          <ResolvePayment orderId={o.id} />
        </li>))}</ul> : <p className="mt-2 text-slate-500">Nothing waiting.</p>}

      <h2 className="mt-8 text-xl font-extrabold">Money sellers owe UniConnect</h2>
      <p className="mt-1 text-sm text-slate-600">Still to collect: <b>UGX {Math.round(owed).toLocaleString()}</b></p>
      {dueRows.length ? <ul className="mt-2 space-y-2">{dueRows.map((d) => (
        <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white p-3 text-sm">
          <span>{d.order?.reference} · {nameOf.get(d.seller_id)}: commission {Math.round(d.commission).toLocaleString()} + delivery {Math.round(d.delivery_fee).toLocaleString()} = <b>{Math.round(d.amount_due).toLocaleString()}</b></span>
          {d.status === 'pending' ? <DuePaidButton id={d.id} /> : <span className="font-semibold text-green-700">Collected</span>}
        </li>))}</ul> : <p className="mt-2 text-slate-500">Nothing owed yet.</p>}

      <h2 className="mt-6 text-xl font-extrabold">Commission rates</h2>
      <div className="mt-2 rounded-2xl bg-white p-4"><CommissionForm rates={(rates.data ?? []) as { kind: string; percent: number }[]} /></div>

      <h2 className="mt-8 text-xl font-extrabold">Payments</h2>
      {payRows.length ? <ul className="mt-2 space-y-2">{payRows.map((p) => (
        <li key={p.id} className="rounded-xl bg-white p-3 text-sm">
          <p className="font-semibold">{p.reference} · {p.order?.reference} · {formatPrice(p.amount, p.currency)} · {p.status} <span className="font-normal text-slate-500">{timeAgo(p.created_at)}</span></p>
          {p.status === 'succeeded' && <RefundForm paymentId={p.id} max={p.amount} />}
        </li>))}</ul> : <p className="mt-2 text-slate-500">No payments yet.</p>}

      <h2 className="mt-8 text-xl font-extrabold">Seller settlements</h2>
      {setRows.length ? <ul className="mt-2 space-y-2">{setRows.map((s) => (
        <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white p-3 text-sm">
          <span>{s.order?.reference} · {nameOf.get(s.seller_id)}: sold {Math.round(s.gross).toLocaleString()}, commission {s.commission_percent}% = {Math.round(s.commission).toLocaleString()}, <b>pay seller {Math.round(s.net).toLocaleString()}</b></span>
          {s.status === 'pending' ? <SettlementPaidButton id={s.id} /> : <span className="font-semibold text-green-700">Paid</span>}
        </li>))}</ul> : <p className="mt-2 text-slate-500">No settlements yet. They are created when a paid order is completed.</p>}

      <h2 className="mt-8 text-xl font-extrabold">Refunds recorded</h2>
      {(refunds.data ?? []).length ? <ul className="mt-2 space-y-1 text-sm">{(refunds.data as { id: string; amount: number; reason: string; created_at: string }[]).map((r) => <li key={r.id} className="rounded-xl bg-white p-3">{Math.round(r.amount).toLocaleString()} · {r.reason} · {timeAgo(r.created_at)}</li>)}</ul> : <p className="mt-2 text-slate-500">None.</p>}

      <h2 className="mt-8 text-xl font-extrabold">Provider notifications (log)</h2>
      {(events.data ?? []).length ? <ul className="mt-2 space-y-1 text-sm">{(events.data as { id: string; provider: string; result: string | null; created_at: string }[]).map((e) => <li key={e.id} className="rounded-xl bg-white p-3">{e.provider} · {e.result ?? 'received'} · {timeAgo(e.created_at)}</li>)}</ul> : <p className="mt-2 text-slate-500">None.</p>}
    </div>
  )
}
