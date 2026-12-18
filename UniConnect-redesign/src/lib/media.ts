export function mediaUrl(objectKey: string | null | undefined) {
  if (!objectKey) return null
  const base = (process.env.NEXT_PUBLIC_R2_PUBLIC_URL || '').replace(/\/$/, '')
  return base ? `${base}/${objectKey}` : null
}
