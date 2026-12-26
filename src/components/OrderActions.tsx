'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Minus, Plus, ShoppingCart, Trash2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { formatPrice } from '@/lib/format'

const btn = 'min-h-[44px] rounded-xl px-5 font-bold transition active:scale-95 disabled:opacity-50'

// ---------- Product page: add to cart / buy now ----------
export function AddToCart({ productId, stock, loggedIn }: { productId: string; stock: number; loggedIn: boolean }) {
  const router = useRouter()
  const [qty, setQty] = useState(1)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')

  if (!loggedIn) {
    return <Link href={`/login?next=/marketplace/${productId}`} className={`${btn} flex w-full items-center justify-center bg-gold-500 text-brand-900`}>Log in to buy</Link>
  }
  if (stock < 1) return <p className="rounded-xl bg-slate-100 p-3 text-center font-semibold text-slate-600">Out of stock</p>

  async function add(goCheckout: boolean) {
    setBusy(true); setError(''); setMsg('')
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { router.push(`/login?next=/marketplace/${productId}`); return }
    const { data: existing } = await supabase.from('cart_items').select('id,quantity').eq('user_id', user.id).eq('product_id', productId).maybeSingle()
    const next = Math.min(stock, (existing?.quantity ?? 0) + qty)
    const { error: e } = existing
      ? await supabase.from('cart_items').update({ quantity: next }).eq('id', existing.id)
      : await supabase.from('cart_items').insert({ user_id: user.id, product_id: productId, quantity: next })
    setBusy(false)
    if (e) { setError(`Could not add to cart: ${e.message}`); return }
    if (goCheckout) router.push('/cart')
    else { setMsg('Added to your cart.'); router.refresh() }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <span className="text-sm font-semibold">Quantity</span>
        <div className="flex items-center rounded-xl border border-slate-300 bg-white">
          <button type="button" aria-label="Less" onClick={() => setQty(Math.max(1, qty - 1))} className="flex h-11 w-11 items-center justify-center"><Minus size={16} /></button>
          <span className="w-8 text-center font-bold">{qty}</span>
          <button type="button" aria-label="More" onClick={() => setQty(Math.min(stock, qty + 1))} className="flex h-11 w-11 items-center justify-center"><Plus size={16} /></button>
        </div>
        <span className="text-xs text-slate-500">{stock} available</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button disabled={busy} onClick={() => add(false)} className={`${btn} flex items-center justify-center gap-2 border border-brand-600 bg-white text-brand-700`}><ShoppingCart size={18} />Add to cart</button>
        <button disabled={busy} onClick={() => add(true)} className={`${btn} bg-gold-500 text-brand-900`}>Buy now</button>
      </div>
      {msg && <p role="status" className="text-sm font-semibold text-green-700">{msg} <Link href="/cart" className="underline">View cart</Link></p>}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </div>
  )
}

// ---------- Cart ----------
export interface CartLine { id: string; quantity: number; product: { id: string; title: string; price: number; currency: string; stock_quantity: number; status: string; seller_id: string; image: string | null } }

