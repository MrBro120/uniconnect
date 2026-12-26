'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import ImageUploader from '@/components/ImageUploader'
import { CATEGORIES, CONDITIONS, DEFAULT_CURRENCY, MAX_IMAGES_PER_PRODUCT } from '@/lib/constants'
import type { PreparedImage } from '@/lib/image'
import { uploadImage } from '@/lib/upload'

export default function SellForm({ userId, universityId }: { userId: string; universityId: string | null }) {
  const router = useRouter()
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState<string>(CATEGORIES[0])
  const [condition, setCondition] = useState('good')
  const [price, setPrice] = useState('')
  const [stock, setStock] = useState('1')
  const [description, setDescription] = useState('')
  const [images, setImages] = useState<PreparedImage[]>([])
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (images.length < 1) {
      setError('Please add at least one photo of your item.')
      return
    }
    const priceNum = Number(price)
    if (!Number.isFinite(priceNum) || priceNum < 0) {
      setError('Enter a valid price.')
      return
    }
    const stockNum = Number(stock)
    if (!Number.isInteger(stockNum) || stockNum < 1 || stockNum > 999) {
      setError('Enter how many you have in stock (1 or more).')
      return
    }
    setBusy(true)
    setStatus('Saving your listing…')

    const supabase = createClient()
    const { data: product, error: insertError } = await supabase
      .from('products')
      .insert({
        seller_id: userId,
        university_id: universityId,
        title: title.trim(),
        description: description.trim() || null,
        price: priceNum,
        currency: DEFAULT_CURRENCY,
        category,
        condition,
        stock_quantity: stockNum,
      })
      .select('id')
      .single()

    if (insertError || !product) {
      setError(`Could not save the listing: ${insertError?.message ?? 'unknown error'}`)
      setBusy(false)
      setStatus('')
      return
    }

    const failed: string[] = []
    for (let i = 0; i < images.length; i++) {
      setStatus(`Uploading photo ${i + 1} of ${images.length}…`)
      try {
        await uploadImage(images[i], 'product', { type: 'product', id: product.id, position: i })
      } catch (err) {
        failed.push(err instanceof Error ? err.message : 'Upload failed')
      }
    }

    if (failed.length) {
      setError(`Your listing was saved, but ${failed.length} photo(s) failed: ${failed[0]}`)
      setBusy(false)
      setStatus('')
      return
    }
    router.push(`/marketplace/${product.id}`)
  }

  const input = 'min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-4 outline-none focus:border-brand-500'
  const chip = (on: boolean) => `min-h-[44px] rounded-full border px-4 text-sm font-semibold transition active:scale-95 ${on ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-brand-500'}`
  const step = (n: number, text: string) => (
    <h2 className="mb-2 flex items-center gap-2 text-base font-extrabold"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-gold-500 text-xs text-brand-900">{n}</span>{text}</h2>
  )

  return (
    <form onSubmit={onSubmit} className="mt-6 space-y-7 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
      <section>
        {step(1, `Add photos (up to ${MAX_IMAGES_PER_PRODUCT})`)}
        <p className="mb-2 text-sm text-slate-500">The first photo is the one buyers see first. Clear photos sell faster.</p>
        <ImageUploader value={images} onChange={setImages} max={MAX_IMAGES_PER_PRODUCT} />
      </section>

      <section>
        {step(2, 'What are you selling?')}
        <label htmlFor="title" className="sr-only">Item name</label>
        <input id="title" required minLength={3} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. HP laptop, 8GB RAM" className={input} />
      </section>

      <section>
        {step(3, 'Pick a category')}
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Category">
          {CATEGORIES.map((c) => <button key={c} type="button" role="radio" aria-checked={category === c} onClick={() => setCategory(c)} className={chip(category === c)}>{c}</button>)}
        </div>
      </section>

      <section>
        {step(4, 'What condition is it in?')}
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Condition">
          {CONDITIONS.map((c) => <button key={c.value} type="button" role="radio" aria-checked={condition === c.value} onClick={() => setCondition(c.value)} className={chip(condition === c.value)}>{c.label}</button>)}
        </div>
      </section>

      <section>
        {step(5, 'Price and stock')}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="price" className="mb-1 block text-sm text-slate-600">Price ({DEFAULT_CURRENCY})</label>
            <input id="price" required inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} className={input} />
          </div>
          <div>
            <label htmlFor="stock" className="mb-1 block text-sm text-slate-600">How many do you have?</label>
            <input id="stock" required inputMode="numeric" value={stock} onChange={(e) => setStock(e.target.value)} className={input} />
          </div>
        </div>
      </section>

      <section>
        {step(6, 'Describe it (optional)')}
        <label htmlFor="description" className="sr-only">Description</label>
        <textarea id="description" rows={4} maxLength={5000} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Size, colour, why you are selling, anything a buyer should know. Do not write phone numbers: buyers contact you through UniConnect." className={`${input} py-3`} />
      </section>

      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {status && <p className="text-sm text-slate-600">{status}</p>}
      <button disabled={busy} className="min-h-[52px] w-full rounded-xl bg-brand-600 text-lg font-bold text-white hover:bg-brand-700 disabled:opacity-50">
        {busy ? 'Please wait…' : 'Post item'}
      </button>
    </form>
  )
}
