import Link from 'next/link'
import { GraduationCap } from 'lucide-react'

export default function Footer() {
  return (
    <footer className="mt-16 bg-brand-900 text-slate-200">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <div className="flex items-center gap-2 text-white">
            <GraduationCap className="text-gold-500" size={28} />
            <span className="text-xl font-extrabold">UniConnect</span>
          </div>
          <p className="mt-2 text-sm text-slate-300">Connect • Trade • Grow</p>
        </div>
        <div>
          <h3 className="font-semibold text-white">Quick links</h3>
          <ul className="mt-3 space-y-2 text-sm">
            <li><Link href="/" className="hover:text-gold-400">Home</Link></li>
            <li><Link href="/marketplace" className="hover:text-gold-400">Marketplace</Link></li>
            <li><Link href="/community" className="hover:text-gold-400">Community</Link></li>
          </ul>
        </div>
        <div>
          <h3 className="font-semibold text-white">Support</h3>
          <ul className="mt-3 space-y-2 text-sm">
            <li><Link href="/help" className="hover:text-gold-400">Help</Link></li>
            <li><Link href="/report" className="hover:text-gold-400">Report an issue</Link></li>
            <li><Link href="/terms" className="hover:text-gold-400">Terms of service</Link></li>
          </ul>
        </div>
        <div>
          <h3 className="font-semibold text-white">Stay safe</h3>
          <p className="mt-3 text-sm text-slate-300">Meet in public campus places and inspect items before paying.</p>
        </div>
      </div>
      <div className="border-t border-white/10 py-4 text-center text-sm text-slate-300">
        © {new Date().getFullYear()} UniConnect. Built for our university community.
      </div>
    </footer>
  )
}
