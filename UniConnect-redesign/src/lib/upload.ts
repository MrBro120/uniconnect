import type { PreparedImage } from './image'
import type { UploadPurpose } from './constants'

export type UploadLink =
  | { type: 'product' | 'service' | 'post'; id: string; position: number }
  | { type: 'lostfound' | 'event' | 'resume'; id: string }
  | { type: 'avatar' }

async function json(res: Response) {
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'Request failed')
  return data
}

// 1) ask the server for a short-lived signed URL, 2) upload straight to R2, 3) tell the server it is done.
export async function uploadBlob(
  blob: Blob,
  meta: { name: string; hash: string },
  purpose: UploadPurpose,
  link?: UploadLink
) {
  const sign = await json(
    await fetch('/api/uploads/sign', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        purpose,
        fileName: meta.name,
        contentType: blob.type,
        size: blob.size,
        hash: meta.hash,
      }),
    })
  )

  if (!sign.duplicate) {
    const put = await fetch(sign.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': blob.type },
      body: blob,
    })
    if (!put.ok) throw new Error('Upload to storage failed. Check your R2 CORS settings.')
  }

  await json(
    await fetch('/api/uploads/complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ assetId: sign.assetId, link }),
    })
  )
  return sign.assetId as string
}

export function uploadImage(img: PreparedImage, purpose: UploadPurpose, link?: UploadLink) {
  return uploadBlob(img.blob, { name: img.name, hash: img.hash }, purpose, link)
}
