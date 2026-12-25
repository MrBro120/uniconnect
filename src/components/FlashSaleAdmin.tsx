'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { formatPrice } from '@/lib/format'
import { inputCls, btnGold, btnOutline, btnPrimary } from '@/lib/ui'

export interface FlashCampaign {
  id: string
  sale_price: number
  starts_at: string
  ends_at: string
  is_active: boolean
  product: { title: string; price: number; currency: string } | null
}
export interface FlashSellerRow { id: string; full_name: string | null; phone: string | null; flash_status: string | null }
export interface TopProduct { id: string; title: string; price: number; currency: string }
export interface TopPin { product_id: string; position: number; title: string }

function state(c: FlashCampaign) {
  const now = Date.now()
  if (!c.is_active) return { label: 'Off', cls: 'bg-slate-100 text-slate-600' }
  if (new Date(c.ends_at).getTime() <= now) return { label: 'Ended', cls: 'bg-slate-100 text-slate-600' }
  if (new Date(c.starts_at).getTime() > now) return { label: 'Scheduled', cls: 'bg-blue-50 text-blue-700' }
  return { label: 'Live', cls: 'bg-emerald-50 text-emerald-700' }
}

const badge: Record<string, string> = {
  approved: 'bg-emerald-50 text-emerald-700',
  pending: 'bg-amber-50 text-amber-800',
  revoked: 'bg-red-50 text-red-700',
}

function SellerLine({ s, onSet, busy }: { s: FlashSellerRow; onSet: (id: string, status: 'approved' | 'revoked') => void; busy: boolean }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3">
      <div className="min-w-0">
        <p className="truncate font-semibold">{s.full_name || 'Student'} <span className={`ml-1 rounded-full px-2 py-0.5 text-xs font-bold ${badge[s.flash_status ?? ''] ?? 'bg-slate-100 text-slate-600'}`}>{s.flash_status ?? 'not approved'}</span></p>
        <p className="truncate text-xs text-slate-500">{s.phone || 'No phone'} · ID {s.id}</p>
      </div>
      <div className="flex gap-2">
        {s.flash_status !== 'approved' && <button disabled={busy} onClick={() => onSet(s.id, 'approved')} className={btnPrimary}>Approve</button>}
        {s.flash_status === 'approved' && <button disabled={busy} onClick={() => onSet(s.id, 'revoked')} className={`${btnOutline} text-red-600`}>Remove access</button>}
      </div>
    </li>
  )
}

