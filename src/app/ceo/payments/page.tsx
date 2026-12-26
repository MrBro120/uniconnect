import Link from 'next/link'
import { redirect } from 'next/navigation'
import { requireUser } from '@/lib/auth'
import { formatPrice, timeAgo } from '@/lib/format'
import { CommissionForm, RefundForm, SettlementPaidButton } from '@/components/PaymentParts'

export const metadata = { title: 'Payments and settlements' }

export default async function AdminPaymentsPage() {
  const { supabase, user } = await requireUser('/ceo/payments')
  const { data: me } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
  if (me?.role !== 'admin') redirect('/')

  const [pays, sets, rates, events, refunds] = await Promise.all([
    supabase.from('payments').select('id,reference,amount,currency,status,provider,created_at,order:orders(reference)').order('created_at', { ascending: false }).limit(30),
    supabase.from('seller_settlements').select('id,gross,commission_percent,commission,net,status,created_at,order:orders(reference),seller:profiles(full_name)').order('created_at', { ascending: false }).limit(30),
    supabase.from('commission_rates').select('kind,percent').order('kind'),
    supabase.from('payment_events').select('id,provider,result,created_at').order('created_at', { ascending: false }).limit(15),
    supabase.from('refunds').select('id,amount,reason,created_at').order('created_at', { ascending: false }).limit(15),
  ])
  if (pays.error) return <div className="mx-auto max-w-3xl px-4 py-8"><p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Payments are not set up yet. Run supabase/phase3_payments_calls.sql in Supabase.</p></div>

  type Pay = { id: string; reference: string; amount: number; currency: string; status: string; provider: string | null; created_at: string; order: { reference: string } | null }
  type Set = { id: string; gross: number; commission_percent: number; commission: number; net: number; status: string; created_at: string; order: { reference: string } | null; seller: { full_name: string | null } | null }
  const payRows = (pays.data ?? []) as unknown as Pay[]
  const setRows = (sets.data ?? []) as unknown as Set[]

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <Link href="/ceo" className="text-sm font-semibold text-brand-600">← CEO dashboard</Link>
      <h1 className="mt-2 text-3xl font-extrabold">Payments and settlements</h1>
      <p className="mt-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">No payment provider is connected yet, so no real payment can arrive. This page is ready for when one is added.</p>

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
          <span>{s.order?.reference} · {s.seller?.full_name || 'Seller'}: sold {Math.round(s.gross).toLocaleString()}, commission {s.commission_percent}% = {Math.round(s.commission).toLocaleString()}, <b>pay seller {Math.round(s.net).toLocaleString()}</b></span>
          {s.status === 'pending' ? <SettlementPaidButton id={s.id} /> : <span className="font-semibold text-green-700">Paid</span>}
        </li>))}</ul> : <p className="mt-2 text-slate-500">No settlements yet. They are created when a paid order is completed.</p>}

      <h2 className="mt-8 text-xl font-extrabold">Refunds recorded</h2>
      {(refunds.data ?? []).length ? <ul className="mt-2 space-y-1 text-sm">{(refunds.data as { id: string; amount: number; reason: string; created_at: string }[]).map((r) => <li key={r.id} className="rounded-xl bg-white p-3">{Math.round(r.amount).toLocaleString()} · {r.reason} · {timeAgo(r.created_at)}</li>)}</ul> : <p className="mt-2 text-slate-500">None.</p>}

      <h2 className="mt-8 text-xl font-extrabold">Provider notifications (log)</h2>
      {(events.data ?? []).length ? <ul className="mt-2 space-y-1 text-sm">{(events.data as { id: string; provider: string; result: string | null; created_at: string }[]).map((e) => <li key={e.id} className="rounded-xl bg-white p-3">{e.provider} · {e.result ?? 'received'} · {timeAgo(e.created_at)}</li>)}</ul> : <p className="mt-2 text-slate-500">None.</p>}
    </div>
  )
}
