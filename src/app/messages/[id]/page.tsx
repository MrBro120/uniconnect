import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import Chat from '@/components/Chat'
import CallButtons from '@/components/CallButtons'

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect(`/login?next=/messages/${id}`)

  // Row Level Security returns nothing unless this user is a member of the conversation.
  const { data: conv } = await supabase.from('conversations').select('id').eq('id', id).maybeSingle()
  if (!conv) notFound()

  const { data: others } = await supabase.from('conversation_members').select('user_id, profile:profiles(full_name)').eq('conversation_id', id).neq('user_id', user.id).limit(1)
  const other = (others ?? [])[0] as unknown as { user_id: string; profile: { full_name: string | null } | null } | undefined

  const { data: latest } = await supabase
    .from('messages')
    .select('id,sender_id,body,created_at')
    .eq('conversation_id', id)
    .order('created_at', { ascending: false })
    .limit(50)

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <Link href="/messages" className="text-sm font-semibold text-brand-600">← All messages</Link>
      <div className="mt-3">
        {other && <CallButtons otherId={other.user_id} otherName={other.profile?.full_name || 'this user'} />}
        <Chat conversationId={id} me={user.id} initial={(latest ?? []).reverse()} />
      </div>
    </div>
  )
}
