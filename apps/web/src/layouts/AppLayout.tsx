import { Link, Navigate, Outlet, useLocation } from 'react-router'
import { motion } from 'motion/react'
import { Bell, Globe, ShieldAlert, Wifi, WifiOff } from 'lucide-react'
import { DesktopSidebar } from '@/components/navigation/DesktopSidebar'
import { MobileDock } from '@/components/navigation/MobileDock'
import { Logo } from '@/components/glass/logo'
import { DemoBadge, ResearchPrototypeNotice } from '@/components/feedback/states'
import { NativeSelect } from '@/components/ui/input'
import { GlassThemeSwitch, ThemeCycleButton } from '@/components/glass/theme-toggle'
import { useSessionStore } from '@/stores/session'
import { useConnectivityStore } from '@/stores/connectivity'
import { useUiStore, type Locale } from '@/stores/ui'
import { LOCALE_LABELS } from '@/lib/i18n'
import { pageVariants } from '@/animations/presets'
import type { Role } from '@/types/domain'

export function AppLayout() {
  const user = useSessionStore((s) => s.user)
  const isDemo = useSessionStore((s) => s.isDemo)
  const switchDemoRole = useSessionStore((s) => s.switchDemoRole)
  const online = useConnectivityStore((s) => s.online)
  const queued = useConnectivityStore((s) => s.queued)
  const locale = useUiStore((s) => s.locale)
  const setLocale = useUiStore((s) => s.setLocale)
  const location = useLocation()

  // Frontend guard only — backend must still enforce authorisation on every API call.
  if (!user) {
    return <Navigate to="/auth/login" replace state={{ from: location.pathname }} />
  }

  return (
    <div className="relative flex min-h-dvh bg-background text-foreground">
      <DesktopSidebar />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-border bg-background/85 px-3 py-2.5 backdrop-blur-md md:px-7">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Link to="/" className="shrink-0 md:hidden">
              <Logo compact />
            </Link>
            <div className="hidden items-center gap-2 text-xs text-muted-foreground sm:flex">
              {online ? <Wifi className="size-3.5 text-success" aria-hidden /> : <WifiOff className="size-3.5 text-warning" aria-hidden />}
              <span>{online ? 'Connected' : 'Offline mode'}</span>
              {queued > 0 && <span className="font-mono text-primary">· {queued} queued</span>}
            </div>
            {isDemo && <DemoBadge className="shrink-0" />}
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {isDemo && (
              <div className="hidden items-center gap-1.5 sm:flex">
                <label htmlFor="demo-role-switch" className="hidden text-[11px] text-muted-foreground lg:inline">
                  Demo role:
                </label>
                <NativeSelect
                  id="demo-role-switch"
                  value={user.roles[0] ?? 'patient'}
                  onChange={(e) => switchDemoRole(e.target.value as Role)}
                  className="h-8 w-auto rounded-full px-3 pr-8 text-xs"
                >
                  <option value="patient">Patient</option>
                  <option value="clinician">Clinician</option>
                  <option value="chw">CHW</option>
                  <option value="facility_operator">Facility Operator</option>
                  <option value="facility_admin">Facility Admin</option>
                </NativeSelect>
              </div>
            )}

            <div className="flex items-center gap-1">
              <Globe className="hidden size-3.5 text-muted-foreground sm:block" aria-hidden />
              <NativeSelect
                aria-label="Language"
                value={locale}
                onChange={(e) => setLocale(e.target.value as Locale)}
                className="h-8 w-auto rounded-full px-2.5 pr-7 text-xs"
              >
                {(Object.keys(LOCALE_LABELS) as Locale[]).map((code) => (
                  <option key={code} value={code}>
                    {LOCALE_LABELS[code]}
                  </option>
                ))}
              </NativeSelect>
            </div>

            <Link
              to="/app/notifications"
              aria-label="Notifications"
              className="grid size-8 shrink-0 place-items-center rounded-full border border-border text-muted-foreground transition hover:bg-muted hover:text-foreground"
            >
              <Bell className="size-4" />
            </Link>

            <div className="sm:hidden">
              <ThemeCycleButton />
            </div>
            <div className="hidden sm:block md:hidden">
              <GlassThemeSwitch />
            </div>
          </div>
        </header>

        {/* Main workspace content */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-dock md:px-8 md:pb-10">
          {!isDemo && user.requestedRole && user.requestedRole !== 'patient' && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-warning/30 bg-warning/10 px-3.5 py-2 text-xs text-warning">
              <ShieldAlert className="size-4 shrink-0" aria-hidden />
              <span>
                Requested role (<strong>{user.requestedRole}</strong>) is pending server-side authorisation. Frontend guards do not replace backend access checks.
              </span>
            </div>
          )}

          <motion.div key={location.pathname} variants={pageVariants} initial="initial" animate="animate">
            <Outlet />
          </motion.div>
        </main>

        <footer className="hidden border-t border-border px-8 py-4 text-center md:block">
          <ResearchPrototypeNotice />
        </footer>
      </div>

      <MobileDock />
    </div>
  )
}
