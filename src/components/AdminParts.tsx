'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { inputCls, btnPrimary } from '@/lib/ui'

const TABLE_FOR: Record<string, { table: string; hide: string } | undefined> = {
  product: { table: 'products', hide: 'hidden' },
  service: { table: 'services', hide: 'hidden' },
  post: { table: 'community_posts', hide: 'hidden' },
  gig: { table: 'gigs', hide: 'closed' },
  job: { table: 'jobs', hide: 'closed' },
}

export function ReportActions({ id, targetType, targetId }: { id: string; targetType: string; targetId: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function run(fn: () => PromiseLike<{ error: unknown } | void>) {
    setBusy(true)
    setError('')
    const res = await fn()
    if (res && res.error) setError('Action failed.')
    setBusy(false)
    router.refresh()
  }

  const supabase = createClient()
  const btn = 'min-h-[40px] rounded-lg border border-slate-300 px-3 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50'
  const cfg = TABLE_FOR[targetType]

  return (
    <div className="flex flex-wrap items-center gap-2">
      {cfg && (
        <button disabled={busy} className={btn} onClick={() => run(async () => {
          const r = await supabase.from(cfg.table).update({ status: cfg.hide }).eq('id', targetId)
          if (r.error) return r
          return supabase.from('reports').update({ status: 'reviewed' }).eq('id', id)
        })}>
          Hide the item
        </button>
      )}
      <button disabled={busy} className={btn} onClick={() => run(() => supabase.from('reports').update({ status: 'reviewed' }).eq('id', id))}>Mark reviewed</button>
      <button disabled={busy} className={btn} onClick={() => run(() => supabase.from('reports').update({ status: 'dismissed' }).eq('id', id))}>Dismiss</button>
      {error && <span role="alert" className="text-sm text-red-600">{error}</span>}
    </div>
  )
}

export function VerifyToggle({ userId, verified }: { userId: string; verified: boolean }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  return (
    <button
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        await createClient().from('profiles').update({ is_verified: !verified }).eq('id', userId)
        setBusy(false)
        router.refresh()
      }}
      className="min-h-[40px] rounded-lg border border-slate-300 px-3 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50"
    >
      {verified ? 'Remove verified' : 'Verify'}
    </button>
  )
}

export function AnnouncementForm({ userId, universities }: { userId: string; universities: { id: string; name: string }[] }) {
  const router = useRouter()
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [universityId, setUniversityId] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error } = await createClient().from('announcements').insert({ author_id: userId, title: title.trim(), body: body.trim() || null, university_id: universityId || null })
    setBusy(false)
    if (error) setError('Could not publish.')
    else {
      setTitle('')
      setBody('')
      router.refresh()
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
      <h3 className="font-extrabold">Publish an announcement</h3>
      <label htmlFor="at" className="sr-only">Title</label>
      <input id="at" required maxLength={150} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" className={inputCls} />
      <label htmlFor="ab" className="sr-only">Message</label>
      <textarea id="ab" rows={3} maxLength={3000} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Message" className={`${inputCls} py-3`} />
      <label htmlFor="au" className="sr-only">University</label>
      <select id="au" value={universityId} onChange={(e) => setUniversityId(e.target.value)} className={inputCls}>
        <option value="">All universities</option>
        {universities.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
      </select>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <button disabled={busy} className={btnPrimary}>Publish</button>
    </form>
  )
}

export function UniversityForm() {
  const router = useRouter()
  const [name, setName] = useState('')
  const [city, setCity] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error } = await createClient().from('universities').insert({ name: name.trim(), city: city.trim() || null })
    setBusy(false)
    if (error) setError('Could not add (it may already exist).')
    else {
      setName('')
      setCity('')
      router.refresh()
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
      <h3 className="font-extrabold">Add a university</h3>
      <label htmlFor="un" className="sr-only">University name</label>
      <input id="un" required maxLength={150} value={name} onChange={(e) => setName(e.target.value)} placeholder="University name" className={inputCls} />
      <label htmlFor="uc" className="sr-only">City</label>
      <input id="uc" maxLength={80} value={city} onChange={(e) => setCity(e.target.value)} placeholder="City (optional)" className={inputCls} />
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <button disabled={busy} className={btnPrimary}>Add</button>
    </form>
  )
}

export function MarkAllReadButton() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  return (
    <button
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        await createClient().from('notifications').update({ is_read: true }).eq('is_read', false)
        setBusy(false)
        router.refresh()
      }}
      className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50"
    >
      Mark all as read
    </button>
  )
}
