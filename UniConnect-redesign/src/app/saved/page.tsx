import Link from 'next/link'
import { requireUser } from '@/lib/auth'

const CONFIG = {
  product: { table: 'products', base: '/marketplace', label: 'Products' },
  service: { table: 'services', base: '/services', label: 'Services' },
  job: { table: 'jobs', base: '/jobs', label: 'Jobs' },
  gig: { table: 'gigs', base: '/gigs', label: 'Gigs' },
} as const

export default async function SavedPage() {
  const { supabase, user } = await requireUser('/saved')
  const { data: saved } = await supabase
    .from('saved_listings')
    .select('target_type,target_id')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(100)

  const groups = await Promise.all(
    (Object.keys(CONFIG) as (keyof typeof CONFIG)[]).map(async (type) => {
      const ids = (saved ?? []).filter((s) => s.target_type === type).map((s) => s.target_id)
      if (!ids.length) return { type, items: [] as { id: string; title: string }[] }
      const { data } = await supabase.from(CONFIG[type].table).select('id,title').in('id', ids)
      return { type, items: (data ?? []) as { id: string; title: string }[] }
    })
  )
  const total = groups.reduce((n, g) => n + g.items.length, 0)

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-3xl font-extrabold">Saved</h1>
      {total === 0 && <p className="mt-6 text-slate-500">You have not saved anything yet. Tap the heart on a listing.</p>}
      {groups.filter((g) => g.items.length).map((g) => (
        <section key={g.type} className="mt-6">
          <h2 className="font-extrabold">{CONFIG[g.type].label}</h2>
          <ul className="mt-2 space-y-2">
            {g.items.map((i) => (
              <li key={i.id}><Link href={`${CONFIG[g.type].base}/${i.id}`} className="block rounded-xl border border-slate-200 bg-white p-4 font-semibold hover:shadow">{i.title}</Link></li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
