'use client'

import { useEffect, useRef, useState } from 'react'
import { Send } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

interface Message {
  id: string
  sender_id: string
  body: string
  created_at: string
}

export default function Chat({ conversationId, me, initial }: { conversationId: string; me: string; initial: Message[] }) {
  const [messages, setMessages] = useState<Message[]>(initial)
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const supabase = createClient()
    // One channel for THIS conversation only, filtered on the server side.
    const channel = supabase
      .channel(`chat:${conversationId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` },
        (payload) => {
          const m = payload.new as Message
          setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]))
        }
      )
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [conversationId])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length])

  async function send(e: React.FormEvent) {
    e.preventDefault()
    const body = text.trim()
    if (!body) return
    setError('')
    setText('')
    const res = await fetch('/api/messages/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conversationId, body }),
    })
    if (!res.ok) {
      const j = await res.json().catch(() => ({}))
      setError(j.error || 'Message not sent. Please try again.')
      setText(body)
    }
  }

  return (
    <div className="flex h-[70vh] flex-col rounded-2xl border border-slate-200 bg-white">
      <div className="flex-1 space-y-2 overflow-y-auto p-4">
        {messages.length === 0 && <p className="text-center text-sm text-slate-500">Say hello 👋</p>}
        {messages.map((m) => (
          <div key={m.id} className={`flex ${m.sender_id === me ? 'justify-end' : 'justify-start'}`}>
            <p className={`max-w-[80%] whitespace-pre-wrap break-words rounded-2xl px-4 py-2 text-sm ${m.sender_id === me ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-900'}`}>
              {m.body}
            </p>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>
      {error && <p role="alert" className="px-4 text-sm text-red-600">{error}</p>}
      <form onSubmit={send} className="flex gap-2 border-t border-slate-200 p-3">
        <label htmlFor="msg" className="sr-only">Message</label>
        <input id="msg" value={text} onChange={(e) => setText(e.target.value)} maxLength={4000} placeholder="Type a message…" className="min-h-[44px] flex-1 rounded-xl border border-slate-300 px-4 text-sm outline-none focus:border-brand-500" />
        <button type="submit" aria-label="Send" className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-600 text-white hover:bg-brand-700">
          <Send size={18} />
        </button>
      </form>
    </div>
  )
}
