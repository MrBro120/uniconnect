import Link from 'next/link'
import { MessageCircle } from 'lucide-react'
import { getViewer } from '@/lib/auth'
import { timeAgo } from '@/lib/format'
import MediaImg from '@/components/MediaImg'
import Pager from '@/components/Pager'
import { LikeButton, NewPostForm } from '@/components/Forms'
import { DeleteListingButton } from '@/components/ListingActions'

const PAGE_SIZE = 10

interface Post {
  id: string
  author_id: string
  body: string
  created_at: string
  author: { full_name: string | null } | null
  post_images: { position: number; asset: { object_key: string } | null }[]
}

export default async function CommunityPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const sp = await searchParams
  const page = Math.max(1, Math.min(500, Number(sp.page) || 1))
  const { supabase, user } = await getViewer()

  const { data } = await supabase
    .from('community_posts')
    .select('id,author_id,body,created_at,author:profiles(full_name),post_images(position,asset:storage_assets(object_key))')
    .eq('status', 'published')
    .order('created_at', { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const rows = (data ?? []) as unknown as Post[]
  const posts = rows.slice(0, PAGE_SIZE)

  // One query for all the likes on this page (not one per post).
  const ids = posts.map((p) => p.id)
  const likes = new Map<string, number>()
  const mine = new Set<string>()
  if (ids.length) {
    const { data: reactions } = await supabase.from('reactions').select('target_id,user_id').eq('target_type', 'post').eq('kind', 'like').in('target_id', ids).limit(3000)
    for (const r of reactions ?? []) {
      likes.set(r.target_id, (likes.get(r.target_id) ?? 0) + 1)
      if (r.user_id === user?.id) mine.add(r.target_id)
    }
  }

  let universityId: string | null = null
  if (user) {
    const { data: profile } = await supabase.from('profiles').select('university_id').eq('id', user.id).maybeSingle()
    universityId = profile?.university_id ?? null
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="mb-4 text-3xl font-extrabold">Community</h1>
      {user ? <NewPostForm userId={user.id} universityId={universityId} /> : <Link href="/login?next=/community" className="block rounded-2xl border border-slate-200 bg-white p-5 text-center font-semibold text-brand-600">Log in to post</Link>}

      <div className="mt-6 space-y-4">
        {posts.length ? posts.map((p) => {
          const imgs = [...p.post_images].sort((a, b) => a.position - b.position)
          return (
            <article key={p.id} className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <p><Link href={`/u/${p.author_id}`} className="font-bold hover:text-brand-600">{p.author?.full_name || 'Student'}</Link> <span className="text-sm text-slate-400">• {timeAgo(p.created_at)}</span></p>
                {user?.id === p.author_id && <DeleteListingButton id={p.id} type="post" />}
              </div>
              <p className="mt-2 whitespace-pre-wrap text-slate-800">{p.body}</p>
              {imgs.length > 0 && (
                <div className={`mt-3 grid gap-2 ${imgs.length > 1 ? 'grid-cols-2' : ''}`}>
                  {imgs.map((img, i) => <MediaImg key={i} objectKey={img.asset?.object_key} alt={`Post image ${i + 1}`} className="aspect-[4/3] w-full rounded-xl" />)}
                </div>
              )}
              <div className="mt-3 flex items-center gap-1 border-t border-slate-100 pt-2">
                <LikeButton postId={p.id} initialCount={likes.get(p.id) ?? 0} initialLiked={mine.has(p.id)} loggedIn={!!user} />
                <Link href={`/community/${p.id}`} className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100"><MessageCircle size={18} />Comments</Link>
              </div>
            </article>
          )
        }) : <p className="text-center text-slate-500">No posts yet. Start the conversation.</p>}
      </div>
      <Pager basePath="/community" page={page} hasNext={rows.length > PAGE_SIZE} />
    </div>
  )
}
