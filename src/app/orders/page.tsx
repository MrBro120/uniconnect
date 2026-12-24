import Link from 'next/link'
import { requireUser } from '@/lib/auth'
import { formatPrice, timeAgo } from '@/lib/format'
import { ORDER_SELECT, type OrderRow } from '@/lib/orders'
import StatusBadge from '@/components/StatusBadge'

export const metadata = { title: 'My orders' }

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ placed?: string }> }) {
  const { placed } = await searchParams
  const { supabase, user } = await requireUser('/orders')
  const { data } = await supabase.from('orders').select(ORDER_SELECT).eq('buyer_id', user.id).order('created_at', { ascending: false }).limit(50)
  const orders = (data ?? []) as unknown as OrderRow[]

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-3xl font-extrabold">My orders</h1>
      {placed && <p role="status" className="mt-4 rounded-xl bg-green-50 p-3 text-sm font-semibold text-green-800">Order placed. The seller has been notified.</p>}
      {orders.length ? (
        <ul className="mt-4 space-y-3">
          {orders.map((o) => (
            <li key={o.id}>
              <Link href={`/orders/${o.id}`} className="block rounded-2xl border border-slate-200 bg-white p-4 hover:shadow">
                <div className="flex items-center justify-between gap-2"><span className="font-bold">{o.reference}</span><StatusBadge status={o.status} /></div>
                <p className="mt-1 truncate text-sm text-slate-600">{o.order_items.map((i) => `${i.quantity}× ${i.title}`).join(', ')}</p>
                <p className="mt-1 text-sm text-slate-500">{formatPrice(o.total, o.currency)} · {timeAgo(o.created_at)}</p>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-10 text-center text-slate-500">You have no orders yet. <Link href="/marketplace" className="font-semibold text-brand-600">Start shopping</Link></p>
      )}
    </div>
  )
}
