'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { Mic, MicOff, PhoneOff, Phone, Video, VideoOff, SwitchCamera } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { CallSession, iceServersFromEnv, type CallKind, type Signal } from '@/lib/webrtc'

interface CallRow { id: string; caller_id: string; callee_id: string; kind: CallKind; status: string; answered_at: string | null }
interface Ctx { startCall: (calleeId: string, kind: CallKind) => Promise<string | null>; busy: boolean }
const CallCtx = createContext<Ctx>({ startCall: async () => 'Calls are not available.', busy: false })
export const useCalls = () => useContext(CallCtx)

type Phase = { call: CallRow; role: 'caller' | 'callee'; stage: 'ringing' | 'connecting' | 'live' } | null

export default function CallProvider({ me, children }: { me: string; children: React.ReactNode }) {
  const supabase = useRef(createClient()).current
  const [phase, setPhase] = useState<Phase>(null)
  const [notice, setNotice] = useState('')
  const [muted, setMuted] = useState(false)
  const [camOn, setCamOn] = useState(true)
  const [seconds, setSeconds] = useState(0)
  const session = useRef<CallSession | null>(null)
  const phaseRef = useRef<Phase>(null)
  const seen = useRef(new Set<number>())
  const ringTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const localVideo = useRef<HTMLVideoElement>(null)
  const remoteVideo = useRef<HTMLVideoElement>(null)
  const remoteAudio = useRef<HTMLAudioElement>(null)
  phaseRef.current = phase

  const cleanup = useCallback((msg?: string) => {
    if (ringTimer.current) clearTimeout(ringTimer.current)
    session.current?.close(); session.current = null
    seen.current.clear()
    setPhase(null); setMuted(false); setCamOn(true); setSeconds(0)
    if (msg) { setNotice(msg); setTimeout(() => setNotice(''), 4000) }
  }, [])

  const beginSession = useCallback(async (call: CallRow, role: 'caller' | 'callee') => {
    const other = role === 'caller' ? call.callee_id : call.caller_id
    setPhase({ call, role, stage: 'connecting' })
    try {
      const s = new CallSession({
        kind: call.kind, isCaller: role === 'caller', iceServers: iceServersFromEnv(),
        send: async (sig) => { await supabase.from('call_signals').insert({ call_id: call.id, from_id: me, to_id: other, payload: sig }) },
        onRemoteStream: (st) => { if (remoteVideo.current) remoteVideo.current.srcObject = st; if (remoteAudio.current) remoteAudio.current.srcObject = st },
        onState: (st) => {
          if (st === 'connected') setPhase((p) => (p ? { ...p, stage: 'live' } : p))
          if (st === 'failed') { void supabase.rpc('end_call', { p_call: call.id }); cleanup('The call could not connect. Check your internet and try again.') }
        },
      })
      session.current = s
      await s.whenReady()
      if (localVideo.current && s.local) localVideo.current.srcObject = s.local
      // Signals sent before we were ready are waiting in the database.
      const { data } = await supabase.from('call_signals').select('id,payload').eq('call_id', call.id).eq('to_id', me).order('id')
      for (const row of data ?? []) { if (!seen.current.has(row.id)) { seen.current.add(row.id); await s.handleSignal(row.payload as Signal) } }
    } catch {
      void supabase.rpc('end_call', { p_call: call.id })
      cleanup('Could not use your microphone or camera. Allow access in your browser and try again.')
    }
  }, [me, supabase, cleanup])

  useEffect(() => {
    const ch = supabase.channel(`calls-${me}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'calls', filter: `callee_id=eq.${me}` }, (p) => {
        const c = p.new as CallRow
        if (c.status === 'ringing' && !phaseRef.current) { setPhase({ call: c, role: 'callee', stage: 'ringing' }); navigator.vibrate?.([300, 200, 300, 200, 300]) }
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'calls', filter: `callee_id=eq.${me}` }, (p) => {
        const c = p.new as CallRow; const cur = phaseRef.current
        if (cur?.call.id === c.id && ['missed', 'cancelled', 'ended', 'rejected'].includes(c.status)) cleanup(c.status === 'ended' ? 'Call ended.' : undefined)
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'calls', filter: `caller_id=eq.${me}` }, (p) => {
        const c = p.new as CallRow; const cur = phaseRef.current
        if (!cur || cur.call.id !== c.id) return
        if (c.status === 'accepted' && cur.stage === 'ringing') { if (ringTimer.current) clearTimeout(ringTimer.current); void beginSession(c, 'caller') }
        else if (c.status === 'rejected') cleanup('The call was declined.')
        else if (['ended', 'missed', 'cancelled'].includes(c.status)) cleanup(c.status === 'ended' ? 'Call ended.' : undefined)
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'call_signals', filter: `to_id=eq.${me}` }, (p) => {
        const row = p.new as { id: number; call_id: string; payload: Signal }
        if (phaseRef.current?.call.id !== row.call_id || !session.current || seen.current.has(row.id)) return
        seen.current.add(row.id)
        void session.current.handleSignal(row.payload)
      })
      .subscribe()
    return () => { void supabase.removeChannel(ch) }
  }, [me, supabase, cleanup, beginSession])

  // call timer
  useEffect(() => {
    if (phase?.stage !== 'live') return
    const t0 = phase.call.answered_at ? new Date(phase.call.answered_at).getTime() : Date.now()
    const id = setInterval(() => setSeconds(Math.max(0, Math.floor((Date.now() - t0) / 1000))), 1000)
    return () => clearInterval(id)
  }, [phase?.stage, phase?.call.answered_at])

  // hang up if the page is closed during a call
  useEffect(() => {
    const h = () => { const c = phaseRef.current?.call; if (c) void supabase.rpc('end_call', { p_call: c.id }) }
    window.addEventListener('pagehide', h)
    return () => window.removeEventListener('pagehide', h)
  }, [supabase])

  const startCall = useCallback(async (calleeId: string, kind: CallKind) => {
    if (phaseRef.current) return 'You are already in a call.'
    if (!window.RTCPeerConnection || !navigator.mediaDevices?.getUserMedia) return 'Your browser does not support calls.'
    const { data, error } = await supabase.rpc('start_call', { p_callee: calleeId, p_kind: kind })
    if (error) return error.message
    const { data: row } = await supabase.from('calls').select('id,caller_id,callee_id,kind,status,answered_at').eq('id', data as string).single()
    if (!row) return 'Could not start the call.'
    setPhase({ call: row as CallRow, role: 'caller', stage: 'ringing' })
    ringTimer.current = setTimeout(() => { void supabase.rpc('end_call', { p_call: row.id }); cleanup('No answer.') }, 45000)
    return null
  }, [supabase, cleanup])

  async function accept() {
    const c = phase?.call; if (!c) return
    const { error } = await supabase.rpc('respond_call', { p_call: c.id, p_accept: true })
    if (error) { cleanup(error.message); return }
    void beginSession({ ...c, status: 'accepted', answered_at: new Date().toISOString() }, 'callee')
  }
  async function decline() { const c = phase?.call; if (c) await supabase.rpc('respond_call', { p_call: c.id, p_accept: false }); cleanup() }
  async function hangUp() { const c = phase?.call; if (c) await supabase.rpc('end_call', { p_call: c.id }); cleanup() }

  const mmss = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
  const video = phase?.call.kind === 'video'
  const round = 'flex h-14 w-14 items-center justify-center rounded-full text-white'

  return (
    <CallCtx.Provider value={{ startCall, busy: !!phase }}>
      {children}
      {notice && <div role="status" className="fixed inset-x-4 top-4 z-[60] rounded-xl bg-slate-900 p-3 text-center text-sm text-white shadow-lg">{notice}</div>}
      {phase && (
        <div role="dialog" aria-label="Call" className="fixed inset-0 z-50 flex flex-col bg-slate-900 text-white">
          <audio ref={remoteAudio} autoPlay />
          <div className="relative flex-1">
            {video && <video ref={remoteVideo} autoPlay playsInline className="h-full w-full object-cover" />}
            {video && <video ref={localVideo} autoPlay playsInline muted className="absolute bottom-4 right-4 h-36 w-24 rounded-xl border border-white/40 object-cover" />}
            {(!video || phase.stage !== 'live') && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-900/80">
                <p className="text-2xl font-extrabold">{phase.role === 'callee' && phase.stage === 'ringing' ? `Incoming ${phase.call.kind} call` : phase.stage === 'live' ? 'In call' : phase.stage === 'connecting' ? 'Connecting…' : 'Calling…'}</p>
                {phase.stage === 'live' && <p className="text-lg">{mmss}</p>}
              </div>
            )}
            {video && phase.stage === 'live' && <p className="absolute left-4 top-4 rounded-full bg-black/50 px-3 py-1 text-sm">{mmss}</p>}
          </div>
          <div className="flex items-center justify-center gap-4 p-6 pb-10">
            {phase.role === 'callee' && phase.stage === 'ringing' ? (
              <>
                <button aria-label="Decline" onClick={decline} className={`${round} bg-red-600`}><PhoneOff /></button>
                <button aria-label="Accept" onClick={accept} className={`${round} bg-green-600`}><Phone /></button>
              </>
            ) : (
              <>
                {phase.stage !== 'ringing' && <button aria-label={muted ? 'Unmute' : 'Mute'} onClick={() => { session.current?.setMuted(!muted); setMuted(!muted) }} className={`${round} ${muted ? 'bg-white/30' : 'bg-white/15'}`}>{muted ? <MicOff /> : <Mic />}</button>}
                {video && phase.stage !== 'ringing' && <button aria-label={camOn ? 'Camera off' : 'Camera on'} onClick={() => { session.current?.setCameraOn(!camOn); setCamOn(!camOn) }} className={`${round} ${camOn ? 'bg-white/15' : 'bg-white/30'}`}>{camOn ? <Video /> : <VideoOff />}</button>}
                {video && phase.stage !== 'ringing' && <button aria-label="Switch camera" onClick={() => void session.current?.switchCamera()} className={`${round} bg-white/15`}><SwitchCamera /></button>}
                <button aria-label="End call" onClick={hangUp} className={`${round} bg-red-600`}><PhoneOff /></button>
              </>
            )}
          </div>
        </div>
      )}
    </CallCtx.Provider>
  )
}
