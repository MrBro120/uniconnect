'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronDown } from 'lucide-react'

const ITEMS = [
  { href: '/', label: 'Home', match: (p: string) => p === '/' },
  { href: '/gigs', label: 'Gigs', match: (p: string) => p.startsWith('/gigs') || p.startsWith('/jobs') },
  { href: '/services', label: 'Services', match: (p: string) => p.startsWith('/services') },
  { href: '/lost-found', label: 'Lost & Found', match: (p: string) => p.startsWith('/lost-found') },
]

const MORE = [
  { href: '/announcements', label: 'Announcements' },
  { href: '/saved', label: 'Saved items' },
  { href: '/messages', label: 'Messages' },
  { href: '/help', label: 'Help' },
  { href: '/report', label: 'Report an issue' },
  { href: '/terms', label: 'Terms of service' },
]

const pill = 'block whitespace-nowrap rounded-full px-2.5 py-2 text-[13px] font-semibold transition active:scale-95 sm:px-3.5 sm:text-sm'

export default function NavRow() {
  const path = usePathname()
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState({ top: 0, left: 0 })
  const btn = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)

  useEffect(() => setOpen(false), [path])
  useEffect(() => {
    if (!open) return
    const close = (e: Event) => {
      if (menu.current?.contains(e.target as Node) || btn.current?.contains(e.target as Node)) return
      setOpen(false)
    }
    const hide = () => setOpen(false)
    document.addEventListener('pointerdown', close)
    window.addEventListener('scroll', hide, { passive: true })
    window.addEventListener('resize', hide)
    return () => {
      document.removeEventListener('pointerdown', close)
      window.removeEventListener('scroll', hide)
      window.removeEventListener('resize', hide)
    }
  }, [open])

  function toggle() {
    const r = btn.current?.getBoundingClientRect()
    if (r) setPos({ top: r.bottom + 8, left: Math.max(8, Math.min(r.left, window.innerWidth - 232)) })
    setOpen(!open)
  }

  return (
    <nav aria-label="Main" className="border-b border-slate-200 bg-white">
      <ul className="no-scrollbar mx-auto flex max-w-7xl gap-1 overflow-x-auto px-3 pb-2.5 pt-1 sm:gap-1.5 sm:px-4">
        {ITEMS.map((i) => (
          <li key={i.label}>
            <Link href={i.href} className={`${pill} ${i.match(path) ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-brand-50'}`}>{i.label}</Link>
          </li>
        ))}
        <li>
          <button ref={btn} type="button" onClick={toggle} aria-expanded={open} className={`${pill} flex items-center gap-1 bg-slate-100 text-slate-700 hover:bg-brand-50`}>
            More <ChevronDown size={15} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
        </li>
      </ul>
      <AnimatePresence>
        {open && (
          <motion.div
            ref={menu}
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.15 }}
            style={{ top: pos.top, left: pos.left }}
            className="fixed z-50 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl"
          >
            {MORE.map((m) => (
              <Link key={m.href} href={m.href} className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-slate-700 hover:bg-brand-50">{m.label}</Link>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </nav>
  )
}
