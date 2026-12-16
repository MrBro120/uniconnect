'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'

export default function SignupPage() {
  const [universities, setUniversities] = useState<{ id: string; name: string }[]>([])
  const [fullName, setFullName] = useState('')
  const [universityId, setUniversityId] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    createClient()
      .from('universities')
      .select('id,name')
      .order('name')
      .then(({ data }) => setUniversities(data ?? []))
  }, [])

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (password.length < 8) {
      setError('Use a password with at least 8 characters.')
      return
    }
    setBusy(true)
    setError('')
    const supabase = createClient()
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName.trim(), university_id: universityId },
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    })
    setBusy(false)
    if (error) {
      setError(error.message)
      return
    }
    setDone(true)
  }

  if (done) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <h1 className="text-2xl font-extrabold">Check your email</h1>
        <p className="mt-2 text-slate-600">We sent a confirmation link to {email}. Click it, then log in.</p>
        <Link href="/login" className="mt-6 inline-block rounded-xl bg-brand-600 px-6 py-3 font-semibold text-white">Go to log in</Link>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <h1 className="mb-6 text-3xl font-extrabold">Join UniConnect</h1>
      <form onSubmit={onSubmit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
        <div>
          <label htmlFor="name" className="mb-1 block text-sm font-semibold">Full name</label>
          <input id="name" required maxLength={80} value={fullName} onChange={(e) => setFullName(e.target.value)} className="min-h-[44px] w-full rounded-xl border border-slate-300 px-4 outline-none focus:border-brand-500" />
        </div>
        <div>
          <label htmlFor="uni" className="mb-1 block text-sm font-semibold">University</label>
          <select id="uni" required value={universityId} onChange={(e) => setUniversityId(e.target.value)} className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 outline-none focus:border-brand-500">
            <option value="">Choose your university</option>
            {universities.map((u) => (
              <option key={u.id} value={u.id}>{u.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="email" className="mb-1 block text-sm font-semibold">Email</label>
          <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="min-h-[44px] w-full rounded-xl border border-slate-300 px-4 outline-none focus:border-brand-500" />
        </div>
        <div>
          <label htmlFor="password" className="mb-1 block text-sm font-semibold">Password</label>
          <input id="password" type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className="min-h-[44px] w-full rounded-xl border border-slate-300 px-4 outline-none focus:border-brand-500" />
        </div>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <button disabled={busy} className="min-h-[48px] w-full rounded-xl bg-brand-600 font-bold text-white hover:bg-brand-700 disabled:opacity-50">
          {busy ? 'Creating account…' : 'Create account'}
        </button>
        <p className="text-center text-sm text-slate-600">
          Already have an account? <Link href="/login" className="font-semibold text-brand-600">Log in</Link>
        </p>
      </form>
    </div>
  )
}
