'use client'

import { useEffect, useState } from 'react'

function parts(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 }
}
const two = (n: number) => String(n).padStart(2, '0')

export default function Countdown({ endsAt, variant, className = '' }: { endsAt: string; variant: 'text' | 'clock'; className?: string }) {
  const end = new Date(endsAt).getTime()
  const [left, setLeft] = useState<number | null>(null) // null until mounted, so server and browser agree

  useEffect(() => {
    const tick = () => setLeft(end - Date.now())
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [end])

  if (left === null) return <span className={className}>{variant === 'clock' ? '--:--:--' : '\u00a0'}</span>
  if (left <= 0) return <span className={className}>Ended</span>
  const t = parts(left)

  if (variant === 'text') {
    const txt = t.d > 0 ? `${t.d}d ${t.h}h` : t.h > 0 ? `${t.h}h ${t.m}m` : `${t.m}m ${two(t.s)}s`
    return <span className={className}>Ends in {txt}</span>
  }
  const cells = [...(t.d > 0 ? [{ v: t.d, l: 'd' }] : []), { v: t.h, l: 'h' }, { v: t.m, l: 'm' }, { v: t.s, l: 's' }]
  return (
    <span className={`inline-flex items-center gap-1 ${className}`} role="timer" aria-label="Time left">
      {cells.map((c) => (
        <span key={c.l} className="rounded-md bg-brand-900 px-1.5 py-1 text-xs font-extrabold tabular-nums text-white">{two(c.v)}<span className="ml-0.5 text-[9px] font-medium text-slate-300">{c.l}</span></span>
      ))}
    </span>
  )
}
