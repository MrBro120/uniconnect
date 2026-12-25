import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { rateLimit } from '@/lib/rateLimit'
import { sendEmail } from '@/lib/email'
import { containsContactInfo } from '@/lib/contact'

const schema = z.object({
  items: z.array(z.object({ product_id: z.string().uuid(), quantity: z.number().int().min(1).max(99) })).min(1).max(30),
  method: z.enum(['seller_delivery', 'pickup', 'uniconnect']),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  location: z.string().min(3).max(300),
  phone: z.string().min(9).max(30),
  instructions: z.string().max(500).optional(),
})

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Please log in first.' }, { status: 401 })
  if (!rateLimit(`order:${user.id}`, 10, 60_000)) return NextResponse.json({ error: 'Too many orders. Please wait a minute.' }, { status: 429 })

  const parsed = schema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Please check the checkout details.' }, { status: 400 })
  const d = parsed.data
  if (d.instructions && containsContactInfo(d.instructions)) {
    return NextResponse.json({ error: 'Delivery instructions cannot contain phone numbers, emails or links.' }, { status: 400 })
  }

  const { data, error } = await supabase.rpc('place_order', {
    p_items: d.items, p_method: d.method, p_location: d.location, p_phone: d.phone, p_instructions: d.instructions ?? null, p_lat: d.lat ?? null, p_lng: d.lng ?? null,
  })
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })

  // Email each seller (only if an email service is configured). Never fails the order.
  const orders = (data ?? []) as { order_id: string; reference: string; seller_id: string }[]
  try {
    const admin = createAdminClient()
    for (const o of orders) {
      const { data: s } = await admin.auth.admin.getUserById(o.seller_id)
      if (s?.user?.email) {
        await sendEmail(s.user.email, `New UniConnect order ${o.reference}`, `You have a new order (${o.reference}). Open UniConnect > Seller orders to accept or reject it.`)
      }
    }
  } catch {}
  return NextResponse.json({ orders })
}