export function CartView({ lines }: { lines: CartLine[] }) {
  const router = useRouter()
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  async function setQty(line: CartLine, q: number) {
    if (q < 1 || q > line.product.stock_quantity) return
    setBusy(line.id); setError('')
    const { error: e } = await createClient().from('cart_items').update({ quantity: q }).eq('id', line.id)
    setBusy('')
    if (e) setError(e.message); else router.refresh()
  }
  async function remove(line: CartLine) {
    setBusy(line.id)
    await createClient().from('cart_items').delete().eq('id', line.id)
    setBusy(''); router.refresh()
  }

  const bySeller = new Map<string, CartLine[]>()
  for (const l of lines) bySeller.set(l.product.seller_id, [...(bySeller.get(l.product.seller_id) ?? []), l])
  const total = lines.reduce((s, l) => s + l.product.price * l.quantity, 0)
  const cur = lines[0]?.product.currency ?? 'UGX'
  const blocked = lines.some((l) => l.product.status !== 'active' || l.product.stock_quantity < l.quantity)

  return (
    <div>
      {[...bySeller.values()].map((group, gi) => (
        <section key={gi} className="mt-4">
          {bySeller.size > 1 && <h2 className="mb-2 text-sm font-bold text-slate-500">Order {gi + 1} · separate seller</h2>}
          <ul className="space-y-3">
            {group.map((l) => {
              const bad = l.product.status !== 'active' || l.product.stock_quantity < l.quantity
              return (
                <li key={l.id} className="flex gap-3 rounded-2xl border border-slate-200 bg-white p-3">
                  <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-slate-100">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {l.product.image && <img src={l.product.image} alt="" className="h-full w-full object-cover" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <Link href={`/marketplace/${l.product.id}`} className="line-clamp-2 font-semibold hover:text-brand-600">{l.product.title}</Link>
                    <p className="font-extrabold text-brand-900">{formatPrice(l.product.price, l.product.currency)}</p>
                    {bad && <p className="text-xs font-semibold text-red-600">{l.product.status !== 'active' ? 'No longer available' : `Only ${l.product.stock_quantity} left`}. Reduce the quantity or remove it.</p>}
                    <div className="mt-1 flex items-center gap-2">
                      <div className="flex items-center rounded-lg border border-slate-300">
                        <button aria-label="Less" disabled={busy === l.id} onClick={() => setQty(l, l.quantity - 1)} className="flex h-9 w-9 items-center justify-center"><Minus size={14} /></button>
                        <span className="w-7 text-center text-sm font-bold">{l.quantity}</span>
                        <button aria-label="More" disabled={busy === l.id || l.quantity >= l.product.stock_quantity} onClick={() => setQty(l, l.quantity + 1)} className="flex h-9 w-9 items-center justify-center disabled:opacity-30"><Plus size={14} /></button>
                      </div>
                      <button aria-label="Remove" onClick={() => remove(l)} className="ml-auto flex h-9 w-9 items-center justify-center rounded-lg text-red-600 hover:bg-red-50"><Trash2 size={17} /></button>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
      {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
      <div className="mt-6 rounded-2xl bg-white p-4">
        <div className="flex justify-between text-sm"><span>Subtotal</span><span className="font-bold">{formatPrice(total, cur)}</span></div>
        <p className="mt-1 text-xs text-slate-500">Delivery is arranged with each seller. For rider delivery you pay the seller\'s merchant code at delivery.</p>
        <Link href={blocked ? '#' : '/checkout'} aria-disabled={blocked} className={`${btn} mt-3 flex w-full items-center justify-center bg-gold-500 text-brand-900 ${blocked ? 'pointer-events-none opacity-40' : ''}`}>Checkout</Link>
      </div>
    </div>
  )
}

// ---------- Checkout ----------
export function CheckoutForm({ items, defaultPhone, riderFee }: { items: { product_id: string; quantity: number }[]; defaultPhone: string; riderFee: number }) {
  const router = useRouter()
  const [method, setMethod] = useState<'seller_delivery' | 'pickup' | 'uniconnect'>('seller_delivery')
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null)
  const [pinMsg, setPinMsg] = useState('')
  const [location, setLocation] = useState('')
  const [phone, setPhone] = useState(defaultPhone)
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const input = 'min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-4 outline-none focus:border-brand-500'

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setError('')
    const res = await fetch('/api/orders/place', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items, method, location, phone, instructions: notes || undefined, lat: method === 'uniconnect' ? pin?.lat : undefined, lng: method === 'uniconnect' ? pin?.lng : undefined }),
    })
    const j = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) { setError(j.error || 'Could not place the order.'); return }
    router.push(`/orders?placed=${(j.orders ?? []).length}`)
    router.refresh()
  }

  const opt = (v: 'seller_delivery' | 'pickup' | 'uniconnect', title: string, sub: string) => (
    <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${method === v ? 'border-brand-600 bg-brand-50' : 'border-slate-300 bg-white'}`}>
      <input type="radio" name="m" checked={method === v} onChange={() => setMethod(v)} className="mt-1" />
      <span><span className="block font-semibold">{title}</span><span className="text-xs text-slate-500">{sub}</span></span>
    </label>
  )

  return (
    <form onSubmit={submit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-semibold">Delivery method</legend>
        {opt('seller_delivery', 'Seller arranges delivery', 'The seller brings the item to you.')}
        {opt('pickup', 'I will pick up', 'Collect from the seller at an agreed campus place.')}
        {opt('uniconnect', `UniConnect rider delivery (+UGX ${riderFee.toLocaleString()})`, 'A verified UniConnect rider collects from the seller and brings it to you. You pay the seller\'s MTN or Airtel merchant code when the item arrives.')}
      </fieldset>
      {method === 'uniconnect' && (
        <div className="rounded-xl bg-slate-50 p-3">
          <button type="button" onClick={() => { setPinMsg('Finding you…'); navigator.geolocation?.getCurrentPosition((p) => { setPin({ lat: p.coords.latitude, lng: p.coords.longitude }); setPinMsg(`Pinned (accurate to about ${Math.round(p.coords.accuracy)} m). Check that it is where you will be.`) }, () => setPinMsg('Could not get your location. Allow location access, or describe the place below.'), { enableHighAccuracy: true, timeout: 15000 }) }} className="min-h-[44px] rounded-xl border border-brand-600 bg-white px-4 text-sm font-bold text-brand-700">Pin my current location</button>
          {pinMsg && <p className="mt-2 text-xs text-slate-600">{pinMsg}</p>}
        </div>
      )}
      <div>
        <label htmlFor="loc" className="mb-1 block text-sm font-semibold">{method === 'pickup' ? 'Preferred meeting place' : 'Delivery location'}</label>
        <input id="loc" required minLength={3} maxLength={300} value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Hall 3, Room 12, Makerere" className={input} />
      </div>
      <div>
        <label htmlFor="ph" className="mb-1 block text-sm font-semibold">Contact phone for fulfilment</label>
        <input id="ph" required inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={input} />
        <p className="mt-1 text-xs text-slate-500">Shared only with the seller of an accepted order, for delivery.</p>
      </div>
      <div>
        <label htmlFor="notes" className="mb-1 block text-sm font-semibold">Instructions (optional)</label>
        <textarea id="notes" rows={2} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} className={`${input} py-3`} />
      </div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <button disabled={busy} className={`${btn} w-full bg-gold-500 text-brand-900`}>{busy ? 'Placing order…' : 'Place order'}</button>
    </form>
  )
}

// ---------- Seller actions ----------
export function SellerOrderActions({ id, status, method }: { id: string; status: string; method: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [rejecting, setRejecting] = useState(false)
  const [kind, setKind] = useState('out_of_stock')
  const [reason, setReason] = useState('')

  async function run(fn: () => PromiseLike<{ error: { message: string } | null }>) {
    setBusy(true); setError('')
    const { error: e } = await fn()
    setBusy(false)
    if (e) { setError(e.message); return }
    setRejecting(false); router.refresh()
  }
  const sb = () => createClient()
  const advance = (s: string) => run(() => sb().rpc('advance_order', { p_order: id, p_status: s }))

  if (status === 'pending_acceptance') {
    return (
      <div>
        {!rejecting ? (
          <div className="flex gap-2">
            <button disabled={busy} onClick={() => run(() => sb().rpc('seller_decide_order', { p_order: id, p_accept: true, p_reason_kind: null, p_reason: null }))} className={`${btn} bg-green-600 text-white`}>Accept</button>
            <button disabled={busy} onClick={() => setRejecting(true)} className={`${btn} border border-red-300 bg-white text-red-600`}>Reject</button>
          </div>
        ) : (
          <div className="space-y-2 rounded-xl bg-slate-50 p-3">
            <label className="block text-sm font-semibold" htmlFor={`k${id}`}>Why are you rejecting?</label>
            <select id={`k${id}`} value={kind} onChange={(e) => setKind(e.target.value)} className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3">
              <option value="out_of_stock">The item is not actually available</option>
              <option value="buyer_request">The buyer asked to cancel</option>
              <option value="technical">Technical problem</option>
              <option value="other">Other reason</option>
            </select>
            {kind === 'out_of_stock' && <p className="text-xs text-amber-700">Rejecting because an advertised item is unavailable counts against your seller record.</p>}
            <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="Short reason" className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3" />
            <div className="flex gap-2">
              <button disabled={busy} onClick={() => run(() => sb().rpc('seller_decide_order', { p_order: id, p_accept: false, p_reason_kind: kind, p_reason: reason }))} className={`${btn} bg-red-600 text-white`}>Confirm rejection</button>
              <button onClick={() => setRejecting(false)} className={`${btn} bg-white`}>Back</button>
            </div>
          </div>
        )}
        {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
      </div>
    )
  }

  const next: { label: string; to: string }[] = []
  if (status === 'accepted') next.push({ label: 'Start preparing', to: 'preparing' }, { label: 'Ready', to: 'ready_for_pickup' })
  if (status === 'preparing') next.push({ label: 'Ready', to: 'ready_for_pickup' })
  if (status === 'ready_for_pickup' && method === 'pickup') next.push({ label: 'Handed over to buyer', to: 'delivered' })
  if (status === 'ready_for_pickup' && method === 'seller_delivery') next.push({ label: 'Out for delivery', to: 'out_for_delivery' })
  if (status === 'out_for_delivery') next.push({ label: 'Delivered', to: 'delivered' })
  if (!next.length) return null
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {next.map((n) => <button key={n.to} disabled={busy} onClick={() => advance(n.to)} className={`${btn} bg-brand-600 text-white`}>{n.label}</button>)}
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  )
}

// ---------- Buyer actions ----------
export function BuyerOrderActions({ id, status }: { id: string; status: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function go(s: string, ask?: string) {
    if (ask && !window.confirm(ask)) return
    setBusy(true); setError('')
    const { error: e } = await createClient().rpc('advance_order', { p_order: id, p_status: s })
    setBusy(false)
    if (e) setError(e.message); else router.refresh()
  }
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {status === 'delivered' && <button disabled={busy} onClick={() => go('completed')} className={`${btn} bg-green-600 text-white`}>I received it</button>}
        {(status === 'pending_acceptance' || status === 'accepted') && <button disabled={busy} onClick={() => go('cancelled', 'Cancel this order?')} className={`${btn} border border-red-300 bg-white text-red-600`}>Cancel order</button>}
        {['ready_for_pickup', 'out_for_delivery', 'delivered'].includes(status) && <button disabled={busy} onClick={() => go('disputed', 'Report a problem with this order? An admin will review it.')} className={`${btn} border border-slate-300 bg-white`}>Report a problem</button>}
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  )
}

// ---------- Admin: penalty rules + clear ----------
export function PenaltySettings({ settings }: { settings: { key: string; value: number; description: string | null }[] }) {
  const router = useRouter()
  const [vals, setVals] = useState<Record<string, string>>(Object.fromEntries(settings.map((s) => [s.key, String(s.value)])))
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  async function save() {
    setBusy(true); setMsg('')
    const supabase = createClient()
    for (const s of settings) {
      const n = Number(vals[s.key])
      if (!Number.isInteger(n) || n < 0) { setMsg('Use whole numbers only.'); setBusy(false); return }
      const { error } = await supabase.from('platform_settings').update({ value: n }).eq('key', s.key)
      if (error) { setMsg(error.message); setBusy(false); return }
    }
    setBusy(false); setMsg('Saved.'); router.refresh()
  }
  return (
    <div className="space-y-3">
      {settings.map((s) => (
        <div key={s.key}>
          <label htmlFor={s.key} className="block text-sm font-semibold">{s.description ?? s.key}</label>
          <input id={s.key} inputMode="numeric" value={vals[s.key]} onChange={(e) => setVals({ ...vals, [s.key]: e.target.value })} className="mt-1 min-h-[44px] w-32 rounded-xl border border-slate-300 px-3" />
        </div>
      ))}
      <button disabled={busy} onClick={save} className={`${btn} bg-brand-600 text-white`}>Save rules</button>
      {msg && <p role="status" className="text-sm text-slate-600">{msg}</p>}
    </div>
  )
}

export function ClearPenaltyButton({ sellerId }: { sellerId: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  return (
    <button disabled={busy} onClick={async () => { setBusy(true); await createClient().rpc('admin_clear_penalty', { p_seller: sellerId }); setBusy(false); router.refresh() }} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold hover:bg-slate-50">Clear penalties</button>
  )
}
