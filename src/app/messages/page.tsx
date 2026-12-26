import Link from 'next/link'
import { requireUser } from '@/lib/auth'

interface Chat { conversation_id: string; other_id: string; other_name: string | null; last_body: string | null; last_at: string | null; last_sender: string | null; unread: number }

function when(iso: string | null) {
  if (!iso) return ''
  const d = new Date(iso), n = new Date()
  if (d.toDateString() === n.toDateString()) return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
  const y = new Date(n); y.setDate(n.getDate() - 1)
  if (d.toDateString() === y.toDateString()) return 'Yesterday'
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

export default async function MessagesPage() {
  const { supabase, user } = await requireUser('/messages')
  const { data, error } = await supabase.rpc('my_chats')
  const chats = (data ?? []) as Chat[]

  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      <h1 className="text-3xl font-extrabold">Chats</h1>
      {error && <p role="alert" className="mt-3 text-sm text-red-600">Could not load your chats. Please refresh.</p>}
      {chats.length ? (
        <ul className="mt-4 divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {chats.map((c) => (
            <li key={c.conversation_id}>
              <Link href={`/messages/${c.conversation_id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-100 text-lg font-bold text-brand-700">{(c.other_name || 'S').charAt(0).toUpperCase()}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-bold">{c.other_name || 'Student'}</span>
                    <span className={`shrink-0 text-xs ${c.unread > 0 ? 'font-bold text-brand-700' : 'text-slate-400'}`}>{when(c.last_at)}</span>
                  </span>
                  <span className="flex items-center justify-between gap-2">
                    <span className={`truncate text-sm ${c.unread > 0 ? 'font-semibold text-slate-900' : 'text-slate-500'}`}>
                      {c.last_body ? `${c.last_sender === user.id ? 'You: ' : ''}${c.last_body}` : 'No messages yet'}
                    </span>
                    {c.unread > 0 && <span className="flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-brand-600 px-1.5 text-xs font-bold text-white">{c.unread > 99 ? '99+' : c.unread}</span>}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-6 text-slate-500">No chats yet. Open a listing and tap “Message seller”.</p>
      )}
    </div>
  )
}
