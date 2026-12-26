import Link from 'next/link'
import { redirect } from 'next/navigation'
import { requireUser } from '@/lib/auth'
import { timeAgo } from '@/lib/format'
import { getStaff } from '@/lib/staff'
import { AddStaff, StaffCard, type StaffRow } from '@/components/TeamAdmin'

export const metadata = { title: 'Team and permissions' }

export default async function TeamPage() {
  const { supabase, user } = await requireUser('/ceo/team')
  const staff = await getStaff(supabase, user.id)
  if (!staff.isCeo) redirect('/ceo')

  const [{ data, error }, { data: log }] = await Promise.all([
    supabase.rpc('ceo_list_staff'),
    supabase.from('staff_log').select('id,actor_id,target_id,action,detail,created_at').order('created_at', { ascending: false }).limit(20),
  ])
  const rows = (data ?? []) as StaffRow[]
  const ids = Array.from(new Set((log ?? []).flatMap((l) => [l.actor_id, l.target_id]).filter(Boolean))) as string[]
  const { data: names } = ids.length ? await supabase.from('profiles').select('id,full_name').in('id', ids) : { data: [] as { id: string; full_name: string | null }[] }
  const nameOf = new Map((names ?? []).map((n) => [n.id, n.full_name || 'User']))

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <Link href="/ceo" className="text-sm font-semibold text-brand-600">← CEO dashboard</Link>
      <h1 className="mt-2 text-3xl font-extrabold">Team and permissions</h1>
      <p className="mt-1 text-sm text-slate-600">Only you (the CEO) can see this page. Each co-admin only sees and can do what you tick for them. Changes work immediately.</p>
      {error && <p role="alert" className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Team tools are not set up yet. Run supabase/phase8_staff.sql in Supabase.</p>}

      <ul className="mt-4 space-y-3">{rows.map((s) => <StaffCard key={s.user_id} s={s} isMe={s.user_id === user.id} />)}</ul>
      <div className="mt-6"><AddStaff /></div>

      <h2 className="mt-8 text-lg font-extrabold">Recent changes</h2>
      {(log ?? []).length ? (
        <ul className="mt-2 space-y-1 text-sm">
          {(log ?? []).map((l) => (
            <li key={l.id} className="rounded-xl bg-white p-3">{nameOf.get(l.actor_id as string) ?? 'CEO'} {l.action === 'remove_staff' ? 'removed' : 'updated'} {nameOf.get(l.target_id as string) ?? 'someone'}{l.detail ? `: ${l.detail}` : ''} <span className="text-slate-500">· {timeAgo(l.created_at)}</span></li>
          ))}
        </ul>
      ) : <p className="mt-2 text-slate-500">No changes yet.</p>}
    </div>
  )
}
