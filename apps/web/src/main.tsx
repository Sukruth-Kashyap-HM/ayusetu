import * as React from 'react'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import { ClerkProvider, useAuth, useClerk, useUser } from '@clerk/react'
import { Workbox } from 'workbox-window'
import { AppProviders } from '@/app/providers'
import { router } from '@/routes/router'
import { env, isApiConfigured, isClerkConfigured } from '@/lib/env'
import { api } from '@/services/api/endpoints'
import { useSessionStore } from '@/stores/session'
import '@/styles/globals.css'

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  const wb = new Workbox('/sw.js')
  wb.register().catch(() => undefined)
}

function ClerkSessionBridge() {
  const { getToken } = useAuth()
  const { isLoaded, isSignedIn, user: clerkUser } = useUser()
  const { signOut: clerkSignOut } = useClerk()
  const syncedIdRef = React.useRef<string | null>(null)

  React.useEffect(() => {
    ;(window as unknown as { __ayusethuClerkSignOut?: () => Promise<void> }).__ayusethuClerkSignOut = async () => {
      syncedIdRef.current = null
      sessionStorage.removeItem('ayusethu.authMethod')
      await clerkSignOut().catch(() => undefined)
    }
    return () => {
      delete (window as unknown as { __ayusethuClerkSignOut?: () => Promise<void> }).__ayusethuClerkSignOut
    }
  }, [clerkSignOut])

  React.useEffect(() => {
    if (!isLoaded || !isSignedIn || !clerkUser?.id || !isApiConfigured) return
    const clerkEmail = (clerkUser.primaryEmailAddress?.emailAddress ?? '').toLowerCase()
    const current = useSessionStore.getState()
    if (current.accessToken && current.user?.email?.toLowerCase() === clerkEmail && syncedIdRef.current === clerkUser.id) {
      return
    }
    if (syncedIdRef.current === clerkUser.id && current.accessToken) return
    syncedIdRef.current = clerkUser.id
    void (async () => {
      try {
        const sessionToken = await getToken().catch(() => null)
        const res = await api.auth.clerkExchange({
          clerk_user_id: clerkUser.id,
          full_name: clerkUser.fullName ?? undefined,
          email: clerkEmail || undefined,
          session_token: sessionToken ?? undefined,
        })
        useSessionStore.getState().setUser(res.user, { accessToken: res.accessToken, isDemo: false })
        if (window.location.pathname.startsWith('/auth')) {
          void router.navigate('/app')
        }
      } catch {
        syncedIdRef.current = null
      }
    })()
  }, [isLoaded, isSignedIn, clerkUser, getToken])

  return null
}

const appTree = (
  <AppProviders>
    <RouterProvider router={router} />
  </AppProviders>
)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isClerkConfigured ? (
      <ClerkProvider publishableKey={env.clerkPublishableKey}>
        <ClerkSessionBridge />
        {appTree}
      </ClerkProvider>
    ) : (
      appTree
    )}
  </StrictMode>,
)
