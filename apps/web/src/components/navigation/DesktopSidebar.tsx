import * as React from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router'
import { motion } from 'motion/react'
import { ChevronLeft, ChevronRight, LogOut, Search, Wifi, WifiOff } from 'lucide-react'
import { NAV_GROUPS, SCAN_SHEET_ACTIONS } from './nav-items'
import { Logo } from '@/components/glass/logo'
import { ThemeCycleButton } from '@/components/glass/theme-toggle'
import { Tooltip } from '@/components/ui/primitives'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Kbd } from '@/components/ui/panel'
import { useUiStore } from '@/stores/ui'
import { useSessionStore } from '@/stores/session'
import { useConnectivityStore } from '@/stores/connectivity'
import { useNotifications } from '@/services/queries'
import { useT } from '@/lib/i18n'
import { cn, initials } from '@/lib/utils'
import { springSnappy, springSmooth } from '@/animations/presets'
import { signOutFirebase } from '@/services/auth/firebase'
import { api } from '@/services/api/endpoints'
import { isApiConfigured } from '@/lib/env'

export function DesktopSidebar() {
  const collapsed = useUiStore((s) => s.sidebarCollapsed)
  const toggleSidebar = useUiStore((s) => s.toggleSidebar)
  const user = useSessionStore((s) => s.user)
  const signOut = useSessionStore((s) => s.signOut)
  const online = useConnectivityStore((s) => s.online)
  const quality = useConnectivityStore((s) => s.quality)
  const queued = useConnectivityStore((s) => s.queued)
  const notifQuery = useNotifications()
  const unreadCount = notifQuery.data?.data.filter((n) => !n.read).length ?? 0

  const t = useT()
  const location = useLocation()
  const navigate = useNavigate()
  const [cmdOpen, setCmdOpen] = React.useState(false)
  const [query, setQuery] = React.useState('')

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCmdOpen((v) => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const allItems = React.useMemo(
    () =>
      NAV_GROUPS.flatMap((g) =>
        g.items.map((it) => ({
          ...it,
          label: t(it.key),
          group: t(g.groupKey),
        })),
      ),
    [t],
  )

  const filteredCmd = React.useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return allItems
    return allItems.filter((it) => it.label.toLowerCase().includes(q) || it.group.toLowerCase().includes(q))
  }, [allItems, query])

  const handleSignOut = async () => {
    if (isApiConfigured) {
      await api.auth.logout().catch(() => undefined)
    }
    await signOutFirebase()
    signOut()
    navigate('/auth/login')
  }

  const connLabel = !online ? t('common.offline') : quality === 'degraded' ? t('common.degraded') : t('common.online')

  return (
    <>
      <motion.aside
        aria-label="Primary application sidebar"
        initial={false}
        animate={{ width: collapsed ? 76 : 264 }}
        transition={springSmooth}
        className="glass-strong sticky top-3 z-30 m-3 hidden h-[calc(100dvh-1.5rem)] shrink-0 flex-col rounded-[1.5rem] p-3 md:flex"
      >
        {/* Top brand + collapse button */}
        <div className={cn('flex items-center', collapsed ? 'justify-center' : 'justify-between px-1')}>
          <NavLink to="/" className="rounded-xl focus-visible:outline-none">
            <Logo compact={collapsed} />
          </NavLink>
          {!collapsed && (
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label="Collapse sidebar"
              className="grid size-8 place-items-center rounded-xl text-muted-foreground transition hover:bg-muted hover:text-foreground"
            >
              <ChevronLeft className="size-4" />
            </button>
          )}
        </div>

        {collapsed && (
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label="Expand sidebar"
            className="mx-auto mt-2 grid size-8 place-items-center rounded-xl text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            <ChevronRight className="size-4" />
          </button>
        )}

        {/* Search / Command bar */}
        <div className="mt-3">
          <Tooltip content="Quick search (Ctrl+K)" disabled={!collapsed}>
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              aria-label="Open quick navigation search"
              className={cn(
                'flex h-9 w-full items-center gap-2 rounded-xl border border-border bg-background/40 px-2.5 text-xs text-muted-foreground transition hover:border-primary/40 hover:text-foreground',
                collapsed && 'justify-center px-0',
              )}
            >
              <Search className="size-3.5 shrink-0" aria-hidden />
              {!collapsed && (
                <>
                  <span className="flex-1 text-left">{t('common.search')}…</span>
                  <Kbd>⌘K</Kbd>
                </>
              )}
            </button>
          </Tooltip>
        </div>

        {/* Navigation sections */}
        <nav className="mt-3 flex-1 space-y-4 overflow-y-auto pr-0.5 scrollbar-thin">
          {NAV_GROUPS.map((group) => (
            <div key={group.groupKey}>
              {!collapsed && <p className="eyebrow mb-1.5 px-2.5 text-[10px]">{t(group.groupKey)}</p>}
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon
                  const label = t(item.key)
                  const active = item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)
                  const showDot =
                    (item.to === '/app/notifications' && unreadCount > 0) ||
                    (item.to === '/app/carelink' && queued > 0)

                  return (
                    <li key={item.to}>
                      <Tooltip content={label} disabled={!collapsed}>
                        <NavLink
                          to={item.to}
                          end={item.end}
                          aria-label={label}
                          className={cn(
                            'group relative flex h-9 items-center gap-2.5 rounded-xl px-2.5 text-[13px] font-medium transition-colors',
                            collapsed && 'justify-center px-0',
                            active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
                          )}
                        >
                          {active && (
                            <motion.span
                              layoutId="sidebar-active-pill"
                              transition={springSnappy}
                              className="absolute inset-0 rounded-xl border border-primary/30 bg-primary/12 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
                            />
                          )}
                          <span className="relative z-10 flex items-center gap-2.5">
                            <Icon className={cn('size-4 shrink-0', active && 'text-primary')} aria-hidden />
                            {!collapsed && <span className="truncate">{label}</span>}
                          </span>
                          {showDot && (
                            <span
                              className={cn(
                                'relative z-10 ml-auto size-2 rounded-full bg-aurora',
                                collapsed && 'absolute right-2 top-2 ml-0',
                              )}
                              aria-hidden
                            />
                          )}
                        </NavLink>
                      </Tooltip>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </nav>

        {/* Bottom status, theme, user profile */}
        <div className="mt-3 space-y-2 border-t border-border pt-3">
          <Tooltip content={`${connLabel}${queued ? ` · ${queued} queued` : ''}`} disabled={!collapsed}>
            <div
              className={cn(
                'flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-[11px] font-medium',
                collapsed && 'justify-center px-0',
                !online ? 'bg-warning/10 text-warning' : 'bg-success/10 text-success',
              )}
            >
              {online ? <Wifi className="size-3.5 shrink-0" aria-hidden /> : <WifiOff className="size-3.5 shrink-0" aria-hidden />}
              {!collapsed && (
                <span className="truncate">
                  {connLabel}
                  {queued > 0 ? ` · ${queued} queued` : ''}
                </span>
              )}
            </div>
          </Tooltip>

          <div className={cn('flex items-center', collapsed ? 'justify-center' : 'justify-between')}>
            <Tooltip content={t('common.theme')} disabled={!collapsed}>
              <div>
                <ThemeCycleButton expanded={!collapsed} />
              </div>
            </Tooltip>
          </div>

          <div className={cn('flex items-center gap-2.5 rounded-xl bg-muted/40 p-2', collapsed && 'justify-center p-1.5')}>
            <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/20 font-display text-xs font-semibold text-primary">
              {initials(user?.displayName || 'RR')}
            </div>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold">{user?.displayName || 'Guest'}</p>
                <p className="truncate font-mono text-[10px] uppercase text-muted-foreground">{user?.roles[0] ?? 'patient'}</p>
              </div>
            )}
            {!collapsed && (
              <button
                type="button"
                onClick={handleSignOut}
                aria-label={t('common.signOut')}
                className="grid size-7 place-items-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground"
              >
                <LogOut className="size-3.5" />
              </button>
            )}
          </div>
        </div>
      </motion.aside>

      {/* Command quick-jump dialog */}
      <Dialog open={cmdOpen} onOpenChange={setCmdOpen}>
        <DialogContent title="Quick Navigation" description="Jump to any AYUSETHU module or capture workflow.">
          <Input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter modules (e.g. CareLink, WoundLens, SchemeBridge)…"
          />
          <div className="mt-3 max-h-64 space-y-1 overflow-y-auto scrollbar-thin">
            {filteredCmd.map((it) => {
              const Icon = it.icon
              return (
                <button
                  key={it.to}
                  type="button"
                  onClick={() => {
                    navigate(it.to)
                    setCmdOpen(false)
                    setQuery('')
                  }}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition hover:bg-muted"
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="size-4 text-primary" aria-hidden />
                    <span>{it.label}</span>
                  </span>
                  <span className="text-[11px] text-muted-foreground">{it.group}</span>
                </button>
              )
            })}
            {filteredCmd.length === 0 && <p className="py-4 text-center text-xs text-muted-foreground">No matching module.</p>}
          </div>
          <div className="mt-4 border-t border-border pt-3">
            <p className="eyebrow mb-2 text-[10px]">Quick capture</p>
            <div className="flex flex-wrap gap-1.5">
              {SCAN_SHEET_ACTIONS.slice(0, 3).map((act) => (
                <button
                  key={act.to}
                  type="button"
                  onClick={() => {
                    navigate(act.to)
                    setCmdOpen(false)
                  }}
                  className="rounded-full border border-border px-3 py-1 text-xs hover:border-primary/50 hover:text-primary"
                >
                  {act.title}
                </button>
              ))}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
