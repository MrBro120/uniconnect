import Link from 'next/link'

// UniConnect logo: the real mark plus the two-colour wordmark.
export function LogoMark({ size = 40, className = '' }: { size?: number; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/logo-mark.png" alt="" width={size} height={size} className={className} style={{ width: size, height: size }} />
}

export default function Logo({ tagline = true, light = false }: { tagline?: boolean; light?: boolean }) {
  return (
    <Link href="/" className="flex shrink-0 items-center gap-2" aria-label="UniConnect home">
      <LogoMark size={40} />
      <span className="leading-none">
        <span className="block text-xl font-extrabold tracking-tight"><span className={light ? 'text-white' : 'text-brand-900'}>Uni</span><span className="text-gold-500">Connect</span></span>
        {tagline && <span className={`mt-0.5 block text-[10px] font-medium ${light ? 'text-slate-300' : 'text-slate-500'}`}>Connect • Trade • Grow</span>}
      </span>
    </Link>
  )
}
