import 'server-only'
import { S3Client, PutObjectCommand, HeadObjectCommand, DeleteObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'

// Public images live in one bucket; private documents (résumés) live in a second bucket that is never made public.
const bucket = (isPrivate = false) =>
  isPrivate ? process.env.CLOUDFLARE_R2_PRIVATE_BUCKET_NAME! : process.env.CLOUDFLARE_R2_BUCKET_NAME!

let client: S3Client | null = null
function r2() {
  if (!client) {
    client = new S3Client({
      region: 'auto',
      endpoint: `https://${process.env.CLOUDFLARE_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: process.env.CLOUDFLARE_R2_ACCESS_KEY_ID!,
        secretAccessKey: process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY!,
      },
    })
  }
  return client
}

export const UPLOAD_URL_TTL_SECONDS = 120
export const DOWNLOAD_URL_TTL_SECONDS = 60

export async function createUploadUrl(key: string, contentType: string, isPrivate = false) {
  const cmd = new PutObjectCommand({
    Bucket: bucket(isPrivate),
    Key: key,
    ContentType: contentType,
    CacheControl: isPrivate ? 'private, max-age=0' : 'public, max-age=31536000, immutable',
  })
  return getSignedUrl(r2(), cmd, { expiresIn: UPLOAD_URL_TTL_SECONDS })
}

// Short-lived link for PRIVATE files (resumes). The bucket itself stays closed.
export async function createDownloadUrl(key: string, fileName: string) {
  const safeName = fileName.replace(/[^\w.\- ]/g, '_').slice(0, 100) || 'document.pdf'
  const cmd = new GetObjectCommand({
    Bucket: bucket(true),
    Key: key,
    ResponseContentDisposition: `attachment; filename="${safeName}"`,
  })
  return getSignedUrl(r2(), cmd, { expiresIn: DOWNLOAD_URL_TTL_SECONDS })
}

export async function headObject(key: string, isPrivate = false) {
  try {
    const res = await r2().send(new HeadObjectCommand({ Bucket: bucket(isPrivate), Key: key }))
    return { size: res.ContentLength ?? 0, contentType: res.ContentType ?? '' }
  } catch {
    return null
  }
}

export async function deleteObject(key: string, isPrivate = false) {
  try {
    await r2().send(new DeleteObjectCommand({ Bucket: bucket(isPrivate), Key: key }))
    return true
  } catch {
    return false
  }
}
