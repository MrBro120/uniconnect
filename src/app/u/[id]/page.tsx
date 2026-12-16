import Link from 'next/link'
import { notFound } from 'next/navigation'
import { BadgeCheck, Star } from 'lucide-react'
import { getViewer } from '@/lib/auth'
import { PRODUCT_LIST_SELECT, type ProductListItem } from '@/lib/types'
import { timeAgo } from '@/lib/format'
import { mediaUrl } from '@/lib/media'
import ProductCard from '@/components/ProductCard'
import { ReviewForm } from '@/components/Forms'
import { MessageSellerButton } from '@/components/ListingActions'
import { ReportButton } from '@/components/SaveReport'

export default async function ProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const { supabase, user } = await getViewer()

  const [{ data: profile }, { data: reviewRows }, { data: productRows }] = await Promise.all([
    supabase.from('profiles').select('id,full_name,username,bio,is_verified,created_at,university:universities(name),avatar:storage_assets(object_key)').eq('id', id).maybeSingle(),
    supabase.from('reviews').select('id,rating,comment,created_at,reviewer:profiles!reviews_reviewer_id_fkey(full_name)').eq('reviewee_id', id).order('created_at', { ascending: false }).limit(30),
    supabase.from('products').select(PRODUCT_LIST_SELECT).eq('seller_id', id).eq('status', 'active').order('created_at', { ascending: false }).limit(8),
  ])
  if (!profile) notFound()

  const p = profile as unknown as { id: string; full_name: string | null; username: string | null; bio: string | null; is_verified: boolean; created_at: string; university: { name: string } | null; avatar: { object_key: string } | null }
  const reviews = (reviewRows ?? []) as unknown as { id: string; rating: number; comment: string | null; created_at: string; reviewer: { full_name: string | null } | null }[]
  const products = (productRows ?? []) as unknown as ProductListItem[]
  const avg = reviews.length ? reviews.reduce((n, r) => n + r.rating, 0) / reviews.length : 0
  const avatar = mediaUrl(p.avatar?.object_key)
  const isMe = user?.id === p.id

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200 bg-white p-6">
        {avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatar} alt="" className="h-20 w-20 rounded-full object-cover" />
        ) : (
          <span className="flex h-20 w-20 items-center justify-center rounded-full bg-brand-600 text-3xl font-bold text-white">{(p.full_name || '?').charAt(0).toUpperCase()}</span>
        )}
        <div className="flex-1">
          <h1 className="flex items-center gap-2 text-2xl font-extrabold">{p.full_name || 'Student'}{p.is_verified && <BadgeCheck className="text-brand-600" size={22} aria-label="Verified" />}</h1>
          {p.username && <p className="text-sm text-slate-500">@{p.username}</p>}
          <p className="text-sm text-slate-500">{p.university?.name || 'University not set'} • joined {timeAgo(p.created_at)}</p>
          <p className="mt-1 flex items-center gap-1 text-sm font-semibold"><Star size={16} className="fill-gold-500 text-gold-500" />{reviews.length ? `${avg.toFixed(1)} (${reviews.length} reviews)` : 'No reviews yet'}</p>
        </div>
        <div className="w-full sm:w-48">
          {isMe ? <Link href="/settings" className="block rounded-xl border border-slate-300 px-4 py-3 text-center font-semibold hover:bg-slate-50">Edit profile</Link> : user ? <MessageSellerButton sellerId={p.id} label="Message" /> : null}
        </div>
      </div>
      {p.bio && <p className="mt-4 whitespace-pre-wrap text-slate-700">{p.bio}</p>}

      {products.length > 0 && (
        <section className="mt-8">
          <h2 className="text-xl font-extrabold">Listings</h2>
          <div className="mt-3 grid grid-cols-2 gap-4 md:grid-cols-4">{products.map((x) => <ProductCard key={x.id} product={x} />)}</div>
        </section>
      )}

      <section className="mt-8 space-y-4">
        <h2 className="text-xl font-extrabold">Reviews</h2>
        {!isMe && user && <ReviewForm reviewerId={user.id} revieweeId={p.id} />}
        {reviews.length ? (
          <ul className="space-y-3">
            {reviews.map((r) => (
              <li key={r.id} className="rounded-xl bg-white p-4">
                <p className="flex items-center gap-1 text-sm font-semibold">{r.reviewer?.full_name || 'Student'} • {Array.from({ length: r.rating }).map((_, i) => <Star key={i} size={14} className="fill-gold-500 text-gold-500" />)}</p>
                {r.comment && <p className="mt-1 text-sm text-slate-700">{r.comment}</p>}
                <p className="text-xs text-slate-400">{timeAgo(r.created_at)}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-slate-500">No reviews yet.</p>
        )}
        {!isMe && <ReportButton targetType="user" targetId={p.id} loggedIn={!!user} />}
      </section>
    </div>
  )
}
