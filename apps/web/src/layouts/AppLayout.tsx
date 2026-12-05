import { Link, Navigate, Outlet, useLocation } from 'react-router'
import { motion } from 'motion/react'
import { ShieldAlert } from 'lucide-react'
import { DesktopSidebar } from '@/components/navigation/DesktopSidebar'
import { MobileDock } from '@/components/navigation/MobileDock'
import { Logo } from '@/components/glass/logo'
import { ResearchPrototypeNotice } from '@/components/feedback/states'
import { ThemeCycleButton } from '@/components/glass/theme-toggle'
import { NativeSelect } from '@/components/ui/input'
import { useSessionStore } from '@/stores/session'
import { useUiStore, type Locale } from '@/stores/ui'
import { LOCALE_LABELS } from '@/lib/i18n'
import { isApiConfigured } from '@/lib/env'
import { pageVariants } from '@/animations/presets'

export function AppLayout() {
  const user = useSessionStore((s) => s.user)
  const accessToken = useSessionStore((s) => s.accessToken)
  const isDemo = useSessionStore((s) => s.isDemo)
  const locale = useUiStore((s) => s.locale)
  const setLocale = useUiStore((s) => s.setLocale)
  const location = useLocation()

  if (!user || (isApiConfigured && !isDemo && !accessToken)) {
    return <Navigate to="/auth/login" replace state={{ from: location.pathname }} />
  }

  return (
    <div className="relative flex min-h-dvh bg-background text-foreground">
      {/* Persistent left sidebar with navigation + language, theme, status & profile controls */}
      <DesktopSidebar />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact mobile-only header (upper desktop bar intentionally removed per user request) */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-background/85 px-4 py-2.5 backdrop-blur-md md:hidden">
          <Link to="/app" className="shrink-0">
            <Logo compact />
          </Link>
          <div className="flex items-center gap-2">
            <NativeSelect
              aria-label="Language"
              value={locale}
              onChange={(e) => setLocale(e.target.value as Locale)}
              className="h-8 w-auto rounded-full px-2.5 py-1 text-xs"
            >
              {(Object.keys(LOCALE_LABELS) as Locale[]).map((code) => (
                <option key={code} value={code}>
                  {LOCALE_LABELS[code]}
                </option>
              ))}
            </NativeSelect>
            <ThemeCycleButton />
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-dock md:px-8 md:py-8 md:pb-12">
          {!isDemo && user.requestedRole && user.requestedRole !== 'patient' && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-warning/30 bg-warning/10 px-3.5 py-2 text-xs text-warning">
              <ShieldAlert className="size-4 shrink-0" aria-hidden />
              <span>
                Requested role (<strong>{user.requestedRole}</strong>) requires server-side verification before elevated permissions are granted.
              </span>
            </div>
          )}

          <motion.div key={location.pathname} variants={pageVariants} initial="initial" animate="animate">
            <Outlet />
          </motion.div>
        </main>

        <footer className="hidden border-t border-border px-8 py-5 text-center md:block">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
            <ResearchPrototypeNotice />
            <div className="flex gap-4">
              <Link to="/legal/terms" className="hover:text-foreground">Terms</Link>
              <Link to="/legal/privacy" className="hover:text-foreground">Privacy</Link>
              <Link to="/legal/ai-limitations" className="hover:text-foreground">AI Limitations</Link>
            </div>
          </div>
        </footer>
      </div>

      <MobileDock />
    </div>
  )
}
