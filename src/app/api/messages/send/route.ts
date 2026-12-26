import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { rateLimit } from '@/lib/rateLimit'
import { containsContactInfo, CONTACT_BLOCK_MESSAGE } from '@/lib/contact'

const schema = z.object({ conversationId: z.string().uuid(), body: z.string().trim().min(1).max(4000) })

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Please log in first.' }, { status: 401 })
  if (!rateLimit(`msg:${user.id}`, 60, 60_000)) return NextResponse.json({ error: 'You are sending messages too fast.' }, { status: 429 })

  const parsed = schema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid message.' }, { status: 400 })
  const { conversationId, body } = parsed.data

  if (containsContactInfo(body)) {
    try {
      await createAdminClient().from('contact_violations').insert({ user_id: user.id, conversation_id: conversationId, reason: 'contact details in message' })
    } catch {}
    return NextResponse.json({ error: CONTACT_BLOCK_MESSAGE, blocked: true }, { status: 422 })
  }

  // Insert as the user so Row Level Security still decides who may post in this conversation.
  const { data, error } = await supabase.from('messages').insert({ conversation_id: conversationId, sender_id: user.id, body }).select('id').single()
  if (error) {
    if (error.message.includes('user_blocked')) return NextResponse.json({ error: "You can't message this person." }, { status: 403 })
    const blocked = error.message.includes('contact_info_blocked')
    return NextResponse.json({ error: blocked ? CONTACT_BLOCK_MESSAGE : 'Message not sent. Please try again.', blocked }, { status: blocked ? 422 : 400 })
  }
  return NextResponse.json({ id: data.id })
}
