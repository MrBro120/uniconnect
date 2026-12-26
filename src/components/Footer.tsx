import Link from 'next/link'
import Logo from './Logo'

export default function Footer() {
  return (
    <footer className="mt-10 bg-brand-900 text-slate-200">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-5 sm:flex-row sm:items-center sm:justify-between">
        <Logo tagline={false} light />
        <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
          <Link href="/" className="hover:text-gold-400">Home</Link>
          <Link href="/help" className="hover:text-gold-400">Help</Link>
          <Link href="/report" className="hover:text-gold-400">Report an issue</Link>
          <Link href="/terms" className="hover:text-gold-400">Terms</Link>
        </nav>
      </div>
      <p className="border-t border-white/10 px-4 py-2.5 text-center text-xs text-slate-400">© {new Date().getFullYear()} UniConnect · Meet in public campus places and inspect items before paying.</p>
    </footer>
  )
}
