'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Ban, MoreVertical, Phone, Flag } from 'lucide-react'
import { useCalls } from '@/components/CallProvider'
import { createClient } from '@/lib/supabase/client'
import { ReportButton } from '@/components/SaveReport'

/** Header actions of a chat: one phone icon (voice call) and a ⋯ menu (block / report). */
export default function CallButtons({ otherId, otherName }: { otherId: string; otherName: string }) {
  const { startCall, busy } = useCalls()
  const router = useRouter()
  const [msg, setMsg] = useState('')
  const [menu, setMenu] = useState(false)
  const [blocked, setBlocked] = useState<boolean | null>(null)
  const [report, setReport] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const s = createClient()
    s.from('user_blocks').select('blocked_id').eq('blocked_id', otherId).limit(1).then(({ data }) => setBlocked(!!data?.length))
  }, [otherId])

  useEffect(() => {
    function away(e: MouseEvent) { if (ref.current && !ref.current.contains(e.target as Node)) setMenu(false) }
    document.addEventListener('mousedown', away)
    return () => document.removeEventListener('mousedown', away)
  }, [])

  async function call() { setMsg(''); const e = await startCall(otherId, 'audio'); if (e) setMsg(e) }
  async function toggleBlock() {
    setMenu(false)
    const s = createClient()
    const { data } = await s.auth.getUser()
    if (!data.user) return
    if (blocked) {
      const { error } = await s.from('user_blocks').delete().eq('blocker_id', data.user.id).eq('blocked_id', otherId)
      if (error) setMsg('Could not unblock. Please try again.')
      else { setBlocked(false); setMsg(`${otherName} is unblocked.`) }
      return
    }
    if (!window.confirm(`Block ${otherName}? You will not be able to message or call each other.`)) return
    const { error } = await s.from('user_blocks').insert({ blocker_id: data.user.id, blocked_id: otherId })
    if (error) setMsg('Could not block. Please try again.')
    else { setBlocked(true); setMsg(`${otherName} is blocked.`); router.refresh() }
  }

  return (
    <div className="relative flex items-center gap-1" ref={ref}>
      <button aria-label="Voice call" disabled={busy || blocked === true} onClick={call} className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-slate-100 disabled:opacity-40">
        <Phone size={20} className="text-brand-700" />
      </button>
      <button aria-label="More options" onClick={() => setMenu((v) => !v)} className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-slate-100">
        <MoreVertical size={20} />
      </button>
      {menu && (
        <div className="absolute right-0 top-11 z-20 w-48 rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
          <button onClick={toggleBlock} className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-semibold text-red-600 hover:bg-slate-50"><Ban size={16} />{blocked ? 'Unblock' : 'Block'}</button>
          <button onClick={() => { setMenu(false); setReport(true) }} className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-semibold hover:bg-slate-50"><Flag size={16} />Report</button>
        </div>
      )}
      {report && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" onClick={() => setReport(false)}>
          <div className="w-full max-w-sm rounded-2xl bg-white p-4" onClick={(e) => e.stopPropagation()}>
            <ReportButton targetType="user" targetId={otherId} loggedIn />
            <button onClick={() => setReport(false)} className="mt-3 text-sm font-semibold text-slate-500">Close</button>
          </div>
        </div>
      )}
      {msg && <p role="status" className="absolute right-0 top-12 z-10 w-56 rounded-lg bg-slate-900 px-3 py-2 text-xs text-white">{msg}</p>}
    </div>
  )
}
