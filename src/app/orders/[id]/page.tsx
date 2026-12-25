import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireUser } from '@/lib/auth'
import { formatPrice, timeAgo } from '@/lib/format'
import { METHOD_LABEL, ORDER_SELECT, STATUS_LABEL, type OrderRow } from '@/lib/orders'
import StatusBadge from '@/components/StatusBadge'
import { BuyerOrderActions } from '@/components/OrderActions'
import { RateRider } from '@/components/RiderParts'
import { PayButton } from '@/components/PaymentParts'
import { viewLink } from '@/lib/maps'
import { timeAgo as ago } from '@/lib/format'

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const { supabase, user } = await requireUser(`/orders/${id}`)
  const { data } = await supabase.from('orders').select(ORDER_SELECT).eq('id', id).maybeSingle()
  if (!data) notFound()
  const o = data as unknown as OrderRow
  const [{ data: history }, { data: seller }] = await Promise.all([
    supabase.from('order_status_history').select('status,note,created_at').eq('order_id', id).order('created_at'),
    supabase.from('profiles').select('full_name').eq('id', o.seller_id).maybeSingle(),
  ])
  const isBuyer = o.buyer_id === user.id
  const { data: infoRaw } = o.delivery_method === 'uniconnect' ? await supabase.rpc('order_delivery_info', { p_order: id }) : { data: null }
  const info = infoRaw as { status: string; rating: number | null; rider_code: string; rider_name: string; delivery_otp?: string | null; lat?: number; lng?: number; located_at?: string } | null

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <Link href={isBuyer ? '/orders' : '/seller/orders'} className="text-sm font-semibold text-brand-600">← Orders</Link>
      <div className="mt-2 flex items-center justify-between gap-2"><h1 className="text-2xl font-extrabold">{o.reference}</h1><StatusBadge status={o.status} /></div>
      <p className="text-sm text-slate-500">Seller: {seller?.full_name || 'Student seller'} · {timeAgo(o.created_at)}</p>

      <ul className="mt-4 space-y-1 rounded-2xl bg-white p-4 text-sm">
        {o.order_items.map((i) => (
          <li key={i.id} className="flex justify-between gap-3"><span>{i.quantity} × {i.title}</span><span className="font-semibold">{formatPrice(i.unit_price * i.quantity, o.currency)}</span></li>
        ))}
        <li className="flex justify-between border-t border-slate-100 pt-2 font-extrabold"><span>Total</span><span>{formatPrice(o.total, o.currency)}</span></li>
      </ul>

      <div className="mt-4 rounded-2xl bg-white p-4 text-sm">
        <p><span className="font-semibold">Method:</span> {METHOD_LABEL[o.delivery_method]}</p>
        <p><span className="font-semibold">Location:</span> {o.delivery_location}</p>
        {o.instructions && <p><span className="font-semibold">Instructions:</span> {o.instructions}</p>}
        {o.rejection_reason && <p className="mt-2 text-red-700"><span className="font-semibold">Rejected:</span> {o.rejection_reason}</p>}
      </div>

      {o.delivery_method === 'uniconnect' && (
        <div className="mt-4 rounded-2xl bg-white p-4 text-sm">
          <p className="font-bold">UniConnect rider delivery (fee {formatPrice(o.delivery_fee, o.currency)})</p>
          {o.payment_status !== 'verified' && !info && <p className="mt-1 text-slate-600">A rider is sent after the seller accepts and your payment is verified.</p>}
          {isBuyer && o.payment_status === 'unpaid' && ['accepted', 'preparing', 'ready_for_pickup'].includes(o.status) && <PayButton orderId={o.id} amountLabel={formatPrice(o.total, o.currency)} />}
          {o.payment_status === 'verified' && <p className="mt-1 font-semibold text-green-700">Payment verified</p>}
          {info && (
            <>
              <p className="mt-1">Rider {info.rider_name} · Rider ID <span className="font-bold tracking-widest">{info.rider_code}</span></p>
              {isBuyer && info.delivery_otp && <p className="mt-2 rounded-xl bg-gold-500/20 p-3">Your delivery code: <span className="text-xl font-extrabold tracking-widest">{info.delivery_otp}</span><br /><span className="text-xs">Give it to the rider only when you have the item in your hands.</span></p>}
              {info.lat != null && info.lng != null && info.located_at && <p className="mt-2"><a className="font-semibold text-brand-600 underline" target="_blank" rel="noopener noreferrer" href={viewLink(info.lat, info.lng)}>See where your rider is</a> <span className="text-slate-500">(updated {ago(info.located_at)})</span></p>}
              {isBuyer && info.status === 'delivered' && !info.rating && <RateRider orderId={o.id} />}
            </>
          )}
        </div>
      )}

      {isBuyer && <div className="mt-4"><BuyerOrderActions id={o.id} status={o.status} /></div>}

      <h2 className="mt-8 text-lg font-extrabold">Progress</h2>
      <ol className="mt-2 space-y-2">
        {(history ?? []).map((h, i) => (
          <li key={i} className="flex justify-between text-sm"><span className="font-semibold">{STATUS_LABEL[h.status] ?? h.status}</span><span className="text-slate-500">{timeAgo(h.created_at)}</span></li>
        ))}
      </ol>
    </div>
  )
}
