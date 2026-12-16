import Link from 'next/link'
import { BadgeCheck, ImageOff } from 'lucide-react'
import { formatPrice, timeAgo } from '@/lib/format'
import { mediaUrl } from '@/lib/media'
import { firstImageKey, type ProductListItem } from '@/lib/types'

export default function ProductCard({ product }: { product: ProductListItem }) {
  const src = mediaUrl(firstImageKey(product))
  return (
    <Link
      href={`/marketplace/${product.id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white transition hover:shadow-lg"
    >
      <div className="relative aspect-[4/3] bg-slate-100">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt={product.title} loading="lazy" decoding="async" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-slate-400">
            <ImageOff size={32} />
          </div>
        )}
        {product.status === 'sold' && (
          <span className="absolute left-2 top-2 rounded-md bg-slate-900 px-2 py-1 text-xs font-bold text-white">Sold</span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <h3 className="line-clamp-2 text-sm font-semibold text-brand-900 group-hover:text-brand-600">{product.title}</h3>
        <p className="text-lg font-extrabold text-brand-900">{formatPrice(product.price, product.currency)}</p>
        <p className="flex items-center gap-1 text-xs text-slate-500">
          {product.seller?.is_verified && <BadgeCheck size={14} className="text-brand-600" />}
          {product.seller?.full_name || 'Student seller'} • {timeAgo(product.created_at)}
        </p>
      </div>
    </Link>
  )
}
