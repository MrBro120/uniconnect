import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createUploadUrl, UPLOAD_URL_TTL_SECONDS } from '@/lib/r2'
import { rateLimit } from '@/lib/rateLimit'
import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_BYTES, MAX_PDF_BYTES, UPLOAD_PREFIX } from '@/lib/constants'

const schema = z.object({
  purpose: z.enum(Object.keys(UPLOAD_PREFIX) as [keyof typeof UPLOAD_PREFIX, ...(keyof typeof UPLOAD_PREFIX)[]]),
  fileName: z.string().min(1).max(200),
  contentType: z.enum([...ALLOWED_IMAGE_TYPES, 'application/pdf']),
  size: z.number().int().positive(),
  hash: z.string().regex(/^[a-f0-9]{64}$/),
})

const EXT: Record<string, string> = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png', 'application/pdf': 'pdf' }

export async function POST(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Please log in first.' }, { status: 401 })

  if (!rateLimit(`sign:${user.id}`, 40, 60_000)) {
    return NextResponse.json({ error: 'Too many uploads. Please wait a minute.' }, { status: 429 })
  }

  const parsed = schema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid upload request.' }, { status: 400 })
  const { purpose, fileName, contentType, size, hash } = parsed.data

  // Résumés must be PDFs (private). Everything else must be an image.
  const isResume = purpose === 'resume'
  if (isResume && (contentType !== 'application/pdf' || size > MAX_PDF_BYTES)) {
    return NextResponse.json({ error: 'Résumés must be a PDF under 3 MB.' }, { status: 400 })
  }
  if (!isResume && (contentType === 'application/pdf' || size > MAX_IMAGE_BYTES)) {
    return NextResponse.json({ error: 'Images only, under 1.5 MB after compression.' }, { status: 400 })
  }

  const admin = createAdminClient()

  // Avoid duplicate uploads: reuse an identical file this user already uploaded for the same purpose.
  const { data: existing } = await admin
    .from('storage_assets')
    .select('id, object_key')
    .eq('uploaded_by', user.id)
    .eq('content_hash', hash)
    .eq('related_type', purpose)
    .eq('status', 'ready')
    .limit(1)
    .maybeSingle()
  if (existing) {
    return NextResponse.json({ duplicate: true, assetId: existing.id, key: existing.object_key })
  }

  // Cap how many unfinished uploads one user can create per hour.
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString()
  const { count } = await admin
    .from('storage_assets')
    .select('id', { count: 'exact', head: true })
    .eq('uploaded_by', user.id)
    .eq('status', 'pending')
    .gte('created_at', since)
  if ((count ?? 0) >= 30) {
    return NextResponse.json({ error: 'Too many unfinished uploads. Try again later.' }, { status: 429 })
  }

  // The server decides the object key. Never trust a key from the browser.
  const key = `${UPLOAD_PREFIX[purpose]}/${user.id}/${crypto.randomUUID()}.${EXT[contentType]}`

  const { data: asset, error } = await admin
    .from('storage_assets')
    .insert({
      object_key: key,
      file_name: fileName,
      mime_type: contentType,
      size_bytes: size,
      content_hash: hash,
      uploaded_by: user.id,
      related_type: purpose,
      visibility: isResume ? 'private' : 'public',
      status: 'pending',
    })
    .select('id')
    .single()
  if (error || !asset) return NextResponse.json({ error: 'Could not start the upload.' }, { status: 500 })

  const uploadUrl = await createUploadUrl(key, contentType, isResume)
  return NextResponse.json({ assetId: asset.id, key, uploadUrl, expiresIn: UPLOAD_URL_TTL_SECONDS })
}
