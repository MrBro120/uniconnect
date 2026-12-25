import Link from 'next/link'
import { BadgeCheck, ImageOff, MapPin } from 'lucide-react'
import { formatPrice, timeAgo } from '@/lib/format'
import { mediaUrl } from '@/lib/media'
import { CONDITION_LABEL } from '@/lib/constants'
import { discountPercent, firstImageKey, type ProductListItem } from '@/lib/types'
import WishlistHeart from './WishlistHeart'
import Countdown from './Countdown'

interface Props {
  product: ProductListItem
  /** Name of the campus the item is listed on. */
  campus?: string | null
  /** Pass this to show the save (heart) button. */
  heart?: { saved: boolean; loggedIn: boolean }
  /** Only for a REAL, live flash sale. */
  flash?: { salePrice: number; endsAt: string }
  /** Top Selling: position (1, 2, 3…) and how many were sold recently. */
  rank?: number
  sold?: number
}

export default function ProductCard({ product, campus, heart, flash, rank, sold }: Props) {
  const src = mediaUrl(firstImageKey(product))
  const original = Number(product.price)
  const pct = flash ? discountPercent(original, flash.salePrice) : 0
  const shown = flash && pct > 0 ? flash.salePrice : original
  const condition = product.condition ? CONDITION_LABEL[product.condition] : null

  return (
    <div className="group relative h-full">
      <Link
        href={`/marketplace/${product.id}`}
        className="flex h-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition duration-200 hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.99]"
      >
        <div className="relative aspect-square overflow-hidden bg-slate-100">
          {src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={src} alt={product.title} loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-slate-300">
              <ImageOff size={32} />
            </div>
          )}
          {pct > 0 && <span className="absolute left-2 top-2 rounded-md bg-red-600 px-1.5 py-0.5 text-xs font-extrabold text-white">-{pct}%</span>}
          {rank ? <span className={`absolute left-2 top-2 flex h-7 min-w-[28px] items-center justify-center rounded-full px-2 text-xs font-extrabold shadow ${rank === 1 ? 'bg-gradient-to-br from-yellow-300 to-orange-500 text-brand-900' : rank <= 3 ? 'bg-gradient-to-br from-slate-100 to-slate-300 text-brand-900' : 'bg-brand-900 text-white'}`}>#{rank}</span> : null}
          {product.status === 'sold' && <span className="absolute left-2 top-2 rounded-md bg-slate-900 px-2 py-1 text-xs font-bold text-white">Sold</span>}
        </div>
        <div className="flex flex-1 flex-col gap-1 p-2.5">
          <h3 className="line-clamp-2 text-[13px] font-medium leading-snug text-slate-800 group-hover:text-brand-600 sm:text-sm">{product.title}</h3>
          <div className="flex flex-wrap items-baseline gap-x-2">
            <p className="text-base font-extrabold text-brand-900 sm:text-lg">{formatPrice(shown, product.currency)}</p>
            {pct > 0 && <p className="text-xs text-slate-400 line-through">{formatPrice(original, product.currency)}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
            {condition && <span className="rounded bg-brand-50 px-1.5 py-0.5 font-semibold text-brand-700">{condition}</span>}
            {campus && (
              <span className="flex min-w-0 items-center gap-0.5">
                <MapPin size={11} className="shrink-0" />
                <span className="truncate">{campus}</span>
              </span>
            )}
          </div>
          {flash ? (
            <div className="mt-auto space-y-1.5 pt-1.5">
              <Countdown endsAt={flash.endsAt} variant="text" className="block text-[11px] font-semibold text-red-600" />
              <span className="block rounded-full bg-gold-500 py-1.5 text-center text-xs font-bold text-brand-900">View deal</span>
            </div>
          ) : (
            <p className="mt-auto flex items-center gap-1 pt-1 text-[11px] text-slate-500">
              {sold ? <span className="mr-1 shrink-0 rounded-full bg-orange-100 px-1.5 py-0.5 font-bold text-orange-700">{sold} sold</span> : null}
              {product.seller?.is_verified && <BadgeCheck size={13} className="shrink-0 text-brand-600" />}
              <span className="truncate">{product.seller?.full_name || 'Student seller'} • {timeAgo(product.created_at)}</span>
            </p>
          )}
        </div>
      </Link>
      {heart && <WishlistHeart productId={product.id} initialSaved={heart.saved} loggedIn={heart.loggedIn} />}
    </div>
  )
}
