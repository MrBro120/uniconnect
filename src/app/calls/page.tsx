import Link from 'next/link'
import { Phone, PhoneIncoming, PhoneMissed, PhoneOutgoing, Video } from 'lucide-react'
import { requireUser } from '@/lib/auth'
import { timeAgo } from '@/lib/format'

export const metadata = { title: 'Call history' }

export default async function CallsPage() {
  const { supabase, user } = await requireUser('/calls')
  const { data, error } = await supabase
    .from('calls')
    .select('id,caller_id,callee_id,kind,status,created_at,answered_at,ended_at')
    .order('created_at', { ascending: false })
    .limit(50)
  type Row = { id: string; caller_id: string; callee_id: string; kind: string; status: string; created_at: string; answered_at: string | null; ended_at: string | null }
  const rows = (data ?? []) as unknown as Row[]
  const ids = Array.from(new Set(rows.flatMap((r) => [r.caller_id, r.callee_id])))
  const { data: profs } = ids.length ? await supabase.from('profiles').select('id,full_name').in('id', ids) : { data: [] as { id: string; full_name: string | null }[] }
  const nameOf = new Map((profs ?? []).map((p) => [p.id, p.full_name]))

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-3xl font-extrabold">Messages</h1>
      <div className="mt-4 flex gap-2" role="tablist">
        <Link href="/messages" className="rounded-full bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-600">Chats</Link>
        <Link href="/calls" className="rounded-full bg-brand-600 px-4 py-2 text-sm font-bold text-white">Calls</Link>
      </div>
      {error && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Calls are not set up yet. Run supabase/phase3_payments_calls.sql in Supabase.</p>}
      {!error && !rows.length && <p className="mt-6 text-slate-500">No calls yet. Open a chat and tap Voice call or Video call.</p>}
      <ul className="mt-4 space-y-2">
        {rows.map((c) => {
          const outgoing = c.caller_id === user.id
          const name = nameOf.get(outgoing ? c.callee_id : c.caller_id) || 'Student'
          const missed = c.status === 'missed' && !outgoing
          const Icon = missed ? PhoneMissed : outgoing ? PhoneOutgoing : PhoneIncoming
          const secs = c.answered_at && c.ended_at ? Math.round((new Date(c.ended_at).getTime() - new Date(c.answered_at).getTime()) / 1000) : 0
          return (
            <li key={c.id} className="flex items-center gap-3 rounded-xl bg-white p-3">
              <Icon size={20} className={missed ? 'text-red-600' : 'text-brand-600'} />
              <div className="min-w-0 flex-1"><p className="truncate font-semibold">{name}</p><p className="text-xs text-slate-500">{missed ? 'Missed' : c.status === 'ended' ? `${Math.floor(secs / 60)}m ${secs % 60}s` : c.status} · {timeAgo(c.created_at)}</p></div>
              {c.kind === 'video' ? <Video size={18} className="text-slate-400" /> : <Phone size={18} className="text-slate-400" />}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
