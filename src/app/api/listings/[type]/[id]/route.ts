import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { deleteObject } from '@/lib/r2'

// Deletes a record AND its files in R2, so no orphaned files are left behind.
const MULTI = {
  product: { table: 'products', owner: 'seller_id', join: 'product_images', fk: 'product_id' },
  service: { table: 'services', owner: 'provider_id', join: 'service_images', fk: 'service_id' },
  post: { table: 'community_posts', owner: 'author_id', join: 'post_images', fk: 'post_id' },
} as const
const SINGLE = {
  lostfound: { table: 'lost_found_reports', owner: 'reporter_id', column: 'image_asset_id' },
  event: { table: 'campus_events', owner: 'organizer_id', column: 'poster_asset_id' },
} as const

type Cfg = { table: string; owner: string }

export async function DELETE(_request: Request, { params }: { params: Promise<{ type: string; id: string }> }) {
  const { type, id } = await params
  if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: 'Bad id.' }, { status: 400 })
  const multi = (MULTI as Record<string, (typeof MULTI)[keyof typeof MULTI]>)[type]
  const single = (SINGLE as Record<string, (typeof SINGLE)[keyof typeof SINGLE]>)[type]
  const cfg: Cfg | undefined = multi ?? single
  if (!cfg) return NextResponse.json({ error: 'Unknown type.' }, { status: 400 })

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Please log in first.' }, { status: 401 })

  const admin = createAdminClient()
  const { data: record } = await admin.from(cfg.table).select('*').eq('id', id).maybeSingle()
  if (!record) return NextResponse.json({ error: 'Not found.' }, { status: 404 })

  if ((record as Record<string, unknown>)[cfg.owner] !== user.id) {
    const { data: me } = await admin.from('profiles').select('role').eq('id', user.id).maybeSingle()
    if (!me || !['admin', 'moderator'].includes(me.role)) {
      return NextResponse.json({ error: 'Not allowed.' }, { status: 403 })
    }
  }

  const assetIds: string[] = []
  if (multi) {
    const { data: rows } = await admin.from(multi.join).select('asset_id').eq(multi.fk, id)
    for (const r of rows ?? []) assetIds.push(r.asset_id as string)
  } else if (single) {
    const assetId = (record as Record<string, unknown>)[single.column] as string | null
    if (assetId) assetIds.push(assetId)
  }

  // Delete the record first (this removes the join rows), then clean up files nothing else uses.
  const { error } = await admin.from(cfg.table).delete().eq('id', id)
  if (error) return NextResponse.json({ error: 'Could not delete.' }, { status: 500 })

  for (const assetId of assetIds) {
    let stillUsed = false
    for (const m of Object.values(MULTI)) {
      const { count } = await admin.from(m.join).select('id', { count: 'exact', head: true }).eq('asset_id', assetId)
      if ((count ?? 0) > 0) stillUsed = true
    }
    for (const s of Object.values(SINGLE)) {
      const { count } = await admin.from(s.table).select('id', { count: 'exact', head: true }).eq(s.column, assetId)
      if ((count ?? 0) > 0) stillUsed = true
    }
    if (stillUsed) continue
    const { data: asset } = await admin.from('storage_assets').select('id, object_key').eq('id', assetId).maybeSingle()
    if (asset) {
      await deleteObject(asset.object_key)
      await admin.from('storage_assets').delete().eq('id', asset.id)
    }
  }

  return NextResponse.json({ ok: true })
}
