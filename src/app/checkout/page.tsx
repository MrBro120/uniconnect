import { redirect } from 'next/navigation'
import { requireUser } from '@/lib/auth'
import { formatPrice } from '@/lib/format'
import { CheckoutForm } from '@/components/OrderActions'

export const metadata = { title: 'Checkout' }

export default async function CheckoutPage() {
  const { supabase, user } = await requireUser('/checkout')
  const { data } = await supabase.from('cart_items').select('product_id,quantity,product:products(title,price,currency)').eq('user_id', user.id)
  const rows = (data ?? []) as unknown as { product_id: string; quantity: number; product: { title: string; price: number; currency: string } | null }[]
  if (!rows.length) redirect('/cart')
  const { data: feeRow } = await supabase.from('platform_settings').select('value').eq('key', 'uniconnect_delivery_fee').maybeSingle()
  const riderFee = Number(feeRow?.value ?? 5000)
  const total = rows.reduce((s, r) => s + Number(r.product?.price ?? 0) * r.quantity, 0)
  const cur = rows[0].product?.currency ?? 'UGX'

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-3xl font-extrabold">Checkout</h1>
      <ul className="mt-4 space-y-1 rounded-2xl bg-white p-4 text-sm">
        {rows.map((r) => (
          <li key={r.product_id} className="flex justify-between gap-3"><span className="truncate">{r.quantity} × {r.product?.title}</span><span className="font-semibold">{formatPrice(Number(r.product?.price ?? 0) * r.quantity, r.product?.currency ?? cur)}</span></li>
        ))}
        <li className="flex justify-between border-t border-slate-100 pt-2 font-extrabold"><span>Total</span><span>{formatPrice(total, cur)}</span></li>
      </ul>
      <p className="mt-2 text-xs text-slate-500">Items from different sellers become separate orders. The seller confirms stock before anything is final. For rider delivery you pay the seller’s MoMo merchant code when the item arrives.</p>
      <div className="mt-4">
        <CheckoutForm items={rows.map((r) => ({ product_id: r.product_id, quantity: r.quantity }))} defaultPhone="" riderFee={riderFee} />
      </div>
    </div>
  )
}
