import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_BYTES, MAX_IMAGE_DIMENSION, MAX_RAW_IMAGE_BYTES } from './constants'

export interface PreparedImage {
  blob: Blob
  name: string
  hash: string
  previewUrl: string
}

const PICKABLE = ['image/jpeg', 'image/png', 'image/webp']

export async function sha256Hex(blob: Blob) {
  const buf = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality))
}

// Resizes (max 1600px) and compresses to WebP in the browser BEFORE upload, to save storage and bandwidth.
export async function prepareImage(file: File): Promise<PreparedImage> {
  if (!PICKABLE.includes(file.type)) throw new Error('Only JPG, PNG or WebP images are allowed.')
  if (file.size > MAX_RAW_IMAGE_BYTES) throw new Error('That image is too large. Choose one under 12 MB.')

  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(bitmap.width, bitmap.height))
  const width = Math.round(bitmap.width * scale)
  const height = Math.round(bitmap.height * scale)

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Your browser could not process this image.')
  ctx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()

  let blob = await toBlob(canvas, 'image/webp', 0.82)
  if (!blob || blob.type !== 'image/webp') blob = await toBlob(canvas, 'image/jpeg', 0.82)
  if (!blob) throw new Error('Could not compress this image.')

  // second pass if still too big
  if (blob.size > MAX_IMAGE_BYTES) {
    const smaller = await toBlob(canvas, blob.type, 0.6)
    if (smaller) blob = smaller
  }
  if (blob.size > MAX_IMAGE_BYTES) throw new Error('This image is still too large after compression. Try a smaller one.')
  if (!(ALLOWED_IMAGE_TYPES as readonly string[]).includes(blob.type)) throw new Error('Unsupported image format.')

  return {
    blob,
    name: file.name.slice(0, 120),
    hash: await sha256Hex(blob),
    previewUrl: URL.createObjectURL(blob),
  }
}
