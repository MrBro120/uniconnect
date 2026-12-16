import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createDownloadUrl } from '@/lib/r2'
import { rateLimit } from '@/lib/rateLimit'

// Résumés are private. Only the applicant, the job poster or staff get a 60-second download link.
export async function GET(_request: Request, { params }: { params: Promise<{ applicationId: string }> }) {
  const { applicationId } = await params
  if (!z.string().uuid().safeParse(applicationId).success) return NextResponse.json({ error: 'Bad id.' }, { status: 400 })

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Please log in first.' }, { status: 401 })
  if (!rateLimit(`resume:${user.id}`, 30, 60_000)) return NextResponse.json({ error: 'Too many requests.' }, { status: 429 })

  const admin = createAdminClient()
  const { data: app } = await admin
    .from('job_applications')
    .select('applicant_id, resume_asset_id, job:jobs(poster_id)')
    .eq('id', applicationId)
    .maybeSingle()
  if (!app || !app.resume_asset_id) return NextResponse.json({ error: 'Not found.' }, { status: 404 })

  const posterId = (app.job as unknown as { poster_id: string } | null)?.poster_id
  let allowed = app.applicant_id === user.id || posterId === user.id
  if (!allowed) {
    const { data: me } = await admin.from('profiles').select('role').eq('id', user.id).maybeSingle()
    allowed = !!me && ['admin', 'moderator'].includes(me.role)
  }
  if (!allowed) return NextResponse.json({ error: 'Not allowed.' }, { status: 403 })

  const { data: asset } = await admin.from('storage_assets').select('object_key, file_name').eq('id', app.resume_asset_id).maybeSingle()
  if (!asset) return NextResponse.json({ error: 'Not found.' }, { status: 404 })

  const url = await createDownloadUrl(asset.object_key, asset.file_name)
  return NextResponse.redirect(url, 302)
}
