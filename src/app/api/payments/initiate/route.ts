import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { rateLimit } from '@/lib/rateLimit'
import { getProvider } from '@/lib/payments/provider'

const schema = z.object({ orderId: z.string().uuid() })

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Please log in first.' }, { status: 401 })
  if (!rateLimit(`pay:${user.id}`, 10, 60_000)) return NextResponse.json({ error: 'Too many attempts. Please wait.' }, { status: 429 })
  const parsed = schema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid order.' }, { status: 400 })

  // The amount is decided inside the database from the order, never from the browser.
  const { data, error } = await supabase.rpc('create_payment', { p_order: parsed.data.orderId })
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  const pay = data as { reference: string; amount: number; currency: string }

  const provider = getProvider()
  if (!provider) {
    return NextResponse.json({ error: 'Online payment is not available yet. UniConnect has not connected a payment provider. Your order stays reserved.' }, { status: 501 })
  }
  try {
    const base = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin
    const res = await provider.initiate({ reference: pay.reference, amount: pay.amount, currency: pay.currency, description: `UniConnect order`, payerEmail: user.email ?? undefined, callbackUrl: `${base}/orders/${parsed.data.orderId}` })
    return NextResponse.json({ reference: pay.reference, ...res })
  } catch {
    return NextResponse.json({ error: 'Could not start the payment. Please try again.' }, { status: 502 })
  }
}
