import { requireUser } from '@/lib/auth'
import { formatPrice } from '@/lib/format'
import { EndFlashButton, RequestFlashButton, SellerFlashForm, type SellerProduct } from '@/components/FlashSellerParts'

export const metadata = { title: 'My Flash Sales' }

interface Campaign { id: string; sale_price: number; starts_at: string; ends_at: string; is_active: boolean; product: { title: string; price: number; currency: string } | null }

export default async function SellerFlashPage() {
  const { supabase, user } = await requireUser('/seller/flash')
  const { data: access, error } = await supabase.from('flash_sellers').select('status').eq('seller_id', user.id).maybeSingle()

  if (error) {
    return (
      <div className="mx-auto max-w-xl px-4 py-8">
        <h1 className="text-3xl font-extrabold">My Flash Sales</h1>
        <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Flash Sales are not switched on yet. The site owner needs to run supabase/phase5_flash_top.sql in Supabase.</p>
      </div>
    )
  }

  const status = (access?.status as string | undefined) ?? null
  const approved = status === 'approved'

  const [{ data: prods }, { data: camps }] = approved
    ? await Promise.all([
        supabase.from('products').select('id,title,price,currency,stock_quantity').eq('seller_id', user.id).eq('status', 'active').gt('stock_quantity', 0).order('created_at', { ascending: false }).limit(100),
        supabase.from('flash_sales').select('id,sale_price,starts_at,ends_at,is_active,product:products(title,price,currency)').eq('created_by', user.id).order('created_at', { ascending: false }).limit(30),
      ])
    : [{ data: [] }, { data: [] }]
  const products = (prods ?? []) as unknown as SellerProduct[]
  const campaigns = (camps ?? []) as unknown as Campaign[]
  const now = Date.now()

  return (
    <div className="mx-auto max-w-xl px-4 py-8">
      <h1 className="text-3xl font-extrabold">My Flash Sales</h1>
      <p className="mt-2 text-slate-600">Put your items on the homepage Flash Sales row at a price you choose, for a limited time.</p>

      {!status && (
        <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-5">
          <p className="font-semibold">Flash Sales are for approved sellers.</p>
          <p className="mt-1 text-sm text-slate-600">Send a request. An admin will review it and you will get a notification.</p>
          <div className="mt-4"><RequestFlashButton /></div>
        </div>
      )}
      {status === 'pending' && <p className="mt-5 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">Your request was sent. You will get a notification when an admin approves it.</p>}
      {status === 'revoked' && <p className="mt-5 rounded-2xl bg-red-50 p-4 text-sm text-red-800">Your Flash Sales access is turned off. Contact UniConnect support if you think this is a mistake.</p>}

      {approved && (
        <>
          <div className="mt-5">
            {products.length ? <SellerFlashForm products={products} /> : <p className="rounded-2xl bg-slate-50 p-4 text-sm text-slate-600">You have no active items in stock to promote. List an item first.</p>}
          </div>
          <h2 className="mt-8 text-lg font-extrabold">Your flash sales</h2>
          <ul className="mt-2 space-y-2">
            {campaigns.length === 0 && <li className="text-sm text-slate-500">No flash sales yet.</li>}
            {campaigns.map((c) => {
              const live = c.is_active && new Date(c.starts_at).getTime() <= now && new Date(c.ends_at).getTime() > now
              const ended = !c.is_active || new Date(c.ends_at).getTime() <= now
              return (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{c.product?.title ?? 'Removed item'} <span className={`ml-1 rounded-full px-2 py-0.5 text-xs font-bold ${live ? 'bg-emerald-50 text-emerald-700' : ended ? 'bg-slate-100 text-slate-600' : 'bg-blue-50 text-blue-700'}`}>{live ? 'Live' : ended ? 'Ended' : 'Scheduled'}</span></p>
                    <p className="text-xs text-slate-500">{c.product ? `${formatPrice(c.sale_price, c.product.currency)} (was ${formatPrice(c.product.price, c.product.currency)})` : formatPrice(c.sale_price, 'UGX')} · ends {new Date(c.ends_at).toLocaleString()}</p>
                  </div>
                  {!ended && <EndFlashButton id={c.id} />}
                </li>
              )
            })}
          </ul>
        </>
      )}
    </div>
  )
}
