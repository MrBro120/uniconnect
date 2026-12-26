'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

type ListingType = 'product' | 'service' | 'post' | 'lostfound' | 'event'

export function DeleteListingButton({ id, type = 'product', redirectTo }: { id: string; type?: ListingType; redirectTo?: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function onDelete() {
    if (!confirm('Delete this and its files? This cannot be undone.')) return
    setBusy(true)
    setError('')
    const res = await fetch(`/api/listings/${type}/${id}`, { method: 'DELETE' })
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      setError(data.error || 'Could not delete.')
      setBusy(false)
      return
    }
    if (redirectTo) router.push(redirectTo)
    router.refresh()
  }

  return (
    <span>
      <button onClick={onDelete} disabled={busy} className="rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50">
        {busy ? 'Deleting…' : 'Delete'}
      </button>
      {error && <span role="alert" className="ml-2 text-sm text-red-600">{error}</span>}
    </span>
  )
}

// Changes the status column of one of your own records (for example mark sold, close a gig).
export function StatusButton({ table, id, status, label }: { table: 'products' | 'gigs' | 'jobs' | 'services' | 'lost_found_reports'; id: string; status: string; label: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  async function change() {
    setBusy(true)
    await createClient().from(table).update({ status }).eq('id', id)
    setBusy(false)
    router.refresh()
  }

  return (
    <button onClick={change} disabled={busy} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50">
      {label}
    </button>
  )
}

export function MarkSoldButton({ id, sold }: { id: string; sold: boolean }) {
  return <StatusButton table="products" id={id} status={sold ? 'active' : 'sold'} label={sold ? 'Mark as available' : 'Mark as sold'} />
}

export function MessageSellerButton({ sellerId, productId, label = 'Message seller' }: { sellerId: string; productId?: string; label?: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function start() {
    setBusy(true)
    setError('')
    const supabase = createClient()
    const { data, error } = await supabase.rpc('get_or_create_chat', { p_other: sellerId, p_product: productId ?? null })
    if (error) {
      setError(error.message.includes('not signed in') ? 'Please log in to send a message.' : error.message.includes('cannot message this') ? "You can't message this person." : error.message.includes('yourself') ? "This is your own listing." : 'Could not start the chat.')
      setBusy(false)
      return
    }
    router.push(`/messages/${data}`)
  }

  return (
    <div>
      <button onClick={start} disabled={busy} className="w-full rounded-xl bg-brand-600 px-6 py-3.5 font-bold text-white hover:bg-brand-700 disabled:opacity-50">
        {busy ? 'Opening chat…' : label}
      </button>
      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  )
}
