'use client'

import { useRef, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import { prepareImage, type PreparedImage } from '@/lib/image'

interface Props {
  value: PreparedImage[]
  onChange: (images: PreparedImage[]) => void
  max: number
}

export default function ImageUploader({ value, onChange, max }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function onPick(files: FileList | null) {
    if (!files?.length) return
    setError('')
    setBusy(true)
    const next = [...value]
    for (const file of Array.from(files)) {
      if (next.length >= max) {
        setError(`You can add up to ${max} images.`)
        break
      }
      try {
        const img = await prepareImage(file)
        if (next.some((x) => x.hash === img.hash)) continue // skip duplicates
        next.push(img)
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not use that image.')
      }
    }
    onChange(next)
    setBusy(false)
    if (inputRef.current) inputRef.current.value = ''
  }

  function remove(index: number) {
    URL.revokeObjectURL(value[index].previewUrl)
    onChange(value.filter((_, i) => i !== index))
  }

  return (
    <div>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
        {value.map((img, i) => (
          <div key={img.hash} className="relative aspect-square overflow-hidden rounded-xl border border-slate-200">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={img.previewUrl} alt={`Selected image ${i + 1}`} className="h-full w-full object-cover" />
            <button
              type="button"
              onClick={() => remove(i)}
              aria-label={`Remove image ${i + 1}`}
              className="absolute right-1 top-1 flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-white"
            >
              <X size={16} />
            </button>
          </div>
        ))}
        {value.length < max && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
            className="flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-slate-300 text-sm text-slate-500 hover:border-brand-500 hover:text-brand-600 disabled:opacity-50"
          >
            <ImagePlus size={24} />
            {busy ? 'Preparing…' : 'Add photo'}
          </button>
        )}
      </div>
      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(e) => onPick(e.target.files)} />
      <p className="mt-2 text-xs text-slate-500">Up to {max} photos. Images are resized and compressed automatically.</p>
      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  )
}
