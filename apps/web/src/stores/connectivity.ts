import { create } from 'zustand'

export type ConnectionQuality = 'online' | 'offline' | 'degraded'

interface ConnectivityState {
  online: boolean
  quality: ConnectionQuality
  /** Count of locally queued items awaiting sync (from IndexedDB). */
  queued: number
  lastSyncedAt: string | null
  setOnline: (v: boolean) => void
  setQuality: (q: ConnectionQuality) => void
  setQueued: (n: number) => void
  markSynced: () => void
}

export const useConnectivityStore = create<ConnectivityState>()((set) => ({
  online: typeof navigator === 'undefined' ? true : navigator.onLine,
  quality: typeof navigator === 'undefined' || navigator.onLine ? 'online' : 'offline',
  queued: 0,
  lastSyncedAt: null,
  setOnline: (online) => set({ online, quality: online ? 'online' : 'offline' }),
  setQuality: (quality) => set({ quality }),
  setQueued: (queued) => set({ queued }),
  markSynced: () => set({ lastSyncedAt: new Date().toISOString() }),
}))

let bound = false
/** Bind browser online/offline events once. */
export function bindConnectivity(): void {
  if (bound || typeof window === 'undefined') return
  bound = true
  const { setOnline, setQuality } = useConnectivityStore.getState()
  window.addEventListener('online', () => setOnline(true))
  window.addEventListener('offline', () => setOnline(false))
  type NetInfo = { effectiveType?: string; addEventListener?: (t: string, cb: () => void) => void }
  const conn = (navigator as Navigator & { connection?: NetInfo }).connection
  const evaluate = () => {
    if (!navigator.onLine) return
    setQuality(conn?.effectiveType && ['slow-2g', '2g'].includes(conn.effectiveType) ? 'degraded' : 'online')
  }
  conn?.addEventListener?.('change', evaluate)
  evaluate()
}
