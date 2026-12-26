import Link from 'next/link'
import { notFound } from 'next/navigation'
import { BadgeCheck, ImageOff } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { isSaved } from '@/lib/auth'
import { formatPrice } from '@/lib/format'
import { mediaUrl } from '@/lib/media'
import { CONDITIONS } from '@/lib/constants'
import { DeleteListingButton, MarkSoldButton, MessageSellerButton } from '@/components/ListingActions'
import { ReportButton, SaveButton } from '@/components/SaveReport'
import { AddToCart } from '@/components/OrderActions'

interface Detail {
  id: string
  seller_id: string
  title: string
  description: string | null
  price: number
  currency: string
  category: string
  condition: string | null
  status: string
  stock_quantity: number
  created_at: string
  seller: { full_name: string | null; is_verified: boolean } | null
  product_images: { position: number; asset: { object_key: string } | null }[]
}

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()

  const supabase = await createClient()
  const [{ data }, { data: auth }] = await Promise.all([
    supabase
      .from('products')
      .select('id,seller_id,title,description,price,currency,category,condition,status,stock_quantity,created_at,seller:profiles(full_name,is_verified),product_images(position,asset:storage_assets(object_key))')
      .eq('id', id)
      .maybeSingle(),
    supabase.auth.getUser(),
  ])
  if (!data) notFound()

  const p = data as unknown as Detail
  const me = auth.user?.id
  // Only staff see when an item was uploaded. Buyers and other sellers never do.
  const isStaff = me ? ((await supabase.rpc('is_admin')).data === true) : false
  const isOwner = me === p.seller_id
  const images = [...p.product_images].sort((a, b) => a.position - b.position)
  const condition = CONDITIONS.find((c) => c.value === p.condition)?.label
  const saved = await isSaved(supabase, me, 'product', p.id)

  return (
    <div className="mx-auto grid max-w-6xl gap-8 px-4 py-8 md:grid-cols-2">
      <div className="space-y-3">
        {images.length ? (
          images.map((img, i) => {
            const src = mediaUrl(img.asset?.object_key)
            return src ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={i} src={src} alt={`${p.title} photo ${i + 1}`} loading={i === 0 ? 'eager' : 'lazy'} decoding="async" className="w-full rounded-2xl border border-slate-200 bg-white object-cover" />
            ) : null
          })
        ) : (
          <div className="flex aspect-[4/3] items-center justify-center rounded-2xl bg-slate-100 text-slate-400"><ImageOff size={40} /></div>
        )}
      </div>

      <div>
        <Link href="/marketplace" className="text-sm font-semibold text-brand-600">← Back to marketplace</Link>
        <h1 className="mt-2 text-3xl font-extrabold">{p.title}</h1>
        <p className="mt-2 text-3xl font-extrabold text-brand-600">{formatPrice(p.price, p.currency)}</p>
        {p.status === 'active' && p.stock_quantity > 0 && <p className="mt-1 text-sm font-semibold text-green-700">{p.stock_quantity} in stock</p>}
        {p.status === 'sold' && <p className="mt-2 inline-block rounded-md bg-slate-900 px-2 py-1 text-sm font-bold text-white">Sold</p>}
        <p className="mt-3 text-sm text-slate-500">{p.category}{condition ? ` • ${condition}` : ''}</p>
        {isStaff && <p className="mt-1 inline-block rounded-md bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800">Staff only: uploaded {new Date(p.created_at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</p>}

        <div className="mt-4 flex items-center gap-2 rounded-xl bg-white p-4 text-sm">
          {p.seller?.is_verified && <BadgeCheck size={18} className="text-brand-600" />}
          <Link href={`/u/${p.seller_id}`} className="font-semibold hover:text-brand-600">{p.seller?.full_name || 'Student seller'}</Link>
        </div>

        {p.description && <p className="mt-4 whitespace-pre-wrap text-slate-700">{p.description}</p>}

        <div className="mt-6 space-y-3">
          {isOwner ? (
            <div className="flex flex-wrap gap-2">
              <MarkSoldButton id={p.id} sold={p.status === 'sold'} />
              <DeleteListingButton id={p.id} redirectTo="/dashboard" />
            </div>
          ) : me ? (
            p.status === 'active' && (
              <>
                <AddToCart productId={p.id} stock={p.stock_quantity} loggedIn />
                <MessageSellerButton sellerId={p.seller_id} productId={p.id} label="Message seller" />
              </>
            )
          ) : (
            <Link href={`/login?next=/marketplace/${p.id}`} className="block w-full rounded-xl bg-brand-600 px-6 py-3.5 text-center font-bold text-white hover:bg-brand-700">Log in to buy or message the seller</Link>
          )}
          <div className="flex flex-wrap gap-2">
            <SaveButton targetType="product" targetId={p.id} initialSaved={saved} loggedIn={!!me} />
            {!isOwner && <ReportButton targetType="product" targetId={p.id} loggedIn={!!me} />}
          </div>
          <p className="text-xs text-slate-500">Safety tip: meet in a public campus place and inspect the item before paying.</p>
        </div>
      </div>
    </div>
  )
}
