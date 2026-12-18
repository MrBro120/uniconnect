'use client'

import { useState } from 'react'
import Link from 'next/link'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronDown, Megaphone, Search, Wrench, Zap } from 'lucide-react'

const CATEGORY_TILES = [
  { href: '/gigs', label: 'Gigs & Jobs', icon: Zap, tint: 'bg-violet-50 text-violet-600' },
  { href: '/services', label: 'Services', icon: Wrench, tint: 'bg-emerald-50 text-emerald-600' },
  { href: '/lost-found', label: 'Lost & Found', icon: Search, tint: 'bg-rose-50 text-rose-600' },
  { href: '/announcements', label: 'Announcements', icon: Megaphone, tint: 'bg-indigo-50 text-indigo-600' },
]

export default function CategoryMenu() {
  const [open, setOpen] = useState(false)
  return (
    <div className="rounded-2xl bg-white shadow-sm">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex min-h-[48px] w-full items-center justify-between px-4">
        <span className="flex items-center gap-2 font-extrabold"><span className="h-6 w-1.5 rounded bg-gold-500" />Browse Categories</span>
        <ChevronDown size={20} className={`text-brand-600 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25 }} className="overflow-hidden">
            <div className="grid grid-cols-4 gap-1 px-2 pb-3">
              {CATEGORY_TILES.map(({ href, label, icon: Icon, tint }) => (
                <Link key={label} href={href} className="flex min-w-0 flex-col items-center gap-1.5 rounded-xl p-1 text-center text-[11px] font-semibold hover:bg-slate-50 sm:text-sm">
                  <span className={`flex h-12 w-12 items-center justify-center rounded-2xl ${tint}`}><Icon size={23} /></span>
                  {label}
                </Link>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
