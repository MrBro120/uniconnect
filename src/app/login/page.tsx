'use client'

import { Suspense, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { safeNextPath } from '@/lib/format'

function LoginForm() {
  const router = useRouter()
  const params = useSearchParams()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(params.get('error') === 'confirm' ? 'That confirmation link did not work. Try logging in or sign up again.' : '')
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const supabase = createClient()
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) {
      setError(error.message === 'Email not confirmed' ? 'Please confirm your email first. Check your inbox.' : 'Wrong email or password.')
      setBusy(false)
      return
    }
    router.push(safeNextPath(params.get('next')))
    router.refresh()
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div>
        <label htmlFor="email" className="mb-1 block text-sm font-semibold">Email</label>
        <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="min-h-[44px] w-full rounded-xl border border-slate-300 px-4 outline-none focus:border-brand-500" />
      </div>
      <div>
        <label htmlFor="password" className="mb-1 block text-sm font-semibold">Password</label>
        <input id="password" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="min-h-[44px] w-full rounded-xl border border-slate-300 px-4 outline-none focus:border-brand-500" />
      </div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <button disabled={busy} className="min-h-[48px] w-full rounded-xl bg-brand-600 font-bold text-white hover:bg-brand-700 disabled:opacity-50">
        {busy ? 'Logging in…' : 'Log in'}
      </button>
      <p className="text-center text-sm text-slate-600">
        New here? <Link href="/signup" className="font-semibold text-brand-600">Create an account</Link>
      </p>
    </form>
  )
}

export default function LoginPage() {
  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <h1 className="mb-6 text-3xl font-extrabold">Welcome back</h1>
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <Suspense>
          <LoginForm />
        </Suspense>
      </div>
    </div>
  )
}
