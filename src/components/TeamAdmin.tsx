'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { PERM_INFO, type Perm } from '@/lib/staff'

const btn = 'min-h-[44px] rounded-xl px-5 font-bold transition active:scale-95 disabled:opacity-50'
const input = 'min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-4 outline-none focus:border-brand-500'

export interface StaffRow { user_id: string; full_name: string | null; phone: string | null; is_ceo: boolean; permissions: Perm[]; title: string | null }
interface Found { id: string; full_name: string | null; phone: string | null; role: string; is_staff: boolean }

function useRpc() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function call(name: string, args: Record<string, unknown>) {
    setBusy(true); setError('')
    const { data, error: e } = await createClient().rpc(name, args)
    setBusy(false)
    if (e) { setError(e.message); return { ok: false as const, data: null } }
    router.refresh()
    return { ok: true as const, data }
  }
  return { call, busy, error }
}

function PermChecks({ value, onChange }: { value: Perm[]; onChange: (v: Perm[]) => void }) {
  return (
    <div className="mt-2 grid gap-2 sm:grid-cols-2">
      {PERM_INFO.map((p) => {
        const on = value.includes(p.key)
        return (
          <label key={p.key} className={`flex cursor-pointer items-start gap-2 rounded-xl border p-3 text-sm ${on ? 'border-brand-600 bg-brand-50' : 'border-slate-200 bg-white'}`}>
            <input type="checkbox" checked={on} onChange={() => onChange(on ? value.filter((x) => x !== p.key) : [...value, p.key])} className="mt-1" />
            <span><span className="block font-semibold">{p.label}</span><span className="text-xs text-slate-500">{p.help}</span></span>
          </label>
        )
      })}
    </div>
  )
}

export function StaffCard({ s, isMe }: { s: StaffRow; isMe: boolean }) {
  const { call, busy, error } = useRpc()
  const [perms, setPerms] = useState<Perm[]>(s.permissions)
  const [title, setTitle] = useState(s.title ?? '')
  const [saved, setSaved] = useState(false)
  if (s.is_ceo) {
    return (
      <li className="rounded-2xl border border-gold-500 bg-gold-500/10 p-4">
        <p className="font-bold">{s.full_name || 'CEO'} {isMe && <span className="text-xs font-normal text-slate-500">(you)</span>}</p>
        <p className="text-sm text-slate-600">CEO · full access · can manage the team</p>
      </li>
    )
  }
  return (
    <li className="rounded-2xl border border-slate-200 bg-white p-4">
      <p className="font-bold">{s.full_name || 'Staff'} <span className="text-sm font-normal text-slate-500">{s.phone}</span></p>
      <label htmlFor={`t${s.user_id}`} className="mt-2 block text-xs font-semibold">Job title (optional)</label>
      <input id={`t${s.user_id}`} value={title} onChange={(e) => setTitle(e.target.value)} className={input} />
      <PermChecks value={perms} onChange={(v) => { setPerms(v); setSaved(false) }} />
      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
      {saved && <p role="status" className="mt-2 text-sm font-semibold text-green-700">Saved.</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <button disabled={busy || perms.length === 0} onClick={async () => { const r = await call('ceo_set_staff', { p_user: s.user_id, p_perms: perms, p_title: title }); if (r.ok) setSaved(true) }} className={`${btn} bg-brand-600 text-white`}>Save changes</button>
        <button disabled={busy} onClick={() => { if (window.confirm(`Remove ${s.full_name || 'this person'} from the team?`)) void call('ceo_remove_staff', { p_user: s.user_id }) }} className={`${btn} border border-red-300 bg-white text-red-600`}>Remove</button>
      </div>
    </li>
  )
}

export function AddStaff() {
  const { call, busy, error } = useRpc()
  const [q, setQ] = useState('')
  const [found, setFound] = useState<Found[] | null>(null)
  const [pick, setPick] = useState<Found | null>(null)
  const [perms, setPerms] = useState<Perm[]>([])
  const [title, setTitle] = useState('')
  const [err2, setErr2] = useState('')

  async function search(e: React.FormEvent) {
    e.preventDefault(); setErr2(''); setPick(null)
    const { data, error: er } = await createClient().rpc('ceo_search_users', { p_q: q })
    if (er) { setErr2(er.message); return }
    setFound((data ?? []) as Found[])
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <p className="font-bold">Add a co-admin</p>
      <p className="text-xs text-slate-500">They must already have a UniConnect account. Search by name, phone number or user ID.</p>
      <form onSubmit={search} className="mt-2 flex gap-2">
        <input aria-label="Search people" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, phone or user ID" className={input} />
        <button className={`${btn} bg-brand-600 text-white`}>Search</button>
      </form>
      {err2 && <p role="alert" className="mt-2 text-sm text-red-600">{err2}</p>}
      {found && !pick && (found.length ? (
        <ul className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200">
          {found.map((f) => (
            <li key={f.id} className="flex items-center justify-between gap-2 p-3 text-sm">
              <span><b>{f.full_name || 'Unnamed'}</b> <span className="text-slate-500">{f.phone}</span></span>
              {f.is_staff ? <span className="text-xs font-semibold text-slate-500">Already on the team</span> : <button onClick={() => setPick(f)} className="rounded-lg bg-brand-600 px-3 py-2 text-xs font-bold text-white">Choose</button>}
            </li>
          ))}
        </ul>
      ) : <p className="mt-2 text-sm text-slate-500">Nobody found.</p>)}
      {pick && (
        <div className="mt-3 rounded-xl bg-slate-50 p-3">
          <p className="font-semibold">{pick.full_name || 'Unnamed'} <span className="text-sm font-normal text-slate-500">{pick.phone}</span></p>
          <label htmlFor="newtitle" className="mt-2 block text-xs font-semibold">Job title (optional)</label>
          <input id="newtitle" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Riders manager" className={input} />
          <p className="mt-2 text-xs font-semibold">What may they do?</p>
          <PermChecks value={perms} onChange={setPerms} />
          {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
          <div className="mt-3 flex gap-2">
            <button disabled={busy || !perms.length} onClick={async () => { const r = await call('ceo_set_staff', { p_user: pick.id, p_perms: perms, p_title: title }); if (r.ok) { setPick(null); setFound(null); setPerms([]); setTitle(''); setQ('') } }} className={`${btn} bg-green-600 text-white`}>Add to team</button>
            <button onClick={() => setPick(null)} className={`${btn} border border-slate-300 bg-white`}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  )
}
