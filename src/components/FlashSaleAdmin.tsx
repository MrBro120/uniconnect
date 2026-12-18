'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { formatPrice } from '@/lib/format'
import { inputCls, btnGold, btnOutline } from '@/lib/ui'

export interface FlashProduct { id: string; title: string; price: number; currency: string }
export interface FlashCampaign {
  id: string
  sale_price: number
  starts_at: string
  ends_at: string
  is_active: boolean
  product: { title: string; price: number; currency: string } | null
}

function toLocalInput(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

function state(c: FlashCampaign) {
  const now = Date.now()
  if (!c.is_active) return { label: 'Off', cls: 'bg-slate-100 text-slate-600' }
  if (new Date(c.ends_at).getTime() <= now) return { label: 'Ended', cls: 'bg-slate-100 text-slate-600' }
  if (new Date(c.starts_at).getTime() > now) return { label: 'Scheduled', cls: 'bg-blue-50 text-blue-700' }
  return { label: 'Live', cls: 'bg-emerald-50 text-emerald-700' }
}

export default function FlashSaleAdmin({ userId, products, campaigns, tableMissing }: { userId: string; products: FlashProduct[]; campaigns: FlashCampaign[]; tableMissing: boolean }) {
  const router = useRouter()
  const [productId, setProductId] = useState('')
  const [price, setPrice] = useState('')
  const [start, setStart] = useState(() => toLocalInput(new Date()))
  const [end, setEnd] = useState(() => toLocalInput(new Date(Date.now() + 24 * 3600 * 1000)))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const chosen = products.find((p) => p.id === productId)

  async function create(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    const sale = Number(price)
    if (!chosen) return setError('Choose a product.')
    if (!Number.isFinite(sale) || sale < 0) return setError('Enter a valid sale price.')
    if (sale >= Number(chosen.price)) return setError(`The sale price must be lower than the normal price (${formatPrice(chosen.price, chosen.currency)}).`)
    if (new Date(end) <= new Date(start)) return setError('The end time must be after the start time.')
    setBusy(true)
    const { error } = await createClient().from('flash_sales').insert({
      product_id: chosen.id,
      sale_price: sale,
      starts_at: new Date(start).toISOString(),
      ends_at: new Date(end).toISOString(),
      is_active: true,
      created_by: userId,
    })
    setBusy(false)
    if (error) return setError(`Could not create the flash sale: ${error.message}`)
    setProductId('')
    setPrice('')
    router.refresh()
  }

  async function toggle(c: FlashCampaign) {
    const { error } = await createClient().from('flash_sales').update({ is_active: !c.is_active }).eq('id', c.id)
    if (error) setError(error.message)
    else router.refresh()
  }

  async function remove(c: FlashCampaign) {
    if (!window.confirm('Delete this flash sale?')) return
    const { error } = await createClient().from('flash_sales').delete().eq('id', c.id)
    if (error) setError(error.message)
    else router.refresh()
  }

  return (
    <section id="flash" className="mt-8 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-xl font-extrabold">Flash Sales</h2>
      {tableMissing ? (
        <p className="mt-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Flash Sales are not switched on yet. Run the file <b>supabase/flash_sales.sql</b> once in the Supabase SQL Editor, then refresh this page.</p>
      ) : (
        <>
          <form onSubmit={create} className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="fs-product" className="mb-1 block text-sm font-semibold">Product</label>
              <select id="fs-product" value={productId} onChange={(e) => setProductId(e.target.value)} className={inputCls}>
                <option value="">Choose a product…</option>
                {products.map((p) => <option key={p.id} value={p.id}>{p.title} — {formatPrice(p.price, p.currency)}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="fs-price" className="mb-1 block text-sm font-semibold">Sale price{chosen ? ` (${chosen.currency})` : ''}</label>
              <input id="fs-price" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} className={inputCls} />
            </div>
            <div className="hidden sm:block" />
            <div>
              <label htmlFor="fs-start" className="mb-1 block text-sm font-semibold">Starts</label>
              <input id="fs-start" type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label htmlFor="fs-end" className="mb-1 block text-sm font-semibold">Ends</label>
              <input id="fs-end" type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} className={inputCls} />
            </div>
            <div className="sm:col-span-2">
              <button disabled={busy} className={`${btnGold} w-full sm:w-auto`}>{busy ? 'Saving…' : 'Create flash sale'}</button>
            </div>
          </form>
          {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}

          <ul className="mt-5 space-y-2">
            {campaigns.length === 0 && <li className="text-sm text-slate-500">No flash sales yet.</li>}
            {campaigns.map((c) => {
              const st = state(c)
              return (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{c.product?.title ?? 'Removed product'} <span className={`ml-1 rounded-full px-2 py-0.5 text-xs font-bold ${st.cls}`}>{st.label}</span></p>
                    <p className="text-xs text-slate-500">
                      {c.product ? `${formatPrice(c.sale_price, c.product.currency)} (was ${formatPrice(c.product.price, c.product.currency)})` : formatPrice(c.sale_price, 'UGX')} • {new Date(c.starts_at).toLocaleString()} → {new Date(c.ends_at).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => toggle(c)} className={btnOutline}>{c.is_active ? 'Deactivate' : 'Activate'}</button>
                    <button type="button" onClick={() => remove(c)} className={`${btnOutline} text-red-600`}>Delete</button>
                  </div>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </section>
  )
}
