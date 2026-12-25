import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export default async function MessagesPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login?next=/messages')

  const { data: mine } = await supabase.from('conversation_members').select('conversation_id').eq('user_id', user.id).limit(50)
  const ids = (mine ?? []).map((m) => m.conversation_id)

  let rows: { conversation_id: string; name: string; product: string | null }[] = []
  if (ids.length) {
    const [{ data: others }, { data: convs }] = await Promise.all([
      supabase.from('conversation_members').select('conversation_id, profile:profiles(full_name)').in('conversation_id', ids).neq('user_id', user.id),
      supabase.from('conversations').select('id, product:products(title)').in('id', ids),
    ])
    const productByConv = new Map((convs ?? []).map((c) => [c.id, (c.product as unknown as { title: string } | null)?.title ?? null]))
    rows = (others ?? []).map((o) => ({
      conversation_id: o.conversation_id,
      name: (o.profile as unknown as { full_name: string | null } | null)?.full_name || 'Student',
      product: productByConv.get(o.conversation_id) ?? null,
    }))
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-3xl font-extrabold">Messages</h1>
      <div className="mt-4 flex gap-2" role="tablist">
        <Link href="/messages" className="rounded-full bg-brand-600 px-4 py-2 text-sm font-bold text-white">Chats</Link>
        <Link href="/calls" className="rounded-full bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-600">Calls</Link>
      </div>
      {rows.length ? (
        <ul className="mt-4 space-y-2">
          {rows.map((r) => (
            <li key={r.conversation_id}>
              <Link href={`/messages/${r.conversation_id}`} className="block rounded-2xl border border-slate-200 bg-white p-4 hover:shadow">
                <p className="font-semibold">{r.name}</p>
                {r.product && <p className="text-sm text-slate-500">About: {r.product}</p>}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-6 text-slate-500">No conversations yet. Open a listing and tap “Message seller”.</p>
      )}
    </div>
  )
}
