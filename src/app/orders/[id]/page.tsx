import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireUser } from '@/lib/auth'
import { formatPrice, timeAgo } from '@/lib/format'
import { METHOD_LABEL, ORDER_SELECT, STATUS_LABEL, type OrderRow } from '@/lib/orders'
import StatusBadge from '@/components/StatusBadge'
import { BuyerOrderActions } from '@/components/OrderActions'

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
