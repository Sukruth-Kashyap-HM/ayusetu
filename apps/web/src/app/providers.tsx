import * as React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MotionConfig } from 'motion/react'
import { Toaster } from 'sonner'
import { TooltipProvider } from '@/components/ui/primitives'
import { useApplyTheme } from '@/hooks/use-media'
import { bindConnectivity } from '@/stores/connectivity'
import { useGlobalPageTranslator } from '@/lib/auto-translate'
import { ApiError } from '@/services/api/client'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
      retry: (count, err) => {
        if (err instanceof ApiError && !err.retryable) return false
        return count < 2
      },
    },
  },
})

function RuntimeEffects() {
  const theme = useApplyTheme()
  useGlobalPageTranslator()
  React.useEffect(() => {
    bindConnectivity()
  }, [])
  return <Toaster theme={theme} position="top-right" richColors closeButton />
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <TooltipProvider delayDuration={150}>
          <RuntimeEffects />
          {children}
        </TooltipProvider>
      </MotionConfig>
    </QueryClientProvider>
  )
}
