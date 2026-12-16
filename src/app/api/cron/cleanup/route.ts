import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { deleteObject } from '@/lib/r2'

// Runs once a day (see vercel.json). Removes uploads that were never completed or never attached to anything.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const admin = createAdminClient()
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()

  const [{ data: unfinished }, { data: unattached }] = await Promise.all([
    admin.from('storage_assets').select('id, object_key, visibility').in('status', ['pending', 'deleted']).lt('created_at', cutoff).limit(200),
    admin.from('storage_assets').select('id, object_key, visibility').eq('status', 'ready').is('related_id', null).lt('created_at', cutoff).limit(200),
  ])

  let removed = 0
  for (const asset of [...(unfinished ?? []), ...(unattached ?? [])]) {
    await deleteObject(asset.object_key, asset.visibility === 'private')
    await admin.from('storage_assets').delete().eq('id', asset.id)
    removed += 1
  }

  return NextResponse.json({ removed })
}
