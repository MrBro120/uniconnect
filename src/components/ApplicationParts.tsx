'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { sha256Hex } from '@/lib/image'
import { uploadBlob } from '@/lib/upload'
import { MAX_PDF_BYTES } from '@/lib/constants'

// ---------- apply to a gig ----------
export function ApplyGigForm({ gigId, userId }: { gigId: string; userId: string }) {
  const router = useRouter()
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error } = await createClient().from('gig_applications').insert({ gig_id: gigId, applicant_id: userId, message: message.trim() || null })
    setBusy(false)
    if (error) setError('Could not send your application. You may have already applied.')
    else router.refresh()
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="font-extrabold">Apply for this gig</h2>
      <label htmlFor="msg" className="sr-only">Message to the poster</label>
      <textarea id="msg" rows={3} maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Tell them why you are a good fit" className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500" />
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <button disabled={busy} className="min-h-[44px] rounded-xl bg-brand-600 px-6 font-bold text-white hover:bg-brand-700 disabled:opacity-50">{busy ? 'Sending…' : 'Send application'}</button>
    </form>
  )
}

// ---------- apply to a job (optional PDF résumé, stored privately) ----------
export function ApplyJobForm({ jobId, userId }: { jobId: string; userId: string }) {
  const router = useRouter()
  const [note, setNote] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  function pick(f: File | null) {
    setError('')
    if (f && (f.type !== 'application/pdf' || f.size > MAX_PDF_BYTES)) {
      setError('Résumé must be a PDF under 3 MB.')
      setFile(null)
      return
    }
    setFile(f)
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const supabase = createClient()
    const { data: app, error: insertError } = await supabase
      .from('job_applications')
      .insert({ job_id: jobId, applicant_id: userId, cover_note: note.trim() || null })
      .select('id')
      .single()
    if (insertError || !app) {
      setError('Could not send your application. You may have already applied.')
      setBusy(false)
      return
    }
    if (file) {
      try {
        await uploadBlob(file, { name: file.name.slice(0, 120), hash: await sha256Hex(file) }, 'resume', { type: 'resume', id: app.id })
      } catch (err) {
        setError(`Application sent, but the résumé failed: ${err instanceof Error ? err.message : 'upload error'}`)
        setBusy(false)
        router.refresh()
        return
      }
    }
    setBusy(false)
    router.refresh()
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="font-extrabold">Apply for this job</h2>
      <label htmlFor="note" className="sr-only">Cover note</label>
      <textarea id="note" rows={4} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Short cover note" className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-brand-500" />
      <div>
        <label htmlFor="cv" className="mb-1 block text-sm font-semibold">Résumé (PDF, optional, kept private)</label>
        <input id="cv" type="file" accept="application/pdf" onChange={(e) => pick(e.target.files?.[0] ?? null)} className="block w-full text-sm" />
      </div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <button disabled={busy} className="min-h-[44px] rounded-xl bg-brand-600 px-6 font-bold text-white hover:bg-brand-700 disabled:opacity-50">{busy ? 'Sending…' : 'Send application'}</button>
    </form>
  )
}

// ---------- poster changes an application's status ----------
export function ApplicationActions({ table, id, options }: { table: 'gig_applications' | 'job_applications'; id: string; options: { status: string; label: string }[] }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  async function set(status: string) {
    setBusy(true)
    await createClient().from(table).update({ status }).eq('id', id)
    setBusy(false)
    router.refresh()
  }

  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button key={o.status} disabled={busy} onClick={() => set(o.status)} className="min-h-[40px] rounded-lg border border-slate-300 px-3 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50">
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function WithdrawButton({ table, id }: { table: 'gig_applications' | 'job_applications'; id: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  return (
    <button
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        await createClient().from(table).update({ status: 'withdrawn' }).eq('id', id)
        setBusy(false)
        router.refresh()
      }}
      className="min-h-[40px] rounded-lg border border-slate-300 px-3 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50"
    >
      Withdraw
    </button>
  )
}

// ---------- live status of MY applications (Supabase Realtime) ----------
interface AppRow {
  id: string
  title: string
  href: string
  status: string
  kind: 'Gig' | 'Job'
}

export function ApplicationsLive({ userId, initial }: { userId: string; initial: AppRow[] }) {
  const [rows, setRows] = useState(initial)

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase.channel(`my-applications:${userId}`)
    for (const table of ['gig_applications', 'job_applications']) {
      channel.on('postgres_changes', { event: 'UPDATE', schema: 'public', table, filter: `applicant_id=eq.${userId}` }, (payload) => {
        const next = payload.new as { id: string; status: string }
        setRows((prev) => prev.map((r) => (r.id === next.id ? { ...r, status: next.status } : r)))
      })
    }
    channel.subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [userId])

  if (!rows.length) return <p className="mt-3 text-slate-500">You have not applied to anything yet.</p>
  return (
    <ul className="mt-3 space-y-2">
      {rows.map((r) => (
        <li key={r.id} className="flex items-center justify-between gap-3 rounded-xl bg-white p-4">
          <a href={r.href} className="font-semibold hover:text-brand-600">{r.kind}: {r.title}</a>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold capitalize">{r.status}</span>
        </li>
      ))}
    </ul>
  )
}
