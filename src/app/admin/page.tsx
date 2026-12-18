import Link from 'next/link'
import { redirect } from 'next/navigation'
import { requireUser } from '@/lib/auth'
import { timeAgo } from '@/lib/format'
import { AnnouncementForm, ReportActions, UniversityForm, VerifyToggle } from '@/components/AdminParts'
import FlashSaleAdmin, { type FlashCampaign, type FlashProduct } from '@/components/FlashSaleAdmin'

const LINK_FOR: Record<string, string> = { product: '/marketplace', service: '/services', gig: '/gigs', job: '/jobs', post: '/community', user: '/u' }

export default async function AdminPage() {
  const { supabase, user, profile } = await requireUser('/admin')
  // Server-side guard. The database rules ALSO block non-staff from every action below.
  if (!profile || !['admin', 'moderator'].includes(profile.role)) redirect('/')

  const count = (table: string) => supabase.from(table).select('id', { count: 'exact', head: true })
  const [users, products, gigs, jobs, openReports, reportRows, userRows, unis] = await Promise.all([
    count('profiles'),
    count('products'),
    count('gigs'),
    count('jobs'),
    supabase.from('reports').select('id', { count: 'exact', head: true }).eq('status', 'open'),
    supabase.from('reports').select('id,target_type,target_id,reason,details,created_at,reporter:profiles(full_name)').eq('status', 'open').order('created_at', { ascending: false }).limit(30),
    supabase.from('profiles').select('id,full_name,is_verified,role,created_at').order('created_at', { ascending: false }).limit(20),
    supabase.from('universities').select('id,name').order('name'),
  ])

  const isAdmin = profile.role === 'admin'
  const [flashRes, flashProducts] = isAdmin
    ? await Promise.all([
        supabase.from('flash_sales').select('id,sale_price,starts_at,ends_at,is_active,product:products(title,price,currency)').order('created_at', { ascending: false }).limit(30),
        supabase.from('products').select('id,title,price,currency').eq('status', 'active').order('created_at', { ascending: false }).limit(200),
      ])
    : [null, null]

  const reports = (reportRows.data ?? []) as unknown as { id: string; target_type: string; target_id: string; reason: string; details: string | null; created_at: string; reporter: { full_name: string | null } | null }[]

  const stats = [
    { label: 'Users', value: users.count ?? 0 },
    { label: 'Products', value: products.count ?? 0 },
    { label: 'Gigs', value: gigs.count ?? 0 },
    { label: 'Jobs', value: jobs.count ?? 0 },
    { label: 'Open reports', value: openReports.count ?? 0 },
  ]

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-3xl font-extrabold">Admin dashboard</h1>
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {stats.map((s) => (
          <div key={s.label} className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-2xl font-extrabold">{s.value}</p>
            <p className="text-sm text-slate-500">{s.label}</p>
          </div>
        ))}
      </div>

      <section className="mt-8">
        <h2 className="text-xl font-extrabold">Reports to review</h2>
        {reports.length ? (
          <ul className="mt-3 space-y-3">
            {reports.map((r) => (
              <li key={r.id} className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="font-semibold">{r.reason} <span className="text-sm font-normal text-slate-500">• {r.target_type} • by {r.reporter?.full_name || 'Student'} • {timeAgo(r.created_at)}</span></p>
                {r.details && <p className="mt-1 text-sm text-slate-700">{r.details}</p>}
                <p className="mt-1 text-sm"><Link href={`${LINK_FOR[r.target_type] ?? ''}/${r.target_id}`} className="font-semibold text-brand-600">Open the reported item</Link></p>
                <div className="mt-3"><ReportActions id={r.id} targetType={r.target_type} targetId={r.target_id} /></div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-slate-500">No open reports. 🎉</p>
        )}
      </section>

      {isAdmin && (
        <FlashSaleAdmin
          userId={user.id}
          products={(flashProducts?.data ?? []) as unknown as FlashProduct[]}
          campaigns={(flashRes?.data ?? []) as unknown as FlashCampaign[]}
          tableMissing={!!flashRes?.error}
        />
      )}

      <div className="mt-8 grid gap-6 md:grid-cols-2">
        <AnnouncementForm userId={user.id} universities={unis.data ?? []} />
        <UniversityForm />
      </div>

      <section className="mt-8">
        <h2 className="text-xl font-extrabold">Newest users</h2>
        <ul className="mt-3 space-y-2">
          {(userRows.data ?? []).map((u) => (
            <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white p-4">
              <Link href={`/u/${u.id}`} className="font-semibold hover:text-brand-600">{u.full_name || 'Unnamed'} <span className="text-sm font-normal text-slate-500">• {u.role} • {timeAgo(u.created_at)}</span></Link>
              <VerifyToggle userId={u.id} verified={u.is_verified} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
