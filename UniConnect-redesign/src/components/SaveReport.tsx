'use client'

import { useState } from 'react'
import { Flag, Heart } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

type Target = 'product' | 'service' | 'job' | 'gig'

export function SaveButton({ targetType, targetId, initialSaved, loggedIn }: { targetType: Target; targetId: string; initialSaved: boolean; loggedIn: boolean }) {
  const [saved, setSaved] = useState(initialSaved)
  const [busy, setBusy] = useState(false)

  async function toggle() {
    if (!loggedIn) {
      window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`
      return
    }
    setBusy(true)
    const supabase = createClient()
    const { data } = await supabase.auth.getUser()
    if (data.user) {
      if (saved) {
        await supabase.from('saved_listings').delete().eq('user_id', data.user.id).eq('target_type', targetType).eq('target_id', targetId)
        setSaved(false)
      } else {
        const { error } = await supabase.from('saved_listings').insert({ user_id: data.user.id, target_type: targetType, target_id: targetId })
        if (!error) setSaved(true)
      }
    }
    setBusy(false)
  }

  return (
    <button onClick={toggle} disabled={busy} aria-pressed={saved} className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50">
      <Heart size={16} className={saved ? 'fill-red-500 text-red-500' : ''} />
      {saved ? 'Saved' : 'Save'}
    </button>
  )
}

export function ReportButton({ targetType, targetId, loggedIn }: { targetType: 'product' | 'service' | 'job' | 'gig' | 'post' | 'user'; targetId: string; loggedIn: boolean }) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('Spam or scam')
  const [details, setDetails] = useState('')
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    const supabase = createClient()
    const { data } = await supabase.auth.getUser()
    if (!data.user) return
    const { error } = await supabase.from('reports').insert({
      reporter_id: data.user.id,
      target_type: targetType,
      target_id: targetId,
      reason,
      details: details.trim() || null,
    })
    if (error) setError('Could not send the report.')
    else setDone(true)
  }

  if (done) return <p className="text-sm text-slate-600">Thanks. Our team will review this report.</p>

  if (!open) {
    return (
      <button
        onClick={() => (loggedIn ? setOpen(true) : (window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`))}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3 text-sm font-medium text-slate-500 hover:text-red-600"
      >
        <Flag size={16} /> Report
      </button>
    )
  }

  return (
    <form onSubmit={submit} className="space-y-2 rounded-xl border border-slate-200 bg-white p-4">
      <label htmlFor="reason" className="block text-sm font-semibold">Why are you reporting this?</label>
      <select id="reason" value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3">
        <option>Spam or scam</option>
        <option>Prohibited item or service</option>
        <option>Offensive content</option>
        <option>Wrong category or misleading</option>
        <option>Other</option>
      </select>
      <label htmlFor="details" className="sr-only">Details</label>
      <textarea id="details" value={details} onChange={(e) => setDetails(e.target.value)} maxLength={500} rows={2} placeholder="Details (optional)" className="w-full rounded-xl border border-slate-300 px-3 py-2" />
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button className="min-h-[44px] rounded-xl bg-red-600 px-4 text-sm font-bold text-white">Send report</button>
        <button type="button" onClick={() => setOpen(false)} className="min-h-[44px] rounded-xl px-4 text-sm font-semibold">Cancel</button>
      </div>
    </form>
  )
}
