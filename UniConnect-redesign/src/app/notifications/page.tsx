import Link from 'next/link'
import { requireUser } from '@/lib/auth'
import { timeAgo } from '@/lib/format'
import { MarkAllReadButton } from '@/components/AdminParts'

export default async function NotificationsPage() {
  const { supabase, user } = await requireUser('/notifications')
  const { data } = await supabase
    .from('notifications')
    .select('id,title,body,link,is_read,created_at')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(40)
  const rows = data ?? []

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-extrabold">Notifications</h1>
        {rows.some((n) => !n.is_read) && <MarkAllReadButton />}
      </div>
      {rows.length ? (
        <ul className="mt-6 space-y-2">
          {rows.map((n) => (
            <li key={n.id}>
              <Link href={n.link || '/dashboard'} className={`block rounded-xl border p-4 hover:shadow ${n.is_read ? 'border-slate-200 bg-white' : 'border-brand-100 bg-brand-50'}`}>
                <p className="font-semibold">{n.title}</p>
                {n.body && <p className="text-sm text-slate-600">{n.body}</p>}
                <p className="mt-1 text-xs text-slate-400">{timeAgo(n.created_at)}</p>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-12 text-center text-slate-500">Nothing new.</p>
      )}
    </div>
  )
}
