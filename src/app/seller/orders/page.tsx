import Link from 'next/link'
import { requireUser } from '@/lib/auth'
import { formatPrice, timeAgo } from '@/lib/format'
import { METHOD_LABEL, ORDER_SELECT, type OrderRow } from '@/lib/orders'
import StatusBadge from '@/components/StatusBadge'
import { SellerOrderActions } from '@/components/OrderActions'
import { SellerPickupForm } from '@/components/RiderParts'
import { MerchantForm, SellerPaymentCard, netLabel } from '@/components/MomoParts'

export const metadata = { title: 'Seller orders' }

export default async function SellerOrdersPage() {
  const { supabase, user } = await requireUser('/seller/orders')
  const [{ data }, { data: stats }, { data: merchant }] = await Promise.all([
    supabase.from('orders').select(ORDER_SELECT).eq('seller_id', user.id).order('created_at', { ascending: false }).limit(60),
    supabase.from('seller_stats').select('stock_rejections,warnings,restricted_until').eq('seller_id', user.id).maybeSingle(),
    supabase.from('seller_merchants').select('network,merchant_code,merchant_name').eq('seller_id', user.id).maybeSingle(),
  ])
  const orders = (data ?? []) as unknown as OrderRow[]
  const codes = new Map<string, { rider_code: string; rider_name: string; pickup_otp: string | null }>()
  for (const o of orders.filter((x) => x.delivery_method === 'uniconnect' && x.status === 'rider_assigned')) {
    const { data: inf } = await supabase.rpc('order_delivery_info', { p_order: o.id })
    if (inf) codes.set(o.id, inf as { rider_code: string; rider_name: string; pickup_otp: string | null })
  }
  const active = orders.filter((o) => !['completed', 'cancelled', 'rejected'].includes(o.status))
  const done = orders.filter((o) => ['completed', 'cancelled', 'rejected'].includes(o.status))
  const restricted = stats?.restricted_until && new Date(stats.restricted_until) > new Date()

  const card = (o: OrderRow, withActions: boolean) => (
    <li key={o.id} className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <Link href={`/orders/${o.id}`} className="font-bold hover:text-brand-600">{o.reference}</Link>
        <StatusBadge status={o.status} />
      </div>
      <ul className="mt-2 text-sm text-slate-700">{o.order_items.map((i) => <li key={i.id}>{i.quantity} × {i.title}</li>)}</ul>
      <p className="mt-1 text-sm text-slate-500">{formatPrice(o.total, o.currency)} · {METHOD_LABEL[o.delivery_method]} · {timeAgo(o.created_at)}</p>
      {withActions && o.status !== 'pending_acceptance' && o.status !== 'rejected' && (
        <p className="mt-1 text-sm text-slate-600">To: {o.delivery_location}{['accepted', 'preparing', 'ready_for_pickup', 'out_for_delivery'].includes(o.status) ? ` · Phone: ${o.contact_phone}` : ''}</p>
      )}
      {withActions && o.delivery_method === 'uniconnect' && ['accepted', 'preparing', 'ready_for_pickup'].includes(o.status) && <SellerPickupForm orderId={o.id} current={o.pickup_location} />}
      {withActions && o.delivery_method === 'uniconnect' && o.status === 'ready_for_pickup' && <p className="mt-2 text-sm text-slate-600">Looking for the nearest rider. The buyer pays your {netLabel(o.merchant_network)} code at delivery.</p>}
      {withActions && o.momo_txn_id && ['submitted', 'disputed'].includes(o.momo_status ?? '') && <SellerPaymentCard orderId={o.id} txn={o.momo_txn_id} amount={formatPrice(o.total, o.currency)} status={o.momo_status!} />}
      {o.momo_status === 'confirmed' && <p className="mt-2 text-sm font-semibold text-green-700">Paid to your code (ID {o.momo_txn_id})</p>}
      {codes.get(o.id) && <p className="mt-3 rounded-xl bg-gold-500/20 p-3 text-sm">Rider {codes.get(o.id)!.rider_name} (ID <b>{codes.get(o.id)!.rider_code}</b>) is coming. After you hand over the item, give the rider this pickup code: <span className="text-xl font-extrabold tracking-widest">{codes.get(o.id)!.pickup_otp}</span></p>}
      {withActions && <div className="mt-3"><SellerOrderActions id={o.id} status={o.status} method={o.delivery_method} /></div>}
    </li>
  )

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-3xl font-extrabold">Seller orders</h1>
      {restricted && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">New orders are paused on your account until {new Date(stats!.restricted_until!).toLocaleDateString()} because of repeated out-of-stock rejections. Contact an admin if this is a mistake.</p>}
      {!restricted && !!stats?.warnings && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">You have {stats.warnings} warning(s) for out-of-stock rejections. Keep your stock accurate to avoid restrictions.</p>}
      <div className="mt-4"><MerchantForm current={merchant} /></div>
      <h2 className="mt-6 text-lg font-extrabold">Active ({active.length})</h2>
      {active.length ? <ul className="mt-2 space-y-3">{active.map((o) => card(o, true))}</ul> : <p className="mt-2 text-slate-500">No active orders. When a buyer orders your item it appears here.</p>}
      {done.length > 0 && (<><h2 className="mt-8 text-lg font-extrabold">Completed, rejected and cancelled</h2><ul className="mt-2 space-y-3">{done.map((o) => card(o, false))}</ul></>)}
    </div>
  )
}
