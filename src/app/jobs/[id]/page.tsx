import Link from 'next/link'
import { notFound } from 'next/navigation'
import { FileText } from 'lucide-react'
import { getViewer, isSaved } from '@/lib/auth'
import { JOB_TYPES } from '@/lib/constants'
import { timeAgo } from '@/lib/format'
import { ApplicationActions, ApplyJobForm, WithdrawButton } from '@/components/ApplicationParts'
import { MessageSellerButton, StatusButton } from '@/components/ListingActions'
import { ReportButton, SaveButton } from '@/components/SaveReport'

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const { supabase, user } = await getViewer()

  const { data } = await supabase.from('jobs').select('id,poster_id,title,company,location,job_type,description,apply_deadline,status,created_at').eq('id', id).maybeSingle()
  if (!data) notFound()
  const isOwner = user?.id === data.poster_id

  const { data: apps } = await supabase
    .from('job_applications')
    .select('id,applicant_id,cover_note,resume_asset_id,status,created_at,applicant:profiles(full_name)')
    .eq('job_id', id)
    .order('created_at', { ascending: false })
    .limit(50)
  const applications = (apps ?? []) as unknown as { id: string; applicant_id: string; cover_note: string | null; resume_asset_id: string | null; status: string; applicant: { full_name: string | null } | null }[]
  const mine = applications.find((a) => a.applicant_id === user?.id)
  const saved = await isSaved(supabase, user?.id, 'job', id)
  const typeLabel = JOB_TYPES.find((t) => t.value === data.job_type)?.label

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <Link href="/jobs" className="text-sm font-semibold text-brand-600">← All jobs</Link>
      <h1 className="mt-2 text-3xl font-extrabold">{data.title}</h1>
      <p className="mt-1 text-sm text-slate-500">
        {[data.company, data.location, typeLabel].filter(Boolean).join(' • ')} • {timeAgo(data.created_at)} • {data.status}
        {data.apply_deadline ? ` • apply by ${new Date(data.apply_deadline).toLocaleDateString()}` : ''}
      </p>
      {data.description && <p className="mt-4 whitespace-pre-wrap text-slate-700">{data.description}</p>}

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <SaveButton targetType="job" targetId={data.id} initialSaved={saved} loggedIn={!!user} />
        {!isOwner && <ReportButton targetType="job" targetId={data.id} loggedIn={!!user} />}
        {isOwner && data.status === 'open' && <StatusButton table="jobs" id={data.id} status="closed" label="Close job" />}
      </div>

      <div className="mt-8 space-y-4">
        {isOwner ? (
          <section>
            <h2 className="text-xl font-extrabold">Applications ({applications.length})</h2>
            {applications.length ? (
              <ul className="mt-3 space-y-3">
                {applications.map((a) => (
                  <li key={a.id} className="rounded-2xl border border-slate-200 bg-white p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link href={`/u/${a.applicant_id}`} className="font-semibold hover:text-brand-600">{a.applicant?.full_name || 'Student'}</Link>
                      <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold capitalize">{a.status}</span>
                    </div>
                    {a.cover_note && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{a.cover_note}</p>}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {a.resume_asset_id && (
                        <a href={`/api/resumes/${a.id}`} className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-semibold hover:bg-slate-50"><FileText size={16} />Download résumé</a>
                      )}
                      {(a.status === 'pending' || a.status === 'shortlisted') && (
                        <ApplicationActions table="job_applications" id={a.id} options={[{ status: 'shortlisted', label: 'Shortlist' }, { status: 'rejected', label: 'Reject' }]} />
                      )}
                      <div className="w-40"><MessageSellerButton sellerId={a.applicant_id} label="Message" /></div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-slate-500">No applications yet.</p>
            )}
          </section>
        ) : user ? (
          mine ? (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-5">
              <p>Your application: <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold capitalize">{mine.status}</span></p>
              {mine.status === 'pending' && <WithdrawButton table="job_applications" id={mine.id} />}
            </div>
          ) : data.status === 'open' ? (
            <ApplyJobForm jobId={data.id} userId={user.id} />
          ) : (
            <p className="text-slate-500">This job is closed.</p>
          )
        ) : (
          <Link href={`/login?next=/jobs/${data.id}`} className="block rounded-xl bg-brand-600 px-6 py-3.5 text-center font-bold text-white">Log in to apply</Link>
        )}
      </div>
    </div>
  )
}
