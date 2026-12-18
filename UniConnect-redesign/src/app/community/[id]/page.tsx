import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getViewer } from '@/lib/auth'
import { timeAgo } from '@/lib/format'
import MediaImg from '@/components/MediaImg'
import { CommentForm } from '@/components/Forms'
import { ReportButton } from '@/components/SaveReport'

export default async function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const { supabase, user } = await getViewer()

  const { data } = await supabase
    .from('community_posts')
    .select('id,author_id,body,created_at,author:profiles(full_name),post_images(position,asset:storage_assets(object_key))')
    .eq('id', id)
    .maybeSingle()
  if (!data) notFound()
  const post = data as unknown as { id: string; author_id: string; body: string; created_at: string; author: { full_name: string | null } | null; post_images: { position: number; asset: { object_key: string } | null }[] }

  const { data: commentRows } = await supabase
    .from('comments')
    .select('id,author_id,body,created_at,author:profiles(full_name)')
    .eq('post_id', id)
    .order('created_at')
    .limit(100)
  const comments = (commentRows ?? []) as unknown as { id: string; author_id: string; body: string; created_at: string; author: { full_name: string | null } | null }[]
  const imgs = [...post.post_images].sort((a, b) => a.position - b.position)

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <Link href="/community" className="text-sm font-semibold text-brand-600">← Community</Link>
      <article className="mt-3 rounded-2xl border border-slate-200 bg-white p-5">
        <p><Link href={`/u/${post.author_id}`} className="font-bold hover:text-brand-600">{post.author?.full_name || 'Student'}</Link> <span className="text-sm text-slate-400">• {timeAgo(post.created_at)}</span></p>
        <p className="mt-2 whitespace-pre-wrap">{post.body}</p>
        {imgs.length > 0 && (
          <div className={`mt-3 grid gap-2 ${imgs.length > 1 ? 'grid-cols-2' : ''}`}>
            {imgs.map((img, i) => <MediaImg key={i} objectKey={img.asset?.object_key} alt={`Post image ${i + 1}`} className="aspect-[4/3] w-full rounded-xl" />)}
          </div>
        )}
        {user?.id !== post.author_id && <div className="mt-2"><ReportButton targetType="post" targetId={post.id} loggedIn={!!user} /></div>}
      </article>

      <h2 className="mt-6 text-lg font-extrabold">Comments ({comments.length})</h2>
      <ul className="mt-3 space-y-3">
        {comments.map((c) => (
          <li key={c.id} className="rounded-xl bg-white p-4">
            <p className="text-sm"><Link href={`/u/${c.author_id}`} className="font-bold hover:text-brand-600">{c.author?.full_name || 'Student'}</Link> <span className="text-slate-400">• {timeAgo(c.created_at)}</span></p>
            <p className="mt-1 whitespace-pre-wrap text-sm">{c.body}</p>
          </li>
        ))}
      </ul>
      <div className="mt-4">{user ? <CommentForm postId={post.id} userId={user.id} /> : <Link href={`/login?next=/community/${post.id}`} className="font-semibold text-brand-600">Log in to comment</Link>}</div>
    </div>
  )
}
