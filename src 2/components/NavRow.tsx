'use client'

import { Suspense } from 'react'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'

const ITEMS = [
  { href: '/', label: 'Home', match: (p: string) => p === '/' },
  { href: '/gigs', label: 'Gigs & Jobs', match: (p: string, t: string) => p === '/gigs' && !t },
  { href: '/gigs?type=gig', label: 'Gigs', match: (p: string, t: string) => p === '/gigs' && t === 'gig' },
  { href: '/gigs?type=part_time', label: 'Part time', match: (p: string, t: string) => p === '/gigs' && t === 'part_time' },
  { href: '/gigs?type=internship', label: 'Internship', match: (p: string, t: string) => p === '/gigs' && t === 'internship' },
  { href: '/gigs?type=full_time', label: 'Full time', match: (p: string, t: string) => p === '/gigs' && t === 'full_time' },
  { href: '/gigs?type=contract', label: 'Contract', match: (p: string, t: string) => p === '/gigs' && t === 'contract' },
  { href: '/services', label: 'Services', match: (p: string) => p.startsWith('/services') },
  { href: '/lost-found', label: 'Lost & Found', match: (p: string) => p.startsWith('/lost-found') },
]

function Row({ path, type }: { path: string; type: string }) {
  return (
    <nav aria-label="Main" className="mx-auto max-w-7xl">
      <ul className="no-scrollbar flex gap-1.5 overflow-x-auto px-3 pb-2 sm:px-4">
        <li className="sm:hidden">
          <Link href="/sell" className="block whitespace-nowrap rounded-full bg-gold-500 px-4 py-2 text-sm font-bold text-brand-900">Sell</Link>
        </li>
        {ITEMS.map((i) => (
          <li key={i.label}>
            <Link href={i.href} className={`block whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-semibold ${i.match(path, type) ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-brand-50'}`}>
              {i.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

function WithParams() {
  const path = usePathname()
  const type = useSearchParams().get('type') ?? ''
  return <Row path={path} type={type} />
}

export default function NavRow() {
  return (
    <Suspense fallback={<Row path="" type="" />}>
      <WithParams />
    </Suspense>
  )
}
