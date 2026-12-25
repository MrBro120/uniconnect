'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Ban, Phone, Video } from 'lucide-react'
import { useCalls } from '@/components/CallProvider'
import { createClient } from '@/lib/supabase/client'
import { ReportButton } from '@/components/SaveReport'

export default function CallButtons({ otherId, otherName }: { otherId: string; otherName: string }) {
  const { startCall, busy } = useCalls()
  const router = useRouter()
  const [msg, setMsg] = useState('')
  const b = 'inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold disabled:opacity-50'

  async function go(kind: 'audio' | 'video') { setMsg(''); const e = await startCall(otherId, kind); if (e) setMsg(e) }
  async function block() {
    if (!window.confirm(`Block ${otherName}? You will not be able to message or call each other.`)) return
    const { data } = await createClient().auth.getUser()
    if (!data.user) return
    const { error } = await createClient().from('user_blocks').insert({ blocker_id: data.user.id, blocked_id: otherId })
    setMsg(error ? error.message : `${otherName} is blocked.`)
    if (!error) router.refresh()
  }

  return (
    <div className="mb-3">
      <div className="flex flex-wrap items-center gap-2">
        <button disabled={busy} onClick={() => go('audio')} className={b}><Phone size={16} />Voice call</button>
        <button disabled={busy} onClick={() => go('video')} className={b}><Video size={16} />Video call</button>
        <button onClick={block} className={`${b} text-red-600`}><Ban size={16} />Block</button>
        <ReportButton targetType="user" targetId={otherId} loggedIn />
      </div>
      {msg && <p role="status" className="mt-2 text-sm text-slate-700">{msg}</p>}
    </div>
  )
}
