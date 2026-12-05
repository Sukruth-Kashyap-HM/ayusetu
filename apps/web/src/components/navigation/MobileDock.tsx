import * as React from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router'
import { motion } from 'motion/react'
import { FolderHeart, Home, Plus, Radio, UserRound } from 'lucide-react'
import { SCAN_SHEET_ACTIONS } from './nav-items'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { useT } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { springSnappy } from '@/animations/presets'

/**
 * Floating pill-shaped mobile navigation dock (inspired by the floating-button
 * bottom nav reference). Active destination lifts into a glowing Aurora Cyan
 * circle above the glass pill; central Scan action opens the capture bottom sheet.
 */
export function MobileDock() {
  const t = useT()
  const location = useLocation()
  const navigate = useNavigate()
  const [scanOpen, setScanOpen] = React.useState(false)

  const destinations = [
    { id: 'home', to: '/app', label: t('dock.home'), icon: Home, match: (p: string) => p === '/app' },
    { id: 'records', to: '/app/healthbridge', label: t('dock.records'), icon: FolderHeart, match: (p: string) => p.startsWith('/app/healthbridge') },
    { id: 'scan', to: '#scan', label: t('dock.scan'), icon: Plus, match: () => scanOpen },
    { id: 'carelink', to: '/app/carelink', label: t('dock.carelink'), icon: Radio, match: (p: string) => p.startsWith('/app/carelink') },
    { id: 'profile', to: '/app/profile', label: t('dock.profile'), icon: UserRound, match: (p: string) => p.startsWith('/app/profile') },
  ] as const

  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 bottom-0 z-30 h-24 bg-gradient-to-t from-background via-background/80 to-transparent md:hidden"
      />
      <nav
        aria-label="Mobile quick navigation"
        className="pointer-events-none fixed inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 flex justify-center px-3 md:hidden"
      >
        <div className="glass-strong pointer-events-auto relative grid h-16 w-full max-w-md grid-cols-5 items-center rounded-full bg-card-solid/95 px-2 shadow-[0_20px_50px_-12px_rgba(0,0,0,0.72)]">
          {destinations.map((dest) => {
            const Icon = dest.icon
            const active = dest.match(location.pathname)
            const isScan = dest.id === 'scan'

            const content = (
              <div className="relative flex h-full w-full flex-col items-center justify-center">
                {active && (
                  <motion.span
                    layoutId="mobile-dock-notch"
                    transition={springSnappy}
                    aria-hidden
                    className="absolute -top-3 h-5 w-14 rounded-t-full bg-background/85 backdrop-blur-md"
                  />
                )}
                <motion.span
                  animate={{ y: active ? -16 : isScan ? -4 : 0, scale: active ? 1.08 : 1 }}
                  transition={springSnappy}
                  className={cn(
                    'relative z-10 grid size-10 place-items-center rounded-full transition-colors',
                    active
                      ? 'bg-aurora text-obsidian shadow-[0_0_24px_rgba(55,216,197,0.65)] ring-4 ring-background'
                      : isScan
                        ? 'bg-primary/20 text-primary ring-1 ring-primary/40'
                        : 'text-muted-foreground',
                  )}
                >
                  <Icon className="size-5" aria-hidden />
                </motion.span>
                <span className={cn('mt-0.5 text-[10px] font-medium', active ? 'text-primary -mt-2' : 'text-muted-foreground')}>
                  {dest.label}
                </span>
              </div>
            )

            if (isScan) {
              return (
                <button
                  key={dest.id}
                  type="button"
                  onClick={() => setScanOpen(true)}
                  aria-label={dest.label}
                  className="h-full min-w-[44px] focus-visible:outline-none"
                >
                  {content}
                </button>
              )
            }

            return (
              <NavLink
                key={dest.id}
                to={dest.to}
                aria-label={dest.label}
                className="h-full min-w-[44px] focus-visible:outline-none"
              >
                {content}
              </NavLink>
            )
          })}
        </div>
      </nav>

      {/* Scan & Upload bottom sheet */}
      <Dialog open={scanOpen} onOpenChange={setScanOpen}>
        <DialogContent side="bottom" title="Scan or Upload" description="Choose an imaging, wound photo, or medical document workflow.">
          <div className="space-y-2">
            {SCAN_SHEET_ACTIONS.map((action) => {
              const Icon = action.icon
              return (
                <button
                  key={action.to}
                  type="button"
                  onClick={() => {
                    setScanOpen(false)
                    navigate(action.to)
                  }}
                  className="flex w-full items-center gap-3.5 rounded-2xl border border-border bg-background/60 p-3.5 text-left transition hover:border-primary/40 hover:bg-primary/5"
                >
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/12 text-primary">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <div>
                    <p className="text-sm font-semibold">{action.title}</p>
                    <p className="text-xs text-muted-foreground">{action.subtitle}</p>
                  </div>
                </button>
              )
            })}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
