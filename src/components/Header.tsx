import Link from 'next/link'
import { GraduationCap, Search, ShoppingCart, Tag } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import NotificationBell from './NotificationBell'
import AvatarMenu from './AvatarMenu'
import NavRow from './NavRow'
import { getViewer } from '@/lib/supabase/viewer'

function SearchBox({ className = '' }: { className?: string }) {
  return (
    <form action="/search" role="search" className={`flex min-w-0 items-center gap-2 rounded-full border border-slate-300 bg-slate-50 px-3 sm:px-4 transition focus-within:border-brand-500 focus-within:bg-white ${className}`}>
      <Search size={18} className="hidden shrink-0 text-slate-400 sm:block" />
      <label htmlFor={`q-${className.length}`} className="sr-only">Search products, gigs, services</label>
      <input id={`q-${className.length}`} name="q" type="search" placeholder="Search products, gigs, services..." className="min-h-[44px] min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-slate-400" />
    </form>
  )
}

const sellBtn = 'inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-full bg-gold-500 px-4 sm:px-5 text-sm font-extrabold text-brand-900 transition hover:bg-gold-400 active:scale-95'

export default async function Header() {
  const supabase = await createClient()
  const user = await getViewer(supabase)

  let name = ''
  let role = 'student'
  let unread = 0
  let cartCount = 0
  if (user) {
    const [{ data: profile }, { count }, { count: cc }] = await Promise.all([
      supabase.from('profiles').select('full_name,role').eq('id', user.id).maybeSingle(),
      supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', user.id).eq('is_read', false),
      supabase.from('cart_items').select('id', { count: 'exact', head: true }).eq('user_id', user.id),
    ])
    name = profile?.full_name || user.email || ''
    role = profile?.role || 'student'
    unread = count ?? 0
    cartCount = cc ?? 0
  }
  const initial = (name || '?').charAt(0).toUpperCase()
  const isStaff = role === 'admin' || role === 'moderator'

  return (
    <>
      <header className="border-b border-slate-100 bg-white md:sticky md:top-0 md:z-40 md:border-b-0 md:shadow-sm">
        <div className="mx-auto max-w-7xl px-3 sm:px-4">
          <div className="flex items-center gap-3 py-2 md:py-3">
            <Link href="/" className="flex shrink-0 items-center gap-2" aria-label="UniConnect home">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white">
                <GraduationCap size={22} />
              </span>
              <span className="leading-none">
                <span className="block text-xl font-extrabold tracking-tight text-brand-900">UniConnect</span>
                <span className="mt-0.5 block text-[10px] font-medium text-slate-500">Connect • Trade • Grow</span>
              </span>
            </Link>

            <SearchBox className="mx-4 hidden max-w-2xl flex-1 md:flex" />
            <Link href="/sell" className={`${sellBtn} hidden md:inline-flex`}><Tag size={16} />Sell</Link>

            <div className="ml-auto flex items-center gap-1 md:ml-0">
              {user ? (
                <>
                  <Link href="/cart" aria-label={`Cart${cartCount ? `, ${cartCount} items` : ''}`} className="relative flex h-11 w-11 items-center justify-center rounded-full hover:bg-slate-100">
                    <ShoppingCart size={22} />
                    {cartCount > 0 && <span className="absolute right-1 top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-gold-500 px-1 text-[11px] font-bold text-brand-900">{cartCount}</span>}
                  </Link>
                  <NotificationBell userId={user.id} initialCount={unread} />
                  <AvatarMenu initial={initial} name={name} isStaff={isStaff} />
                </>
              ) : (
                <>
                  <Link href="/login" className="whitespace-nowrap rounded-full px-3 py-2.5 text-sm font-semibold hover:bg-slate-100">Log in</Link>
                  <Link href="/signup" className="whitespace-nowrap rounded-full bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700 active:scale-95">Sign up</Link>
                </>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 pb-2 md:hidden">
            <SearchBox className="flex-1" />
            <Link href="/sell" className={sellBtn}><Tag size={16} />Sell</Link>
          </div>
        </div>
      </header>
      <NavRow />
    </>
  )
}
