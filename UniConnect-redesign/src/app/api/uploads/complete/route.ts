import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { deleteObject, headObject } from '@/lib/r2'
import { rateLimit } from '@/lib/rateLimit'
import { MAX_IMAGES_PER_POST, MAX_IMAGES_PER_PRODUCT, MAX_IMAGES_PER_SERVICE, MAX_IMAGE_BYTES, MAX_PDF_BYTES } from '@/lib/constants'

const uuid = z.string().uuid()
const linkSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('product'), id: uuid, position: z.number().int().min(0).max(9) }),
  z.object({ type: z.literal('service'), id: uuid, position: z.number().int().min(0).max(9) }),
  z.object({ type: z.literal('post'), id: uuid, position: z.number().int().min(0).max(9) }),
  z.object({ type: z.literal('lostfound'), id: uuid }),
  z.object({ type: z.literal('event'), id: uuid }),
  z.object({ type: z.literal('resume'), id: uuid }),
  z.object({ type: z.literal('avatar') }),
])
const schema = z.object({ assetId: uuid, link: linkSchema.optional() })

// Which upload purpose may be attached to which kind of record.
const PURPOSE_FOR_LINK = {
  product: 'product', service: 'service', post: 'post', lostfound: 'lostfound', event: 'event', resume: 'resume', avatar: 'profile',
} as const

// Records that hold several images through a join table.
const MULTI = {
  product: { table: 'products', owner: 'seller_id', join: 'product_images', fk: 'product_id', max: MAX_IMAGES_PER_PRODUCT },
  service: { table: 'services', owner: 'provider_id', join: 'service_images', fk: 'service_id', max: MAX_IMAGES_PER_SERVICE },
  post: { table: 'community_posts', owner: 'author_id', join: 'post_images', fk: 'post_id', max: MAX_IMAGES_PER_POST },
} as const

// Records that hold exactly one file in a column.
const SINGLE = {
  lostfound: { table: 'lost_found_reports', owner: 'reporter_id', column: 'image_asset_id' },
  event: { table: 'campus_events', owner: 'organizer_id', column: 'poster_asset_id' },
  resume: { table: 'job_applications', owner: 'applicant_id', column: 'resume_asset_id' },
} as const

export async function POST(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Please log in first.' }, { status: 401 })
  if (!rateLimit(`complete:${user.id}`, 60, 60_000)) {
    return NextResponse.json({ error: 'Too many requests.' }, { status: 429 })
  }

  const parsed = schema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  const { assetId, link } = parsed.data

  const admin = createAdminClient()

  const { data: asset } = await admin
    .from('storage_assets')
    .select('id, object_key, status, uploaded_by, mime_type, related_type, visibility')
    .eq('id', assetId)
    .maybeSingle()

  // Ownership is checked here on the server, never from anything the browser claims.
  if (!asset || asset.uploaded_by !== user.id || asset.status === 'deleted') {
    return NextResponse.json({ error: 'Upload not found.' }, { status: 404 })
  }
  if (link && asset.related_type !== PURPOSE_FOR_LINK[link.type]) {
    return NextResponse.json({ error: 'That file cannot be used here.' }, { status: 400 })
  }

  if (asset.status === 'pending') {
    const isPrivate = asset.visibility === 'private'
    const head = await headObject(asset.object_key, isPrivate)
    if (!head) return NextResponse.json({ error: 'The file did not reach storage.' }, { status: 400 })

    const maxSize = asset.mime_type === 'application/pdf' ? MAX_PDF_BYTES : MAX_IMAGE_BYTES
    if (head.size <= 0 || head.size > maxSize || head.contentType !== asset.mime_type) {
      await deleteObject(asset.object_key, isPrivate)
      await admin.from('storage_assets').update({ status: 'deleted' }).eq('id', asset.id)
      return NextResponse.json({ error: 'File rejected (wrong type or too large).' }, { status: 400 })
    }

    await admin.from('storage_assets').update({ status: 'ready', size_bytes: head.size }).eq('id', asset.id)
  }

  if (!link) return NextResponse.json({ ok: true })

  // ----- attach to several-image records -----
  if (link.type === 'product' || link.type === 'service' || link.type === 'post') {
    const cfg = MULTI[link.type]
    const { data: record } = await admin.from(cfg.table).select(`id, ${cfg.owner}`).eq('id', link.id).maybeSingle()
    if (!record || (record as unknown as Record<string, string>)[cfg.owner] !== user.id) {
      return NextResponse.json({ error: 'You can only add files to your own record.' }, { status: 403 })
    }
    const { count } = await admin.from(cfg.join).select('id', { count: 'exact', head: true }).eq(cfg.fk, link.id)
    if ((count ?? 0) >= cfg.max) {
      return NextResponse.json({ error: `At most ${cfg.max} images are allowed here.` }, { status: 400 })
    }
    const { error } = await admin.from(cfg.join).insert({ [cfg.fk]: link.id, asset_id: asset.id, position: link.position })
    if (error) return NextResponse.json({ error: 'Could not attach the image.' }, { status: 500 })
    await admin.from('storage_assets').update({ related_id: link.id }).eq('id', asset.id)
    return NextResponse.json({ ok: true })
  }

  // ----- attach to one-file records -----
  if (link.type === 'avatar') {
    const { data: me } = await admin.from('profiles').select('avatar_asset_id').eq('id', user.id).maybeSingle()
    await admin.from('profiles').update({ avatar_asset_id: asset.id }).eq('id', user.id)
    await admin.from('storage_assets').update({ related_id: user.id }).eq('id', asset.id)
    // Replacing a profile picture: remove the old file so nothing is orphaned.
    if (me?.avatar_asset_id && me.avatar_asset_id !== asset.id) {
      const { data: old } = await admin.from('storage_assets').select('id, object_key').eq('id', me.avatar_asset_id).maybeSingle()
      if (old) {
        await deleteObject(old.object_key)
        await admin.from('storage_assets').delete().eq('id', old.id)
      }
    }
    return NextResponse.json({ ok: true })
  }

  const cfg = SINGLE[link.type]
  const { data: record } = await admin.from(cfg.table).select(`id, ${cfg.owner}`).eq('id', link.id).maybeSingle()
  if (!record || (record as unknown as Record<string, string>)[cfg.owner] !== user.id) {
    return NextResponse.json({ error: 'You can only add files to your own record.' }, { status: 403 })
  }
  const { error } = await admin.from(cfg.table).update({ [cfg.column]: asset.id }).eq('id', link.id)
  if (error) return NextResponse.json({ error: 'Could not attach the file.' }, { status: 500 })
  await admin.from('storage_assets').update({ related_id: link.id }).eq('id', asset.id)
  return NextResponse.json({ ok: true })
}
