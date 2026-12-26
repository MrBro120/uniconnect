import Link from 'next/link'
import { redirect } from 'next/navigation'
import { requireUser } from '@/lib/auth'
import { can, getStaff } from '@/lib/staff'
import { timeAgo } from '@/lib/format'
import { AnnouncementForm, ReportActions, UniversityForm, VerifyToggle } from '@/components/AdminParts'
import { ClearPenaltyButton, PenaltySettings } from '@/components/OrderActions'
import StatusBadge from '@/components/StatusBadge'
import { formatPrice } from '@/lib/format'
import FlashSaleAdmin, { TopSellingAdmin, type FlashCampaign, type FlashSellerRow, type TopPin, type TopProduct } from '@/components/FlashSaleAdmin'

const LINK_FOR: Record<string, string> = { product: '/marketplace', service: '/services', gig: '/gigs', job: '/jobs', post: '/community', user: '/u' }

export default async function AdminPage() {
  const { supabase, user, profile } = await requireUser('/ceo')
  // Server-side guard. The database rules ALSO block non-staff from every action below.
  if (!profile || !['admin', 'moderator'].includes(profile.role)) redirect('/')

  const staff = await getStaff(supabase, user.id)
  const canMod = can(staff, 'moderation'), canRiders = can(staff, 'riders'), canPay = can(staff, 'payments'), canMkt = can(staff, 'marketing'), canSet = can(staff, 'settings')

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

  const isAdmin = profile.role === 'admin' && (canRiders || canPay || canMkt || canSet)
  const [flashRes, flashProducts, sellersRes, pinsRes] = canMkt
    ? await Promise.all([
        supabase.from('flash_sales').select('id,sale_price,starts_at,ends_at,is_active,product:products(title,price,currency)').order('created_at', { ascending: false }).limit(30),
        supabase.from('products').select('id,title,price,currency').eq('status', 'active').order('created_at', { ascending: false }).limit(200),
        supabase.from('flash_sellers').select('seller_id,status').in('status', ['pending', 'approved']).order('requested_at', { ascending: false }).limit(100),
        supabase.from('top_selling_pins').select('product_id,position,product:products(title)').order('position'),
      ])
    : [null, null, null, null]
  // flash_sellers points at auth.users, so names and phones are fetched separately
  const sellerIds = ((sellersRes?.data ?? []) as { seller_id: string }[]).map((r) => r.seller_id)
  const sellerProfiles = sellerIds.length ? (await supabase.from('profiles').select('id,full_name,phone').in('id', sellerIds)).data ?? [] : []
  const profileById = new Map((sellerProfiles as { id: string; full_name: string | null; phone: string | null }[]).map((p) => [p.id, p]))
  const sellerRows: FlashSellerRow[] = ((sellersRes?.data ?? []) as { seller_id: string; status: string }[]).map((r) => ({ id: r.seller_id, full_name: profileById.get(r.seller_id)?.full_name ?? null, phone: profileById.get(r.seller_id)?.phone ?? null, flash_status: r.status }))
  const pinRows: TopPin[] = ((pinsRes?.data ?? []) as unknown as { product_id: string; position: number; product: { title: string } | null }[]).map((p) => ({ product_id: p.product_id, position: p.position, title: p.product?.title ?? 'Item' }))

  const [ordersRes, statsRes, settingsRes, violationsRes] = isAdmin
    ? await Promise.all([
        supabase.from('orders').select('id,reference,status,total,currency,created_at').order('created_at', { ascending: false }).limit(20),
        supabase.from('seller_stats').select('seller_id,stock_rejections,warnings,restricted_until,seller:profiles(full_name)').gt('stock_rejections', 0).order('stock_rejections', { ascending: false }).limit(30),
        supabase.from('platform_settings').select('key,value,description').order('key'),
        supabase.from('contact_violations').select('id,user_id,created_at,user:profiles(full_name)').order('created_at', { ascending: false }).limit(20),
      ])
    : [null, null, null, null]
  const orderRows = (ordersRes?.data ?? []) as unknown as { id: string; reference: string; status: string; total: number; currency: string; created_at: string }[]
  const statRows = (statsRes?.data ?? []) as unknown as { seller_id: string; stock_rejections: number; warnings: number; restricted_until: string | null; seller: { full_name: string | null } | null }[]
  const violationRows = (violationsRes?.data ?? []) as unknown as { id: string; user_id: string; created_at: string; user: { full_name: string | null } | null }[]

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
      <h1 className="text-3xl font-extrabold">{staff.isCeo ? 'CEO dashboard' : 'Staff dashboard'}</h1>
      {!staff.isCeo && <p className="mt-1 text-sm text-slate-600">{staff.title ? `${staff.title} · ` : ''}You can see the areas the CEO gave you access to.</p>}
      {profile.role === 'admin' && !staff.perms.length && <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Your account has no permissions yet. Ask the CEO to set them.</p>}
      {staff.isCeo && <div className="mt-3"><Link href="/ceo/team" className="inline-block rounded-xl border border-brand-600 px-4 py-2 text-sm font-bold text-brand-700">Team and permissions</Link></div>}
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {stats.map((s) => (
          <div key={s.label} className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-2xl font-extrabold">{s.value}</p>
            <p className="text-sm text-slate-500">{s.label}</p>
          </div>
        ))}
      </div>

      {canMod && <section className="mt-8">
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
      </section>}

      {canMkt && (
        <FlashSaleAdmin
          campaigns={(flashRes?.data ?? []) as unknown as FlashCampaign[]}
          requests={sellerRows.filter((r) => r.flash_status === 'pending')}
          approved={sellerRows.filter((r) => r.flash_status === 'approved')}
          tableMissing={!!flashRes?.error}
          sellersMissing={!!sellersRes?.error}
        />
      )}
      {canMkt && <TopSellingAdmin products={(flashProducts?.data ?? []) as unknown as TopProduct[]} pins={pinRows} missing={!!pinsRes?.error} />}

      {isAdmin && (
        <>
          <div className="mt-6 flex flex-wrap gap-3">
            {canRiders && <Link href="/ceo/riders" className="rounded-xl bg-brand-600 px-5 py-3 font-bold text-white">Riders and deliveries</Link>}
            {canPay && <Link href="/ceo/payments" className="rounded-xl bg-brand-600 px-5 py-3 font-bold text-white">Payments and settlements</Link>}
          </div>
          <section className="mt-8">
            <h2 className="text-xl font-extrabold">Orders</h2>
            {ordersRes?.error ? (
              <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Orders are not set up yet. Run supabase/phase1_orders.sql in the Supabase SQL Editor.</p>
            ) : orderRows.length ? (
              <ul className="mt-3 space-y-2">
                {orderRows.map((o) => (
                  <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white p-3">
                    <Link href={`/orders/${o.id}`} className="font-semibold hover:text-brand-600">{o.reference} <span className="text-sm font-normal text-slate-500">• {formatPrice(o.total, o.currency)} • {timeAgo(o.created_at)}</span></Link>
                    <StatusBadge status={o.status} />
                  </li>
                ))}
              </ul>
            ) : <p className="mt-3 text-slate-500">No orders yet.</p>}
          </section>

          {!ordersRes?.error && canSet && (
            <>
              <section className="mt-8">
                <h2 className="text-xl font-extrabold">Stock violations and seller penalties</h2>
                {statRows.length ? (
                  <ul className="mt-3 space-y-2">
                    {statRows.map((s) => (
                      <li key={s.seller_id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white p-3 text-sm">
                        <span><Link href={`/u/${s.seller_id}`} className="font-semibold hover:text-brand-600">{s.seller?.full_name || 'Seller'}</Link> • {s.stock_rejections} out-of-stock rejection(s) • {s.warnings} warning(s){s.restricted_until && new Date(s.restricted_until) > new Date() ? ' • restricted' : ''}</span>
                        <ClearPenaltyButton sellerId={s.seller_id} />
                      </li>
                    ))}
                  </ul>
                ) : <p className="mt-3 text-slate-500">No stock violations recorded.</p>}
                <h3 className="mt-6 font-bold">Penalty rules</h3>
                <div className="mt-2 rounded-2xl bg-white p-4"><PenaltySettings settings={(settingsRes?.data ?? []) as { key: string; value: number; description: string | null }[]} /></div>
              </section>

              <section className="mt-8">
                <h2 className="text-xl font-extrabold">Contact-sharing attempts blocked</h2>
                {violationRows.length ? (
                  <ul className="mt-3 space-y-2">
                    {violationRows.map((v) => (
                      <li key={v.id} className="rounded-xl bg-white p-3 text-sm"><Link href={`/u/${v.user_id}`} className="font-semibold hover:text-brand-600">{v.user?.full_name || 'User'}</Link> <span className="text-slate-500">• {timeAgo(v.created_at)}</span></li>
                    ))}
                  </ul>
                ) : <p className="mt-3 text-slate-500">None recorded.</p>}
              </section>
            </>
          )}
        </>
      )}

      {canMod && <div className="mt-8 grid gap-6 md:grid-cols-2">
        <AnnouncementForm userId={user.id} universities={unis.data ?? []} />
        <UniversityForm />
      </div>}

      {canMod && <section className="mt-8">
        <h2 className="text-xl font-extrabold">Newest users</h2>
        <ul className="mt-3 space-y-2">
          {(userRows.data ?? []).map((u) => (
            <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white p-4">
              <Link href={`/u/${u.id}`} className="font-semibold hover:text-brand-600">{u.full_name || 'Unnamed'} <span className="text-sm font-normal text-slate-500">• {u.role} • {timeAgo(u.created_at)}</span></Link>
              <VerifyToggle userId={u.id} verified={u.is_verified} />
            </li>
          ))}
        </ul>
      </section>}
    </div>
  )
}
