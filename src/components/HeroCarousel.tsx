'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, Banknote, ShoppingBag, Wrench } from 'lucide-react'

const SLIDES = [
  { title: 'Your University', accent: 'Marketplace', text: 'Buy. Sell. Get it done.', cta: 'Explore Now', href: '/marketplace', icon: ShoppingBag },
  { title: 'Got something to', accent: 'sell?', text: 'List it free in a few minutes.', cta: 'Start Selling', href: '/sell', icon: Banknote },
  { title: 'Earn while you', accent: 'study', text: 'Find gigs, jobs and student services.', cta: 'See Opportunities', href: '/gigs', icon: Wrench },
]

export default function HeroCarousel() {
  const [i, setI] = useState(0)
  const [paused, setPaused] = useState(false)
  const reduce = useReducedMotion()

  useEffect(() => {
    if (paused || reduce) return
    const id = setInterval(() => setI((x) => (x + 1) % SLIDES.length), 5500)
    return () => clearInterval(id)
  }, [paused, reduce])

  const s = SLIDES[i]
  const Icon = s.icon
  return (
    <section
      aria-roledescription="carousel"
      aria-label="Promotions"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="relative h-[11.5rem] overflow-hidden rounded-2xl bg-gradient-to-br from-brand-900 via-brand-900 to-brand-600 text-white sm:h-60"
    >
      <div className="pointer-events-none absolute -right-10 -top-10 h-56 w-56 rounded-full bg-white/5 sm:h-80 sm:w-80" />
      <div className="pointer-events-none absolute -bottom-16 right-24 h-40 w-40 rounded-full bg-gold-500/15" />
      <AnimatePresence mode="wait">
        <motion.div
          key={i}
          initial={reduce ? false : { opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={reduce ? undefined : { opacity: 0, x: -24 }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
          className="absolute inset-0 flex items-center justify-between gap-3 px-5 pb-6 sm:px-10 sm:pb-4"
        >
          <div className="min-w-0">
            <h2 className="text-2xl font-extrabold leading-tight sm:text-5xl">
              {s.title} <span className="text-gold-500">{s.accent}</span>
            </h2>
            <p className="mt-1 text-sm text-slate-200 sm:mt-2 sm:text-xl">{s.text}</p>
            <Link href={s.href} className="mt-3 inline-flex min-h-[40px] items-center gap-2 rounded-full bg-gold-500 px-5 text-sm font-bold text-brand-900 transition hover:bg-gold-400 active:scale-95 sm:mt-5">
              {s.cta} <ArrowRight size={16} />
            </Link>
          </div>
          <div className="hidden h-28 w-28 shrink-0 items-center justify-center rounded-3xl bg-white/10 sm:flex sm:h-40 sm:w-40">
            <Icon size={64} className="text-gold-500" />
          </div>
        </motion.div>
      </AnimatePresence>
      <div className="absolute bottom-3 left-5 flex gap-1.5 sm:bottom-4 sm:left-10">
        {SLIDES.map((_, n) => (
          <button key={n} type="button" aria-label={`Show slide ${n + 1}`} onClick={() => setI(n)} className={`h-1.5 rounded-full transition-all ${n === i ? 'w-6 bg-gold-500' : 'w-1.5 bg-white/50'}`} />
        ))}
      </div>
    </section>
  )
}
