export const STATUS_LABEL: Record<string, string> = {
  pending_acceptance: 'Waiting for seller',
  accepted: 'Accepted',
  rejected: 'Rejected',
  preparing: 'Preparing',
  ready_for_pickup: 'Ready',
  rider_assigned: 'Rider assigned',
  out_for_delivery: 'On the way',
  delivered: 'Delivered',
  completed: 'Completed',
  cancelled: 'Cancelled',
  disputed: 'Disputed',
}
export const STATUS_STYLE: Record<string, string> = {
  pending_acceptance: 'bg-amber-100 text-amber-800',
  accepted: 'bg-blue-100 text-blue-800',
  preparing: 'bg-blue-100 text-blue-800',
  ready_for_pickup: 'bg-indigo-100 text-indigo-800',
  out_for_delivery: 'bg-indigo-100 text-indigo-800',
  rider_assigned: 'bg-indigo-100 text-indigo-800',
  delivered: 'bg-green-100 text-green-800',
  completed: 'bg-green-100 text-green-800',
  rejected: 'bg-red-100 text-red-700',
  cancelled: 'bg-slate-200 text-slate-700',
  disputed: 'bg-red-100 text-red-700',
}
export const METHOD_LABEL: Record<string, string> = { seller_delivery: 'Seller delivers', pickup: 'Pick up from seller', uniconnect: 'UniConnect rider' }

export interface OrderRow {
  id: string
  reference: string
  status: string
  delivery_method: string
  delivery_location: string
  contact_phone: string
  instructions: string | null
  total: number
  delivery_fee: number
  payment_status: string
  pickup_location: string | null
  merchant_network: string | null
  merchant_code: string | null
  merchant_name: string | null
  momo_txn_id: string | null
  momo_status: string | null
  currency: string
  rejection_reason: string | null
  created_at: string
  buyer_id: string
  seller_id: string
  order_items: { id: string; title: string; unit_price: number; quantity: number; product_id: string | null }[]
}
export const ORDER_SELECT =
  'id,reference,status,delivery_method,delivery_location,contact_phone,instructions,total,delivery_fee,payment_status,pickup_location,merchant_network,merchant_code,merchant_name,momo_txn_id,momo_status,currency,rejection_reason,created_at,buyer_id,seller_id,order_items(id,title,unit_price,quantity,product_id)'
