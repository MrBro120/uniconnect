import Link from 'next/link'

export default function Pager({ basePath, page, hasNext, params = {} }: { basePath: string; page: number; hasNext: boolean; params?: Record<string, string> }) {
  const href = (p: number) => {
    const sp = new URLSearchParams(params)
    if (p > 1) sp.set('page', String(p))
    const s = sp.toString()
    return `${basePath}${s ? `?${s}` : ''}`
  }
  if (page <= 1 && !hasNext) return null
  return (
    <div className="mt-8 flex justify-center gap-3">
      {page > 1 && <Link href={href(page - 1)} className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 font-semibold">Previous</Link>}
      {hasNext && <Link href={href(page + 1)} className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 font-semibold">Next</Link>}
    </div>
  )
}
