'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { formatPrice } from '@/lib/format'
import { inputCls, btnGold, btnOutline, btnPrimary } from '@/lib/ui'

export interface SellerProduct { id: string; title: string; price: number; currency: string; stock_quantity: number }

export function RequestFlashButton() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function go() {
    setBusy(true); setError('')
    const { error: e } = await createClient().rpc('request_flash_access')
    setBusy(false)
    if (e) return setError(e.message)
    router.refresh()
  }
  return (
    <div>
      <button disabled={busy} onClick={go} className={btnGold}>{busy ? 'Sending…' : 'Ask to join Flash Sales'}</button>
      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  )
}

const DURATIONS = [
  { label: '6 hours', hours: 6 },
  { label: '24 hours', hours: 24 },
  { label: '3 days', hours: 72 },
  { label: '7 days', hours: 168 },
]

export function SellerFlashForm({ products }: { products: SellerProduct[] }) {
  const router = useRouter()
  const [productId, setProductId] = useState('')
  const [price, setPrice] = useState('')
  const [hours, setHours] = useState(24)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const chosen = products.find((p) => p.id === productId)
  const sale = Number(price)
  const pct = chosen && Number.isFinite(sale) && sale >= 0 && sale < chosen.price ? Math.round((1 - sale / chosen.price) * 100) : 0

  async function create(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (!chosen) return setError('Choose one of your items.')
    if (!Number.isFinite(sale) || sale < 0 || price.trim() === '') return setError('Enter your flash price.')
    if (sale >= chosen.price) return setError(`Your flash price must be lower than the normal price (${formatPrice(chosen.price, chosen.currency)}).`)
    setBusy(true)
    const start = new Date()
    const end = new Date(start.getTime() + hours * 3600e3)
    const { error: er } = await createClient().rpc('create_flash_sale', { p_product: chosen.id, p_price: sale, p_starts: start.toISOString(), p_ends: end.toISOString() })
    setBusy(false)
    if (er) return setError(er.message)
    setProductId(''); setPrice('')
    router.refresh()
  }

  return (
    <form onSubmit={create} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
      <div>
        <label htmlFor="sf-product" className="mb-1 block text-sm font-semibold">Item to promote</label>
        <select id="sf-product" value={productId} onChange={(e) => setProductId(e.target.value)} className={inputCls}>
          <option value="">Choose one of your items…</option>
          {products.map((p) => <option key={p.id} value={p.id}>{p.title} — {formatPrice(p.price, p.currency)}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="sf-price" className="mb-1 block text-sm font-semibold">Your flash price{chosen ? ` (${chosen.currency})` : ''}</label>
        <input id="sf-price" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} className={inputCls} />
        {pct > 0 && <p className="mt-1 text-sm font-semibold text-green-700">Buyers will see {pct}% off</p>}
      </div>
      <div>
        <label htmlFor="sf-hours" className="mb-1 block text-sm font-semibold">How long should it run?</label>
        <select id="sf-hours" value={hours} onChange={(e) => setHours(Number(e.target.value))} className={inputCls}>
          {DURATIONS.map((d) => <option key={d.hours} value={d.hours}>{d.label}</option>)}
        </select>
        <p className="mt-1 text-xs text-slate-500">It starts as soon as you press the button.</p>
      </div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <button disabled={busy} className={`${btnPrimary} w-full sm:w-auto`}>{busy ? 'Starting…' : 'Start flash sale'}</button>
    </form>
  )
}

export function EndFlashButton({ id }: { id: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function end() {
    if (!window.confirm('Stop this flash sale now?')) return
    setBusy(true); setError('')
    const { error: e } = await createClient().rpc('end_flash_sale', { p_id: id })
    setBusy(false)
    if (e) return setError(e.message)
    router.refresh()
  }
  return (
    <>
      <button disabled={busy} onClick={end} className={`${btnOutline} text-red-600`}>Stop</button>
      {error && <span role="alert" className="text-xs text-red-600">{error}</span>}
    </>
  )
}
