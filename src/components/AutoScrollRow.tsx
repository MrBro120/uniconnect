'use client'

import { useEffect, useRef, useState } from 'react'

// A row of cards that glides sideways by itself, loops forever, pauses while someone
// touches or hovers it, and stands still for people who asked for less motion.
export default function AutoScrollRow({ children, speed = 38, className = '' }: { children: React.ReactNode; speed?: number; className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const first = useRef<HTMLDivElement>(null)
  const [loop, setLoop] = useState(false)

  useEffect(() => {
    const el = box.current
    const one = first.current
    if (!el || !one) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const overflowing = one.scrollWidth > el.clientWidth + 4
    setLoop(overflowing && !reduce)
    if (!overflowing || reduce) return

    let raf = 0
    let last = performance.now()
    let pos = el.scrollLeft
    let paused = false
    let resume: ReturnType<typeof setTimeout> | undefined

    const hold = () => {
      paused = true
      clearTimeout(resume)
    }
    const release = (ms: number) => {
      clearTimeout(resume)
      resume = setTimeout(() => {
        pos = el.scrollLeft
        paused = false
      }, ms)
    }
    const onEnter = () => hold()
    const onLeave = () => release(600)
    const onTouch = () => hold()
    const onTouchEnd = () => release(2500)

    const step = (now: number) => {
      const dt = Math.min(now - last, 100) / 1000
      last = now
      if (!paused && !document.hidden) {
        const width = one.scrollWidth
        pos += speed * dt
        if (pos >= width) pos -= width
        el.scrollLeft = pos
      }
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)

    el.addEventListener('mouseenter', onEnter)
    el.addEventListener('mouseleave', onLeave)
    el.addEventListener('touchstart', onTouch, { passive: true })
    el.addEventListener('touchend', onTouchEnd)
    el.addEventListener('focusin', onEnter)
    el.addEventListener('focusout', onLeave)
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(resume)
      el.removeEventListener('mouseenter', onEnter)
      el.removeEventListener('mouseleave', onLeave)
      el.removeEventListener('touchstart', onTouch)
      el.removeEventListener('touchend', onTouchEnd)
      el.removeEventListener('focusin', onEnter)
      el.removeEventListener('focusout', onLeave)
    }
  }, [speed, children])

  return (
    <div ref={box} className={`no-scrollbar flex overflow-x-auto ${className}`}>
      <div ref={first} className="flex shrink-0 gap-2.5 pr-2.5 sm:gap-3 sm:pr-3">{children}</div>
      {loop && <div className="flex shrink-0 gap-2.5 pr-2.5 sm:gap-3 sm:pr-3" aria-hidden="true" inert>{children}</div>}
    </div>
  )
}