export default function FlashSaleAdmin({ campaigns, requests, approved, tableMissing, sellersMissing }: { campaigns: FlashCampaign[]; requests: FlashSellerRow[]; approved: FlashSellerRow[]; tableMissing: boolean; sellersMissing: boolean }) {
  const router = useRouter()
  const [q, setQ] = useState('')
  const [found, setFound] = useState<FlashSellerRow[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function search(e: React.FormEvent) {
    e.preventDefault()
    setError(''); setFound(null)
    if (q.trim().length < 2) return setError('Type at least 2 characters: a name, a phone number or a seller ID.')
    setBusy(true)
    const { data, error: er } = await createClient().rpc('admin_search_sellers', { p_q: q })
    setBusy(false)
    if (er) return setError(er.message)
    setFound((data ?? []) as FlashSellerRow[])
  }

  async function setStatus(id: string, status: 'approved' | 'revoked') {
    setBusy(true); setError('')
    const { error: er } = await createClient().rpc('admin_set_flash_seller', { p_seller: id, p_status: status })
    setBusy(false)
    if (er) return setError(er.message)
    setFound((f) => f?.map((s) => (s.id === id ? { ...s, flash_status: status } : s)) ?? null)
    router.refresh()
  }

  async function toggle(c: FlashCampaign) {
    const { error: er } = await createClient().from('flash_sales').update({ is_active: !c.is_active }).eq('id', c.id)
    if (er) setError(er.message)
    else router.refresh()
  }
  async function remove(c: FlashCampaign) {
    if (!window.confirm('Delete this flash sale?')) return
    const { error: er } = await createClient().from('flash_sales').delete().eq('id', c.id)
    if (er) setError(er.message)
    else router.refresh()
  }

  return (
    <section id="flash" className="mt-8 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-xl font-extrabold">Flash Sales</h2>
      <p className="mt-1 text-sm text-slate-600">Sellers choose their own flash prices. You decide which sellers are allowed to run flash sales.</p>
      {tableMissing || sellersMissing ? (
        <p className="mt-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Flash Sales need one more database step. Run <b>supabase/flash_sales.sql</b> and then <b>supabase/phase5_flash_top.sql</b> in the Supabase SQL Editor, then refresh this page.</p>
      ) : (
        <>
          <form onSubmit={search} className="mt-4 flex flex-col gap-2 sm:flex-row">
            <label htmlFor="fs-search" className="sr-only">Find a seller</label>
            <input id="fs-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a seller by name, phone number or seller ID" className={inputCls} />
            <button disabled={busy} className={`${btnGold} shrink-0`}>Search</button>
          </form>
          {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
          {found && (found.length ? <ul className="mt-3 space-y-2">{found.map((s) => <SellerLine key={s.id} s={s} onSet={setStatus} busy={busy} />)}</ul> : <p className="mt-3 text-sm text-slate-500">No seller matched.</p>)}

          <h3 className="mt-6 font-extrabold">Waiting for your approval ({requests.length})</h3>
          {requests.length ? <ul className="mt-2 space-y-2">{requests.map((s) => <SellerLine key={s.id} s={s} onSet={setStatus} busy={busy} />)}</ul> : <p className="mt-2 text-sm text-slate-500">No requests right now.</p>}

          <h3 className="mt-6 font-extrabold">Approved sellers ({approved.length})</h3>
          {approved.length ? <ul className="mt-2 space-y-2">{approved.map((s) => <SellerLine key={s.id} s={s} onSet={setStatus} busy={busy} />)}</ul> : <p className="mt-2 text-sm text-slate-500">No approved sellers yet.</p>}

          <h3 className="mt-6 font-extrabold">Flash sales created by sellers</h3>
          <ul className="mt-2 space-y-2">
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
                    <button type="button" onClick={() => toggle(c)} className={btnOutline}>{c.is_active ? 'Stop' : 'Activate'}</button>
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

// Admin: choose items that are always shown first in Top Selling
export function TopSellingAdmin({ products, pins, missing }: { products: TopProduct[]; pins: TopPin[]; missing: boolean }) {
  const router = useRouter()
  const [productId, setProductId] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function pin(e: React.FormEvent) {
    e.preventDefault()
    if (!productId) return setError('Choose a product.')
    setBusy(true); setError('')
    const { error: er } = await createClient().from('top_selling_pins').upsert({ product_id: productId, position: pins.length })
    setBusy(false)
    if (er) return setError(er.message)
    setProductId('')
    router.refresh()
  }
  async function unpin(id: string) {
    const { error: er } = await createClient().from('top_selling_pins').delete().eq('product_id', id)
    if (er) setError(er.message)
    else router.refresh()
  }

  return (
    <section id="top-selling" className="mt-8 rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-xl font-extrabold">Top Selling</h2>
      <p className="mt-1 text-sm text-slate-600">UniConnect fills this section automatically with the items bought most in the last 30 days. Items you pin here are always shown first.</p>
      {missing ? (
        <p className="mt-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Run <b>supabase/phase5_flash_top.sql</b> in the Supabase SQL Editor, then refresh.</p>
      ) : (
        <>
          <form onSubmit={pin} className="mt-4 flex flex-col gap-2 sm:flex-row">
            <label htmlFor="top-product" className="sr-only">Product to pin</label>
            <select id="top-product" value={productId} onChange={(e) => setProductId(e.target.value)} className={inputCls}>
              <option value="">Choose a product to pin…</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.title} — {formatPrice(p.price, p.currency)}</option>)}
            </select>
            <button disabled={busy} className={`${btnGold} shrink-0`}>Pin</button>
          </form>
          {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
          <ul className="mt-4 space-y-2">
            {pins.length === 0 && <li className="text-sm text-slate-500">Nothing pinned. Only automatic best sellers are shown.</li>}
            {pins.map((p, i) => (
              <li key={p.product_id} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 p-3">
                <span className="truncate font-semibold">#{i + 1} {p.title}</span>
                <button type="button" onClick={() => unpin(p.product_id)} className={`${btnOutline} text-red-600`}>Unpin</button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
