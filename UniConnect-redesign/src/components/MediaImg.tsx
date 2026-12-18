import { ImageOff } from 'lucide-react'
import { mediaUrl } from '@/lib/media'

export default function MediaImg({ objectKey, alt, className = '', eager = false }: { objectKey: string | null | undefined; alt: string; className?: string; eager?: boolean }) {
  const src = mediaUrl(objectKey)
  if (!src) {
    return (
      <div className={`flex items-center justify-center bg-slate-100 text-slate-400 ${className}`}>
        <ImageOff size={28} />
      </div>
    )
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async" className={`object-cover ${className}`} />
}
