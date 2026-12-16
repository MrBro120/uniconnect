import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getViewer, isSaved } from '@/lib/auth'
import { formatPrice } from '@/lib/format'
import MediaImg from '@/components/MediaImg'
import { DeleteListingButton, MessageSellerButton } from '@/components/ListingActions'
import { ReportButton, SaveButton } from '@/components/SaveReport'

export default async function ServicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const { supabase, user } = await getViewer()

  const { data } = await supabase
    .from('services')
    .select('id,provider_id,title,description,category,starting_price,currency,provider:profiles(full_name,is_verified),service_images(position,asset:storage_assets(object_key))')
    .eq('id', id)
    .maybeSingle()
  if (!data) notFound()
  const s = data as unknown as {
    id: string; provider_id: string; title: string; description: string | null; category: string | null; starting_price: number | null; currency: string
    provider: { full_name: string | null } | null
    service_images: { position: number; asset: { object_key: string } | null }[]
  }
  const images = [...s.service_images].sort((a, b) => a.position - b.position)
  const isOwner = user?.id === s.provider_id
  const saved = await isSaved(supabase, user?.id, 'service', id)

  return (
    <div className="mx-auto grid max-w-6xl gap-8 px-4 py-8 md:grid-cols-2">
      <div className="space-y-3">
        {images.length ? images.map((img, i) => <MediaImg key={i} objectKey={img.asset?.object_key} alt={`${s.title} ${i + 1}`} eager={i === 0} className="w-full rounded-2xl border border-slate-200" />) : <MediaImg objectKey={null} alt="" className="aspect-[4/3] rounded-2xl" />}
      </div>
      <div>
        <Link href="/services" className="text-sm font-semibold text-brand-600">← All services</Link>
        <p className="mt-2 text-sm font-semibold text-brand-600">{s.category}</p>
        <h1 className="text-3xl font-extrabold">{s.title}</h1>
        {s.starting_price !== null && <p className="mt-2 text-2xl font-extrabold">From {formatPrice(s.starting_price, s.currency)}</p>}
        <p className="mt-3 text-sm text-slate-600">By <Link href={`/u/${s.provider_id}`} className="font-semibold hover:text-brand-600">{s.provider?.full_name || 'Student'}</Link></p>
        {s.description && <p className="mt-4 whitespace-pre-wrap text-slate-700">{s.description}</p>}
        <div className="mt-6 space-y-3">
          {isOwner ? <DeleteListingButton id={s.id} type="service" redirectTo="/services" /> : user ? <MessageSellerButton sellerId={s.provider_id} label="Contact provider" /> : <Link href={`/login?next=/services/${s.id}`} className="block rounded-xl bg-brand-600 px-6 py-3.5 text-center font-bold text-white">Log in to contact</Link>}
          <div className="flex flex-wrap gap-2">
            <SaveButton targetType="service" targetId={s.id} initialSaved={saved} loggedIn={!!user} />
            {!isOwner && <ReportButton targetType="service" targetId={s.id} loggedIn={!!user} />}
          </div>
        </div>
      </div>
    </div>
  )
}
