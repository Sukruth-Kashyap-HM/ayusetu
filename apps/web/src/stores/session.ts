import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { setTokenProvider } from '@/services/api/client'
import type { Role, SessionUser } from '@/types/domain'

interface SessionState {
  user: SessionUser | null
  accessToken: string | null
  /** True only when the user explicitly entered the labelled demo workspace. */
  isDemo: boolean
  status: 'idle' | 'loading' | 'authenticated' | 'verification_pending'
  setUser: (user: SessionUser | null, opts?: { isDemo?: boolean; accessToken?: string | null }) => void
  setStatus: (s: SessionState['status']) => void
  switchDemoRole: (role: Role) => void
  signOut: () => void
}

export const useSessionStore = create<SessionState>()(
  persist(
    (set, get) => ({
      user: null,
      accessToken: null,
      isDemo: false,
      status: 'idle',
      setUser: (user, opts) =>
        set({
          user,
          accessToken: opts?.accessToken !== undefined ? opts.accessToken : user ? get().accessToken : null,
          isDemo: opts?.isDemo ?? false,
          status: user ? (user.emailVerified ? 'authenticated' : 'verification_pending') : 'idle',
        }),
      setStatus: (status) => set({ status }),
      switchDemoRole: (role) => {
        const u = get().user
        if (!u || !get().isDemo) return
        set({
          user: {
            ...u,
            roles: [role],
            facilities: role === 'patient' ? [] : [{ facilityId: 'fac-demo-01', facilityName: 'Demo Taluk Hospital (synthetic)', roles: [role] }],
          },
        })
      },
      signOut: () => set({ user: null, accessToken: null, isDemo: false, status: 'idle' }),
    }),
    { name: 'rr-session', storage: createJSONStorage(() => sessionStorage) },
  ),
)

// Register session token provider for FastAPI requests
setTokenProvider(async () => useSessionStore.getState().accessToken)

export function hasRole(user: SessionUser | null, roles: Role[]): boolean {
  return Boolean(user && user.roles.some((r) => roles.includes(r)))
}
