export interface ProductListItem {
  id: string
  title: string
  price: number
  currency: string
  category: string
  status: string
  created_at: string
  condition: string | null
  university_id: string | null
  seller: { full_name: string | null; is_verified: boolean } | null
  product_images: { position: number; asset: { object_key: string } | null }[]
}

export function firstImageKey(p: Pick<ProductListItem, 'product_images'>) {
  const sorted = [...(p.product_images ?? [])].sort((a, b) => a.position - b.position)
  return sorted[0]?.asset?.object_key ?? null
}

export const PRODUCT_LIST_SELECT =
  'id,title,price,currency,category,status,created_at,condition,university_id,seller:profiles(full_name,is_verified),product_images(position,asset:storage_assets(object_key))'

export interface FlashItem {
  id: string
  sale_price: number
  starts_at: string
  ends_at: string
  product: ProductListItem | null
}

export const FLASH_SELECT = `id,sale_price,starts_at,ends_at,product:products(${PRODUCT_LIST_SELECT})`

export function discountPercent(original: number, sale: number) {
  if (!(original > 0) || !(sale >= 0) || sale >= original) return 0
  return Math.round((1 - sale / original) * 100)
}
