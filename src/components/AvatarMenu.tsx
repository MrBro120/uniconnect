'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { AnimatePresence, motion } from 'framer-motion'
import { Bike, ChevronDown, Heart, Zap, Package, Store, LayoutDashboard, LogOut, MessageCircle, Settings, Shield } from 'lucide-react'

export default function AvatarMenu({ initial, name, isStaff }: { initial: string; name: string; isStaff: boolean }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const path = usePathname()

  useEffect(() => setOpen(false), [path])
  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [])

  const item = 'flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-slate-700 hover:bg-brand-50'
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Account menu" className="flex items-center gap-1 rounded-full py-0.5 pl-0.5 pr-1.5 hover:bg-slate-100">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">{initial}</span>
        <ChevronDown size={16} className={`text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 top-full z-50 mt-2 w-60 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl"
          >
            <p className="truncate px-3 py-2 text-sm font-bold text-brand-900">{name}</p>
            <Link href="/dashboard" className={item}><LayoutDashboard size={17} className="text-brand-600" />My dashboard</Link>
            <Link href="/orders" className={item}><Package size={17} className="text-brand-600" />My orders</Link>
            <Link href="/seller/orders" className={item}><Store size={17} className="text-brand-600" />Seller orders</Link>
            <Link href="/seller/flash" className={item}><Zap size={17} className="text-brand-600" />My Flash Sales</Link>
            <Link href="/rider" className={item}><Bike size={17} className="text-brand-600" />Rider dashboard</Link>
            <Link href="/saved" className={item}><Heart size={17} className="text-brand-600" />Saved items</Link>
            <Link href="/messages" className={item}><MessageCircle size={17} className="text-brand-600" />Messages</Link>
            <Link href="/settings" className={item}><Settings size={17} className="text-brand-600" />Settings</Link>
            {isStaff && <Link href="/admin" className={item}><Shield size={17} className="text-brand-600" />Admin dashboard</Link>}
            <form action="/auth/signout" method="post" className="mt-1 border-t border-slate-100 pt-1">
              <button className={`${item} text-red-600 hover:bg-red-50`}><LogOut size={17} />Log out</button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
