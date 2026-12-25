// Browser-only WebRTC call logic. Signalling (offer/answer/ICE) is passed in, so it is independent of Supabase.
export type CallKind = 'audio' | 'video'
export type Signal = { type: 'offer' | 'answer'; sdp: string } | { type: 'ice'; candidate: RTCIceCandidateInit }

export interface CallSessionOptions {
  kind: CallKind
  isCaller: boolean
  iceServers: RTCIceServer[]
  send: (s: Signal) => Promise<void> | void
  onRemoteStream: (s: MediaStream) => void
  onState: (state: 'connecting' | 'connected' | 'reconnecting' | 'failed' | 'closed') => void
  getMedia?: (c: MediaStreamConstraints) => Promise<MediaStream> // injectable for tests
}

export class CallSession {
  pc: RTCPeerConnection
  local: MediaStream | null = null
  private remote = new MediaStream()
  private ready: Promise<void>
  private pendingIce: RTCIceCandidateInit[] = []
  private closed = false
  private facing: 'user' | 'environment' = 'user'

  constructor(private o: CallSessionOptions) {
    this.pc = new RTCPeerConnection({ iceServers: o.iceServers })
    this.pc.onicecandidate = (e) => { if (e.candidate) void o.send({ type: 'ice', candidate: e.candidate.toJSON() }) }
    this.pc.ontrack = (e) => {
      e.streams[0]?.getTracks().forEach((t) => { if (!this.remote.getTracks().includes(t)) this.remote.addTrack(t) })
      o.onRemoteStream(this.remote)
    }
    this.pc.onconnectionstatechange = () => {
      const s = this.pc.connectionState
      if (s === 'connected') o.onState('connected')
      else if (s === 'disconnected') o.onState('reconnecting')
      else if (s === 'failed') o.onState('failed')
    }
    this.ready = this.init()
  }

  private async init() {
    const getMedia = this.o.getMedia ?? ((c) => navigator.mediaDevices.getUserMedia(c))
    this.local = await getMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: this.o.kind === 'video' ? { facingMode: 'user' } : false })
    if (this.closed) { this.local.getTracks().forEach((t) => t.stop()); return }
    this.local.getTracks().forEach((t) => this.pc.addTrack(t, this.local!))
    this.o.onState('connecting')
    if (this.o.isCaller) {
      const offer = await this.pc.createOffer()
      await this.pc.setLocalDescription(offer)
      await this.o.send({ type: 'offer', sdp: offer.sdp! })
    }
  }

  /** Resolves when the microphone/camera are ready (rejects if the user denied access). */
  whenReady() { return this.ready }

  async handleSignal(s: Signal) {
    await this.ready
    if (this.closed) return
    if (s.type === 'offer') {
      await this.pc.setRemoteDescription({ type: 'offer', sdp: s.sdp })
      await this.flushIce()
      const answer = await this.pc.createAnswer()
      await this.pc.setLocalDescription(answer)
      await this.o.send({ type: 'answer', sdp: answer.sdp! })
    } else if (s.type === 'answer') {
      if (this.pc.signalingState === 'have-local-offer') { await this.pc.setRemoteDescription({ type: 'answer', sdp: s.sdp }); await this.flushIce() }
    } else if (s.type === 'ice') {
      if (this.pc.remoteDescription) await this.pc.addIceCandidate(s.candidate).catch(() => {})
      else this.pendingIce.push(s.candidate)
    }
  }

  private async flushIce() {
    for (const c of this.pendingIce.splice(0)) await this.pc.addIceCandidate(c).catch(() => {})
  }

  setMuted(muted: boolean) { this.local?.getAudioTracks().forEach((t) => (t.enabled = !muted)) }
  setCameraOn(on: boolean) { this.local?.getVideoTracks().forEach((t) => (t.enabled = on)) }

  async switchCamera() {
    if (this.o.kind !== 'video' || !this.local) return
    this.facing = this.facing === 'user' ? 'environment' : 'user'
    const getMedia = this.o.getMedia ?? ((c) => navigator.mediaDevices.getUserMedia(c))
    const next = await getMedia({ video: { facingMode: { ideal: this.facing } }, audio: false })
    const track = next.getVideoTracks()[0]
    const sender = this.pc.getSenders().find((s) => s.track?.kind === 'video')
    const old = this.local.getVideoTracks()[0]
    const wasOn = old?.enabled ?? true
    await sender?.replaceTrack(track)
    track.enabled = wasOn
    old?.stop()
    if (old) this.local.removeTrack(old)
    this.local.addTrack(track)
  }

  close() {
    if (this.closed) return
    this.closed = true
    this.local?.getTracks().forEach((t) => t.stop())
    this.pc.close()
    this.o.onState('closed')
  }
}

export function iceServersFromEnv(): RTCIceServer[] {
  const servers: RTCIceServer[] = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }]
  const url = process.env.NEXT_PUBLIC_TURN_URL
  if (url) servers.push({ urls: url.split(','), username: process.env.NEXT_PUBLIC_TURN_USERNAME, credential: process.env.NEXT_PUBLIC_TURN_CREDENTIAL })
  return servers
}
