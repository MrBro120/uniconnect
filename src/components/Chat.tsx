'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Check, CheckCheck, PhoneIncoming, PhoneMissed, PhoneOutgoing, Send, ShieldAlert } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

export interface ChatMessage { id: string; sender_id: string; body: string; created_at: string; read_at: string | null }
export interface ChatCall { id: string; caller_id: string; callee_id: string; status: string; created_at: string; answered_at: string | null; ended_at: string | null }
interface Local { id: string; created_at: string; text: string }

type Item =
  | { t: 'msg'; at: string; m: ChatMessage }
  | { t: 'call'; at: string; c: ChatCall }
  | { t: 'local'; at: string; l: Local }

const dayLabel = (iso: string) => {
  const d = new Date(iso), n = new Date()
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString()
  const y = new Date(n); y.setDate(n.getDate() - 1)
  if (same(d, n)) return 'Today'
  if (same(d, y)) return 'Yesterday'
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}
const clock = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
const dur = (a: string | null, b: string | null) => {
  if (!a || !b) return ''
  const s = Math.max(0, Math.round((+new Date(b) - +new Date(a)) / 1000))
  return ` · ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export default function Chat({ conversationId, me, otherId, initial, initialCalls }: { conversationId: string; me: string; otherId: string; initial: ChatMessage[]; initialCalls: ChatCall[] }) {
  const [messages, setMessages] = useState<ChatMessage[]>(initial)
  const [calls, setCalls] = useState<ChatCall[]>(initialCalls)
  const [locals, setLocals] = useState<Local[]>([])
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)

  const markRead = useCallback(() => {
    createClient().rpc('mark_conversation_read', { p_conv: conversationId }).then(() => {})
  }, [conversationId])

  useEffect(() => {
    markRead()
    const supabase = createClient()
    const channel = supabase
      .channel(`chat:${conversationId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` }, (payload) => {
        const m = payload.new as ChatMessage
        setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, { ...m, read_at: m.read_at ?? null }]))
        if (m.sender_id !== me) markRead()
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` }, (payload) => {
        const m = payload.new as ChatMessage
        setMessages((prev) => prev.map((x) => (x.id === m.id ? { ...x, read_at: m.read_at ?? null } : x)))
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'calls' }, (payload) => {
        const c = payload.new as ChatCall
        const pair = (c.caller_id === me && c.callee_id === otherId) || (c.caller_id === otherId && c.callee_id === me)
        if (!pair) return
        setCalls((prev) => (prev.some((x) => x.id === c.id) ? prev.map((x) => (x.id === c.id ? c : x)) : [...prev, c]))
      })
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [conversationId, me, otherId, markRead])

  const items = useMemo<Item[]>(() => {
    const list: Item[] = [
      ...messages.map((m) => ({ t: 'msg' as const, at: m.created_at, m })),
      ...calls.filter((c) => c.status !== 'ringing').map((c) => ({ t: 'call' as const, at: c.created_at, c })),
      ...locals.map((l) => ({ t: 'local' as const, at: l.created_at, l })),
    ]
    return list.sort((a, b) => +new Date(a.at) - +new Date(b.at))
  }, [messages, calls, locals])

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [items.length])

  async function send(e: React.FormEvent) {
    e.preventDefault()
    const body = text.trim()
    if (!body || sending) return
    setError('')
    setSending(true)
    setText('')
    const res = await fetch('/api/messages/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conversationId, body }),
    }).catch(() => null)
    setSending(false)
    if (res && res.ok) return
    const j = res ? await res.json().catch(() => ({})) : {}
    // Keep what the person typed so they can fix it. Nothing was sent to the other person.
    setText(body)
    if (j.blocked) setLocals((p) => [...p, { id: crypto.randomUUID(), created_at: new Date().toISOString(), text: body }])
    else setError(j.error || 'Message not sent. Please try again.')
  }

  let lastDay = ''
  return (
    <div className="flex h-[calc(100dvh-9.5rem)] min-h-[360px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
      <div className="flex-1 space-y-1.5 overflow-y-auto px-3 py-4">
        <p className="mx-auto mb-2 max-w-xs rounded-lg bg-amber-50 px-3 py-2 text-center text-xs text-amber-800">
          🔒 For your safety, phone numbers and links are blocked. Keep chats, payments and meetups on UniConnect.
        </p>
        {items.length === 0 && <p className="py-6 text-center text-sm text-slate-500">Say hello 👋</p>}
        {items.map((it) => {
          const label = dayLabel(it.at)
          const sep = label !== lastDay
          lastDay = label
          return (
            <div key={it.t + (it.t === 'msg' ? it.m.id : it.t === 'call' ? it.c.id : it.l.id)}>
              {sep && <p className="my-3 text-center"><span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-500 shadow-sm">{label}</span></p>}
              {it.t === 'msg' && (() => {
                const mine = it.m.sender_id === me
                return (
                  <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm shadow-sm ${mine ? 'rounded-br-md bg-brand-600 text-white' : 'rounded-bl-md bg-white text-slate-900'}`}>
                      <p className="whitespace-pre-wrap break-words">{it.m.body}</p>
                      <p className={`mt-0.5 flex items-center justify-end gap-1 text-[10px] ${mine ? 'text-white/70' : 'text-slate-400'}`}>
                        {clock(it.m.created_at)}
                        {mine && (it.m.read_at ? <CheckCheck size={14} className="text-sky-300" aria-label="Read" /> : <Check size={14} aria-label="Sent" />)}
                      </p>
                    </div>
                  </div>
                )
              })()}
              {it.t === 'call' && (() => {
                const out = it.c.caller_id === me
                const missed = ['missed', 'cancelled', 'rejected'].includes(it.c.status)
                const Icon = missed ? PhoneMissed : out ? PhoneOutgoing : PhoneIncoming
                const word = missed ? (out ? 'No answer' : 'Missed voice call') : out ? 'Voice call' : 'Voice call'
                return (
                  <p className="my-2 text-center">
                    <span className={`inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold shadow-sm ${missed ? 'text-red-600' : 'text-slate-600'}`}>
                      <Icon size={13} />{word}{!missed && dur(it.c.answered_at, it.c.ended_at)} · {clock(it.c.created_at)}
                    </span>
                  </p>
                )
              })()}
              {it.t === 'local' && (
                <div className="flex justify-end">
                  <div className="max-w-[80%] rounded-2xl rounded-br-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
                    <p className="whitespace-pre-wrap break-words opacity-70">{it.l.text}</p>
                    <p className="mt-1 flex items-start gap-1.5 text-xs font-semibold text-red-700">
                      <ShieldAlert size={14} className="mt-0.5 shrink-0" />
                      Not sent. Phone numbers and links are blocked to protect you. Please remove them and send again.
                    </p>
                  </div>
                </div>
              )}
            </div>
          )
        })}
        <div ref={bottomRef} />
      </div>
      {error && <p role="alert" className="bg-white px-4 py-1 text-sm text-red-600">{error}</p>}
      <form onSubmit={send} className="flex gap-2 border-t border-slate-200 bg-white p-2.5">
        <label htmlFor="msg" className="sr-only">Message</label>
        <input id="msg" value={text} onChange={(e) => setText(e.target.value)} maxLength={4000} autoComplete="off" placeholder="Type a message…" className="min-h-[44px] flex-1 rounded-full border border-slate-300 bg-slate-50 px-4 text-sm outline-none focus:border-brand-500" />
        <button type="submit" disabled={!text.trim() || sending} aria-label="Send" className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-40">
          <Send size={18} />
        </button>
      </form>
    </div>
  )
}
