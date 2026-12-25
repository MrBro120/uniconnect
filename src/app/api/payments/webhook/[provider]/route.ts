import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getProvider } from '@/lib/payments/provider'

// Payment companies call this address when a payment changes.
// Nothing is trusted until: (1) the signature is proven genuine, (2) the provider confirms the transaction directly,
// (3) the amount matches our order. The database then ignores repeated events.
export async function POST(request: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider: id } = await params
  const provider = getProvider(id)
  if (!provider) return NextResponse.json({ error: 'Unknown provider' }, { status: 404 })

  const raw = await request.text()
  if (raw.length > 100_000) return NextResponse.json({ error: 'Too large' }, { status: 413 })
  if (!(await provider.verifyWebhook(raw, request.headers))) return NextResponse.json({ error: 'Bad signature' }, { status: 401 })

  const ev = provider.parseWebhook(raw)
  if (!ev) return NextResponse.json({ ok: true, ignored: true })

  let { amount, currency } = ev
  if (ev.outcome === 'succeeded') {
    try {
      const check = await provider.verifyTransaction(ev.reference, ev.providerRef)
      if (!check.succeeded) return NextResponse.json({ ok: true, ignored: true })
      amount = check.amount
      currency = check.currency
    } catch {
      return NextResponse.json({ error: 'Could not verify' }, { status: 502 }) // provider will retry
    }
  }

  const { data, error } = await createAdminClient().rpc('record_payment_event', {
    p_provider: provider.id, p_event_id: ev.eventId, p_reference: ev.reference, p_provider_ref: ev.providerRef,
    p_outcome: ev.outcome, p_amount: amount, p_currency: currency, p_payload: JSON.parse(raw),
  })
  if (error) return NextResponse.json({ error: 'Could not record' }, { status: 500 })
  return NextResponse.json({ ok: true, result: data })
}
