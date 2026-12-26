import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { requireUser } from '@/lib/auth'
import Chat from '@/components/Chat'
import CallButtons from '@/components/CallButtons'

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const { supabase, user } = await requireUser(`/messages/${id}`)

  // Row Level Security returns nothing unless this user is a member of the conversation.
  const { data: conv } = await supabase.from('conversations').select('id').eq('id', id).maybeSingle()
  if (!conv) notFound()

  const { data: others } = await supabase.from('conversation_members').select('user_id').eq('conversation_id', id).neq('user_id', user.id).limit(1)
  const otherId = others?.[0]?.user_id as string | undefined
  if (!otherId) notFound()
  const { data: prof } = await supabase.from('profiles').select('full_name').eq('id', otherId).maybeSingle()
  const name = prof?.full_name || 'Student'

  const [{ data: latest }, { data: calls }] = await Promise.all([
    supabase.from('messages').select('id,sender_id,body,created_at,read_at').eq('conversation_id', id).order('created_at', { ascending: false }).limit(60),
    supabase.from('calls').select('id,caller_id,callee_id,status,created_at,answered_at,ended_at')
      .or(`and(caller_id.eq.${user.id},callee_id.eq.${otherId}),and(caller_id.eq.${otherId},callee_id.eq.${user.id})`)
      .order('created_at', { ascending: false }).limit(30),
  ])

  return (
    <div className="mx-auto max-w-2xl px-2 py-3 sm:px-4">
      <div className="mb-2 flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-2 py-2">
        <Link href="/messages" aria-label="Back to chats" className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-slate-100"><ArrowLeft size={20} /></Link>
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-100 font-bold text-brand-700">{name.charAt(0).toUpperCase()}</span>
        <p className="min-w-0 flex-1 truncate font-bold">{name}</p>
        <CallButtons otherId={otherId} otherName={name} />
      </div>
      <Chat conversationId={id} me={user.id} otherId={otherId} initial={(latest ?? []).reverse()} initialCalls={calls ?? []} />
    </div>
  )
}
