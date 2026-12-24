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

  const input = 'min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-4 outline-none focus:border-brand-500'

  return (
    <form onSubmit={onSubmit} className="mt-6 space-y-5 rounded-2xl border border-slate-200 bg-white p-6">
      <div>
        <label htmlFor="title" className="mb-1 block text-sm font-semibold">Title</label>
        <input id="title" required minLength={3} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} className={input} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="category" className="mb-1 block text-sm font-semibold">Category</label>
          <select id="category" value={category} onChange={(e) => setCategory(e.target.value)} className={input}>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="condition" className="mb-1 block text-sm font-semibold">Condition</label>
          <select id="condition" value={condition} onChange={(e) => setCondition(e.target.value)} className={input}>
            {CONDITIONS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </div>
      </div>
      <div>
        <label htmlFor="price" className="mb-1 block text-sm font-semibold">Price ({DEFAULT_CURRENCY})</label>
        <input id="price" required inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} className={input} />
      </div>
      <div>
        <label htmlFor="stock" className="mb-1 block text-sm font-semibold">Quantity in stock</label>
        <input id="stock" required inputMode="numeric" value={stock} onChange={(e) => setStock(e.target.value)} className={input} />
      </div>
      <div>
        <label htmlFor="description" className="mb-1 block text-sm font-semibold">Description</label>
        <textarea id="description" rows={4} maxLength={5000} value={description} onChange={(e) => setDescription(e.target.value)} className={`${input} py-3`} />
      </div>
      <div>
        <span className="mb-2 block text-sm font-semibold">Photos</span>
        <ImageUploader value={images} onChange={setImages} max={MAX_IMAGES_PER_PRODUCT} />
      </div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {status && <p className="text-sm text-slate-600">{status}</p>}
      <button disabled={busy} className="min-h-[48px] w-full rounded-xl bg-brand-600 font-bold text-white hover:bg-brand-700 disabled:opacity-50">
        {busy ? 'Please wait…' : 'Post listing'}
      </button>
    </form>
  )
}
