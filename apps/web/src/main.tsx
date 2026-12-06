import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import { ClerkProvider } from '@clerk/clerk-react'
import { Workbox } from 'workbox-window'
import { AppProviders } from '@/app/providers'
import { router } from '@/routes/router'
import { env, isClerkConfigured } from '@/lib/env'
import '@/styles/globals.css'

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  const wb = new Workbox('/sw.js')
  wb.register().catch(() => undefined)
}

const appTree = (
  <AppProviders>
    <RouterProvider router={router} />
  </AppProviders>
)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isClerkConfigured ? <ClerkProvider publishableKey={env.clerkPublishableKey}>{appTree}</ClerkProvider> : appTree}
  </StrictMode>,
)
