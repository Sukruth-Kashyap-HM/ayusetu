import * as React from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router'
import { motion } from 'motion/react'
import {
  Bell,
  ChevronDown,
  Globe,
  ShieldAlert,
  UserRound,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { DesktopSidebar } from '@/components/navigation/DesktopSidebar'
import { MobileDock } from '@/components/navigation/MobileDock'
import { Logo } from '@/components/glass/logo'
import { DemoBadge, ResearchPrototypeNotice } from '@/components/feedback/states'
import { NativeSelect } from '@/components/ui/input'
import { GlassThemeSwitch, ThemeCycleButton } from '@/components/glass/theme-toggle'
import { useSessionStore } from '@/stores/session'
import { useConnectivityStore } from '@/stores/connectivity'
import { useUiStore, type Locale } from '@/stores/ui'
import { LOCALE_LABELS, useT } from '@/lib/i18n'
import { pageVariants } from '@/animations/presets'
import type { Role } from '@/types/domain'

function NavDropdown({
  label,
  items,
}: {
  label: string
  items: { to: string; label: string; desc?: string }[]
}) {
  const [open, setOpen] = React.useState(false)
  const ref = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium text-muted-foreground transition hover:bg-muted/80 hover:text-foreground"
      >
        <span>{label}</span>
        <ChevronDown className={`size-3.5 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open && (
        <div className="glass-strong absolute left-0 top-11 z-50 w-64 rounded-2xl p-2 shadow-2xl">
          {items.map((it) => (
            <Link
              key={it.to}
              to={it.to}
              onClick={() => setOpen(false)}
              className="block rounded-xl px-3 py-2 transition hover:bg-muted"
            >
              <p className="text-xs font-semibold text-foreground">{it.label}</p>
              {it.desc && <p className="text-[11px] text-muted-foreground">{it.desc}</p>}
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

export function AppLayout() {
  const t = useT()
  const user = useSessionStore((s) => s.user)
  const isDemo = useSessionStore((s) => s.isDemo)
  const switchDemoRole = useSessionStore((s) => s.switchDemoRole)
  const online = useConnectivityStore((s) => s.online)
  const queued = useConnectivityStore((s) => s.queued)
  const locale = useUiStore((s) => s.locale)
  const setLocale = useUiStore((s) => s.setLocale)
  const location = useLocation()
  const navigate = useNavigate()

  if (!user) {
    return <Navigate to="/auth/login" replace state={{ from: location.pathname }} />
  }

  const isDashboardHero = location.pathname === '/app'

  return (
    <div className="relative flex min-h-dvh bg-background text-foreground">
      {/* Expandable sidebar shown on detailed clinical/module workspaces */}
      {!isDashboardHero && <DesktopSidebar />}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Floating Pill-Shaped Glass Navigation (§51.4) */}
        <header className="sticky top-0 z-30 px-3 pt-3 md:px-6">
          <div className="glass-strong mx-auto flex max-w-7xl items-center justify-between gap-2 rounded-full px-3.5 py-2 md:px-5">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <Link to="/app" className="shrink-0">
                <Logo compact={!isDashboardHero} />
              </Link>

              {/* Floating pill nav links (desktop) */}
              <nav aria-label="Workspace navigation" className="hidden items-center gap-0.5 lg:flex">
                <NavLink
                  to="/app"
                  end
                  className={({ isActive }) =>
                    `rounded-full px-3 py-1.5 text-xs font-medium transition ${isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted/80 hover:text-foreground'}`
                  }
                >
                  {t('nav.overview')}
                </NavLink>

                <NavDropdown
                  label={t('nav.medicalIntelligence')}
                  items={[
                    { to: '/app/woundlens', label: t('nav.woundlens'), desc: 'Camera capture & U-Net docs' },
                    { to: '/app/radiology', label: t('nav.radiology'), desc: 'Chest X-ray, CT/MRI routing' },
                    { to: '/app/viewer', label: t('nav.viewer'), desc: 'OHIF / Cornerstone3D boundary' },
                    { to: '/app/assistant', label: t('nav.assistant'), desc: 'Ephemeral grounded explanation' },
                  ]}
                />

                <NavLink
                  to="/app/healthbridge"
                  className={({ isActive }) =>
                    `rounded-full px-3 py-1.5 text-xs font-medium transition ${isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted/80 hover:text-foreground'}`
                  }
                >
                  Health Records
                </NavLink>

                <NavDropdown
                  label={t('nav.connectedCare')}
                  items={[
                    { to: '/app/carelink', label: t('nav.carelink'), desc: 'Resumable SHA-256 relay & QR' },
                    { to: '/app/specialists', label: t('nav.specialists'), desc: 'Opt-in verified specialists' },
                    { to: '/app/clinician', label: t('nav.clinician'), desc: 'Specialist review queue' },
                    { to: '/app/facility', label: t('nav.facility'), desc: 'Facility ops & audit trail' },
                  ]}
                />

                <NavDropdown
                  label="Healthcare Support"
                  items={[
                    { to: '/app/schemebridge', label: t('nav.schemebridge'), desc: 'Government health schemes' },
                    { to: '/app/communitycare', label: t('nav.communitycare'), desc: 'Follow-ups & grievances' },
                    { to: '/app/appointments', label: t('nav.appointments'), desc: 'Schedules & referrals' },
                    { to: '/app/privacy', label: t('nav.privacy'), desc: 'Consents, export & security' },
                  ]}
                />
              </nav>

              {isDemo && <DemoBadge className="shrink-0" />}
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <div className="hidden items-center gap-1.5 text-[11px] text-muted-foreground xl:flex">
                {online ? <Wifi className="size-3.5 text-success" aria-hidden /> : <WifiOff className="size-3.5 text-warning" aria-hidden />}
                {queued > 0 && <span className="font-mono text-primary">{queued}q</span>}
              </div>

              {isDemo && (
                <NativeSelect
                  aria-label="Demo role"
                  value={user.roles[0] ?? 'patient'}
                  onChange={(e) => switchDemoRole(e.target.value as Role)}
                  className="hidden h-8 w-auto rounded-full px-3 py-1 text-xs sm:block"
                >
                  <option value="patient">Patient</option>
                  <option value="clinician">Clinician</option>
                  <option value="chw">CHW</option>
                  <option value="facility_operator">Facility Op</option>
                  <option value="facility_admin">Facility Admin</option>
                </NativeSelect>
              )}

              <div className="flex items-center gap-1">
                <Globe className="hidden size-3.5 text-muted-foreground md:block" aria-hidden />
                <NativeSelect
                  aria-label="Language"
                  value={locale}
                  onChange={(e) => setLocale(e.target.value as Locale)}
                  className="h-8 w-auto rounded-full px-3 py-1 text-xs"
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

              <button
                type="button"
                onClick={() => navigate('/app/profile')}
                aria-label="Profile"
                className="hidden size-8 shrink-0 place-items-center rounded-full border border-border text-muted-foreground transition hover:bg-muted hover:text-foreground sm:grid"
              >
                <UserRound className="size-4" />
              </button>

              <div className="sm:hidden">
                <ThemeCycleButton />
              </div>
              <div className="hidden sm:block">
                <GlassThemeSwitch />
              </div>
            </div>
          </div>
        </header>

        {/* Main workspace content */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-dock md:px-8 md:pb-12">
          {!isDemo && user.requestedRole && user.requestedRole !== 'patient' && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-warning/30 bg-warning/10 px-3.5 py-2 text-xs text-warning">
              <ShieldAlert className="size-4 shrink-0" aria-hidden />
              <span>
                Requested role (<strong>{user.requestedRole}</strong>) requires server-side facility verification before elevated clinical permissions are granted.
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
