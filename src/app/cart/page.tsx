import Link from 'next/link'
import { ShoppingCart } from 'lucide-react'
import { requireUser } from '@/lib/auth'
import { mediaUrl } from '@/lib/media'
import { CartView, type CartLine } from '@/components/OrderActions'

export const metadata = { title: 'Your cart' }

export default async function CartPage() {
  const { supabase, user } = await requireUser('/cart')
  const { data } = await supabase
    .from('cart_items')
    .select('id,quantity,product:products(id,title,price,currency,stock_quantity,status,seller_id,product_images(position,asset:storage_assets(object_key)))')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })

  type Raw = { id: string; quantity: number; product: { id: string; title: string; price: number; currency: string; stock_quantity: number; status: string; seller_id: string; product_images: { position: number; asset: { object_key: string } | null }[] } | null }
  const lines: CartLine[] = ((data ?? []) as unknown as Raw[])
    .filter((r) => r.product)
    .map((r) => {
      const p = r.product!
      const first = [...p.product_images].sort((a, b) => a.position - b.position)[0]
      return { id: r.id, quantity: r.quantity, product: { id: p.id, title: p.title, price: Number(p.price), currency: p.currency, stock_quantity: p.stock_quantity, status: p.status, seller_id: p.seller_id, image: mediaUrl(first?.asset?.object_key) ?? null } }
    })

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-3xl font-extrabold">Your cart</h1>
      {lines.length ? (
        <CartView lines={lines} />
      ) : (
        <div className="mt-10 text-center text-slate-500">
          <ShoppingCart className="mx-auto" size={40} />
          <p className="mt-3">Your cart is empty.</p>
          <Link href="/marketplace" className="mt-4 inline-block rounded-xl bg-brand-600 px-6 py-3 font-bold text-white">Browse the marketplace</Link>
        </div>
      )}
    </div>
  )
}
