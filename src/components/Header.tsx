import Link from 'next/link'
import { Briefcase, GraduationCap, Heart, Home, MessageCircle, Search, ShoppingBag, Users, Wrench, Zap, Calendar, Shield } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import NotificationBell from './NotificationBell'

const NAV = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/marketplace', label: 'Marketplace', icon: ShoppingBag },
  { href: '/gigs', label: 'Gigs', icon: Zap },
  { href: '/services', label: 'Services', icon: Wrench },
  { href: '/jobs', label: 'Jobs', icon: Briefcase },
  { href: '/community', label: 'Community', icon: Users },
  { href: '/events', label: 'Events', icon: Calendar },
  { href: '/lost-found', label: 'Lost & Found', icon: Search },
]

export default async function Header() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  let name = ''
  let role = 'student'
  let unread = 0
  if (user) {
    const [{ data: profile }, { count }] = await Promise.all([
      supabase.from('profiles').select('full_name,role').eq('id', user.id).maybeSingle(),
      supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', user.id).eq('is_read', false),
    ])
    name = profile?.full_name || user.email || ''
    role = profile?.role || 'student'
    unread = count ?? 0
  }
  const initial = (name || '?').charAt(0).toUpperCase()
  const isStaff = role === 'admin' || role === 'moderator'

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3">
        <Link href="/" className="flex items-center gap-2">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white">
            <GraduationCap size={22} />
          </span>
          <span className="leading-tight">
            <span className="block text-xl font-extrabold tracking-tight text-brand-900">UniConnect</span>
            <span className="block text-[11px] font-medium text-slate-500">Connect • Trade • Grow</span>
          </span>
        </Link>

        <nav className="ml-4 hidden flex-1 items-center gap-0.5 xl:flex" aria-label="Main">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className="flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium text-slate-700 hover:bg-brand-50 hover:text-brand-700">
              <Icon size={15} />
              {label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1.5">
          {user ? (
            <>
              {isStaff && (
                <Link href="/admin" aria-label="Admin dashboard" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-slate-100">
                  <Shield size={20} />
                </Link>
              )}
              <Link href="/saved" aria-label="Saved listings" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-slate-100">
                <Heart size={20} />
              </Link>
              <Link href="/messages" aria-label="Messages" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-slate-100">
                <MessageCircle size={20} />
              </Link>
              <NotificationBell userId={user.id} initialCount={unread} />
              <Link href="/sell" className="hidden rounded-full bg-gold-500 px-4 py-2.5 text-sm font-bold text-brand-900 hover:bg-gold-400 sm:block">
                Sell
              </Link>
              <Link href="/dashboard" aria-label="My dashboard" className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">
                {initial}
              </Link>
            </>
          ) : (
            <>
              <Link href="/login" className="rounded-full px-4 py-2.5 text-sm font-semibold hover:bg-slate-100">
                Log in
              </Link>
              <Link href="/signup" className="rounded-full bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700">
                Sign up
              </Link>
            </>
          )}
        </div>
      </div>

      <nav className="no-scrollbar flex gap-1 overflow-x-auto border-t border-slate-100 px-3 py-2 xl:hidden" aria-label="Main mobile">
        {NAV.map(({ href, label }) => (
          <Link key={href} href={href} className="whitespace-nowrap rounded-full px-3 py-2 text-sm font-medium text-slate-700 hover:bg-brand-50">
            {label}
          </Link>
        ))}
      </nav>
    </header>
  )
}
