/**
 * Hybrid CareLink WebRTC DataChannel signalling + chunked backpressure client.
 * Uses STUN/TURN configuration from /api/v1/transfers/ice-config and relays SDP/ICE
 * through /ws/carelink/{session_id}. Automatically signals relay fallback if direct
 * connection fails or times out.
 */
import { getWsBaseUrl } from '@/lib/env'
import { api } from '@/services/api/endpoints'

export type WebRTCConnectionState = 'idle' | 'signalling' | 'connecting' | 'connected' | 'relayed_turn' | 'failed_fallback_relay' | 'closed'

export interface PeerFilePayload {
  name: string
  totalBytes: number
  expectedSha256: string
  bytes: Uint8Array
}

export class WebRTCDataChannelClient {
  private ws: WebSocket | null = null
  private pc: RTCPeerConnection | null = null
  private dc: RTCDataChannel | null = null
  private state: WebRTCConnectionState = 'idle'
  private onState?: (s: WebRTCConnectionState, detail?: string) => void
  private onReceiveProgress?: (received: number, total: number) => void
  private onFileReceived?: (payload: PeerFilePayload) => void

  constructor(opts: {
    onState?: (s: WebRTCConnectionState, detail?: string) => void
    onReceiveProgress?: (received: number, total: number) => void
    onFileReceived?: (payload: PeerFilePayload) => void
  }) {
    this.onState = opts.onState
    this.onReceiveProgress = opts.onReceiveProgress
    this.onFileReceived = opts.onFileReceived
  }

  private setState(s: WebRTCConnectionState, detail?: string) {
    this.state = s
    this.onState?.(s, detail)
  }

  async connect(sessionId: string, accessToken: string, role: 'sender' | 'receiver'): Promise<void> {
    this.close()
    this.setState('signalling', 'Fetching ICE config and opening WebSocket room…')
    const iceCfg = await api.transfers.iceConfig()
    const pc = new RTCPeerConnection({ iceServers: iceCfg.iceServers as RTCIceServer[] })
    this.pc = pc

    const wsBase = getWsBaseUrl()
    const ws = new WebSocket(`${wsBase}/ws/carelink/${encodeURIComponent(sessionId)}?token=${encodeURIComponent(accessToken)}`)
    this.ws = ws

    pc.onicecandidate = (ev) => {
      if (ev.candidate && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'ice_candidate', candidate: ev.candidate }))
      }
    }

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        this.setState('connected', 'Peer DataChannel open')
      } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        this.setState('failed_fallback_relay', 'Direct WebRTC unavailable — using canonical FastAPI HTTP chunk relay.')
      }
    }

    if (role === 'sender') {
      const dc = pc.createDataChannel('carelink-chunks', { ordered: true })
      this.dc = dc
      dc.bufferedAmountLowThreshold = 256 * 1024
      dc.onopen = () => this.setState('connected', 'DataChannel ready')
      dc.onerror = () => this.setState('failed_fallback_relay', 'DataChannel error; falling back to HTTP relay')
    } else {
      let incomingMeta: { name: string; totalBytes: number; expectedSha256: string } | null = null
      const chunks: Uint8Array[] = []
      let received = 0

      pc.ondatachannel = (ev) => {
        this.dc = ev.channel
        this.dc.binaryType = 'arraybuffer'
        this.dc.onopen = () => this.setState('connected', 'Receiving DataChannel open')
        this.dc.onmessage = (msgEv) => {
          if (typeof msgEv.data === 'string') {
            const ctrl = JSON.parse(msgEv.data) as { type: string; name?: string; totalBytes?: number; expectedSha256?: string }
            if (ctrl.type === 'file_meta' && ctrl.name && ctrl.totalBytes && ctrl.expectedSha256) {
              incomingMeta = { name: ctrl.name, totalBytes: ctrl.totalBytes, expectedSha256: ctrl.expectedSha256 }
              chunks.length = 0
              received = 0
            } else if (ctrl.type === 'file_end' && incomingMeta) {
              const out = new Uint8Array(received)
              let offset = 0
              for (const part of chunks) {
                out.set(part, offset)
                offset += part.byteLength
              }
              this.onFileReceived?.({ ...incomingMeta, bytes: out })
            }
          } else if (msgEv.data instanceof ArrayBuffer) {
            const part = new Uint8Array(msgEv.data)
            chunks.push(part)
            received += part.byteLength
            if (incomingMeta) this.onReceiveProgress?.(received, incomingMeta.totalBytes)
          }
        }
      }
    }

    ws.onmessage = async (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as {
          type: string
          sdp?: RTCSessionDescriptionInit
          candidate?: RTCIceCandidateInit
        }
        if (msg.type === 'peer_joined' && role === 'sender') {
          this.setState('connecting', 'Peer joined; sending SDP offer…')
          const offer = await pc.createOffer()
          await pc.setLocalDescription(offer)
          ws.send(JSON.stringify({ type: 'sdp_offer', sdp: offer }))
        } else if (msg.type === 'sdp_offer' && msg.sdp && role === 'receiver') {
          this.setState('connecting', 'Received SDP offer; sending answer…')
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp))
          const answer = await pc.createAnswer()
          await pc.setLocalDescription(answer)
          ws.send(JSON.stringify({ type: 'sdp_answer', sdp: answer }))
        } else if (msg.type === 'sdp_answer' && msg.sdp && role === 'sender') {
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp))
        } else if (msg.type === 'ice_candidate' && msg.candidate) {
          await pc.addIceCandidate(new RTCIceCandidate(msg.candidate))
        }
      } catch {
        this.setState('failed_fallback_relay', 'Signalling error; relay fallback active')
      }
    }

    ws.onerror = () => this.setState('failed_fallback_relay', 'WebSocket unreachable; HTTP chunk relay fallback active')
  }

  async sendFile(file: File, expectedSha256: string, onProgress?: (sent: number, total: number) => void): Promise<boolean> {
    if (!this.dc || this.dc.readyState !== 'open') return false
    const dc = this.dc
    dc.send(JSON.stringify({ type: 'file_meta', name: file.name, totalBytes: file.size, expectedSha256 }))

    const chunkBytes = 16 * 1024
    let offset = 0
    while (offset < file.size) {
      if (dc.bufferedAmount > 1024 * 1024) {
        await new Promise<void>((resolve) => {
          const handler = () => {
            dc.removeEventListener('bufferedamountlow', handler)
            resolve()
          }
          dc.addEventListener('bufferedamountlow', handler)
        })
      }
      const slice = await file.slice(offset, offset + chunkBytes).arrayBuffer()
      dc.send(slice)
      offset += slice.byteLength
      onProgress?.(offset, file.size)
    }
    dc.send(JSON.stringify({ type: 'file_end' }))
    return true
  }

  get currentState(): WebRTCConnectionState {
    return this.state
  }

  close(): void {
    try {
      this.dc?.close()
      this.pc?.close()
      this.ws?.close()
    } catch {
      /* ignore */
    }
    this.dc = null
    this.pc = null
    this.ws = null
    this.setState('closed')
  }
}
