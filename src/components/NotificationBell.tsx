'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Bell } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

export default function NotificationBell({ userId, initialCount }: { userId: string; initialCount: number }) {
  const [count, setCount] = useState(initialCount)

  useEffect(() => {
    const supabase = createClient()
    // One small channel, only for THIS user's notifications.
    const channel = supabase
      .channel(`notifications:${userId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` }, () => setCount((c) => c + 1))
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [userId])

  return (
    <Link href="/notifications" aria-label={`Notifications${count ? `, ${count} unread` : ''}`} className="relative flex h-11 w-11 items-center justify-center rounded-full hover:bg-slate-100">
      <Bell size={20} />
      {count > 0 && (
        <span className="absolute right-1 top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-bold text-white">
          {count > 9 ? '9+' : count}
        </span>
      )}
    </Link>
  )
}
