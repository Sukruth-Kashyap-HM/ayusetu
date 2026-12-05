import * as React from 'react'
import { Link } from 'react-router'
import { Bell, CalendarClock, CheckCircle2, Globe, Palette, Pill, Settings, Target, Trash2, UserRound } from 'lucide-react'
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { NativeSelect, Label } from '@/components/ui/input'
import { PageHeader, SourceBadge } from '@/components/feedback/states'
import { useFollowUps, useGoals, useMedications, useNotifications } from '@/services/queries'
import { useSessionStore } from '@/stores/session'
import { useUiStore, type Locale, type ThemePref } from '@/stores/ui'
import { LOCALE_LABELS } from '@/lib/i18n'
import { clearOfflineQueue } from '@/services/offline/queue'
import { formatDateTime } from '@/lib/utils'
import type { Role } from '@/types/domain'
import { toast } from 'sonner'

export function AppointmentsPage() {
  const followups = useFollowUps()
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Personal Schedule"
        title="Appointments & Follow-up Reminders"
        badge={<SourceBadge source={followups.data?.source} />}
        actions={
          <Button size="sm" asChild>
            <Link to="/app/communitycare">Manage in CommunityCare</Link>
          </Button>
        }
      />
      <div className="grid gap-4 md:grid-cols-2">
        {(followups.data?.data ?? []).map((f) => (
          <Panel key={f.id}>
            <PanelBody className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                  <CalendarClock className="size-5" aria-hidden />
                </span>
                <div>
                  <p className="font-semibold">{f.title}</p>
                  <p className="text-xs text-muted-foreground">{f.facility ?? 'Personal reminder'} · {formatDateTime(f.dueAt)}</p>
                </div>
              </div>
              <Badge tone={f.status === 'done' ? 'success' : 'primary'}>{f.status}</Badge>
            </PanelBody>
          </Panel>
        ))}
      </div>
    </div>
  )
}

export function GoalsPage() {
  const goals = useGoals()
  const meds = useMedications()
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Daily Continuity" title="Health Goals & Medication Records" badge={<SourceBadge source={goals.data?.source} />} />
      <div className="grid gap-5 md:grid-cols-2">
        <Panel>
          <PanelHeader icon={<Target />} title="Daily Goals" />
          <PanelBody className="space-y-3 text-xs">
            {(goals.data?.data ?? []).map((g) => (
              <div key={g.id} className="flex items-center justify-between rounded-xl border border-border p-3">
                <span className="font-semibold">{g.label}</span>
                <span className="font-mono text-primary">{g.progress} / {g.target} {g.unit}</span>
              </div>
            ))}
          </PanelBody>
        </Panel>
        <Panel>
          <PanelHeader icon={<Pill />} title="Medications & Reminders" />
          <PanelBody className="space-y-3 text-xs">
            {(meds.data?.data ?? []).map((m) => (
              <div key={m.id} className="rounded-xl border border-border p-3">
                <p className="font-semibold">{m.name}</p>
                <p className="text-muted-foreground">{m.schedule} · {m.prescribedBy}</p>
              </div>
            ))}
          </PanelBody>
        </Panel>
      </div>
    </div>
  )
}

export function NotificationsPage() {
  const notifs = useNotifications()
  const [readMap, setReadMap] = React.useState<Record<string, boolean>>({})
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Inbox"
        title="Notifications"
        badge={<SourceBadge source={notifs.data?.source} />}
        actions={
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              const all: Record<string, boolean> = {}
              notifs.data?.data.forEach((n) => { all[n.id] = true })
              setReadMap(all)
            }}
          >
            <CheckCircle2 /> Mark all read
          </Button>
        }
      />
      <div className="space-y-2.5">
        {(notifs.data?.data ?? []).map((n) => {
          const isRead = readMap[n.id] || n.read
          return (
            <Panel key={n.id}>
              <PanelBody className="flex items-start justify-between gap-4 py-4">
                <div className="flex items-start gap-3">
                  <Bell className={`mt-0.5 size-4 shrink-0 ${isRead ? 'text-muted-foreground' : 'text-primary'}`} aria-hidden />
                  <div>
                    <p className="text-sm font-semibold">{n.title}</p>
                    <p className="text-xs text-muted-foreground">{n.body}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">{formatDateTime(n.createdAt)}</p>
                  </div>
                </div>
                {!isRead && <Badge tone="primary">New</Badge>}
              </PanelBody>
            </Panel>
          )
        })}
      </div>
    </div>
  )
}

export function ProfilePage() {
  const user = useSessionStore((s) => s.user)
  const isDemo = useSessionStore((s) => s.isDemo)
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Identity" title="User Profile" badge={isDemo ? <SourceBadge source="demo" /> : undefined} />
      <Panel className="max-w-xl">
        <PanelHeader icon={<UserRound />} title={user?.displayName ?? 'User'} description={user?.email} />
        <PanelBody className="space-y-3 text-xs">
          <div className="flex justify-between border-b border-border pb-2">
            <span className="text-muted-foreground">Authorised roles</span>
            <span className="font-mono font-semibold">{user?.roles.join(', ')}</span>
          </div>
          <div className="flex justify-between border-b border-border pb-2">
            <span className="text-muted-foreground">Email verified</span>
            <span>{user?.emailVerified ? 'Yes' : 'Pending'}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Facility memberships</span>
            <span>{user?.facilities.map((f) => f.facilityName).join(', ') || 'Personal account'}</span>
          </div>
        </PanelBody>
      </Panel>
    </div>
  )
}

export function SettingsPage() {
  const theme = useUiStore((s) => s.theme)
  const setTheme = useUiStore((s) => s.setTheme)
  const locale = useUiStore((s) => s.locale)
  const setLocale = useUiStore((s) => s.setLocale)
  const sidebarCollapsed = useUiStore((s) => s.sidebarCollapsed)
  const setSidebarCollapsed = useUiStore((s) => s.setSidebarCollapsed)
  const user = useSessionStore((s) => s.user)
  const isDemo = useSessionStore((s) => s.isDemo)
  const switchDemoRole = useSessionStore((s) => s.switchDemoRole)

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Preferences" title="Application Settings" />
      <div className="grid gap-5 md:grid-cols-2">
        <Panel>
          <PanelHeader icon={<Palette />} title="Appearance & Navigation" />
          <PanelBody className="space-y-4 text-xs">
            <div className="space-y-1">
              <Label htmlFor="pref-theme">Theme</Label>
              <NativeSelect id="pref-theme" value={theme} onChange={(e) => setTheme(e.target.value as ThemePref)}>
                <option value="dark">Dark (Obsidian Teal)</option>
                <option value="light">Light (Pearl White)</option>
                <option value="system">System preference</option>
              </NativeSelect>
            </div>
            <div className="space-y-1">
              <Label htmlFor="pref-sidebar">Desktop sidebar default</Label>
              <NativeSelect id="pref-sidebar" value={sidebarCollapsed ? 'collapsed' : 'expanded'} onChange={(e) => setSidebarCollapsed(e.target.value === 'collapsed')}>
                <option value="expanded">Expanded</option>
                <option value="collapsed">Collapsed icon rail</option>
              </NativeSelect>
            </div>
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader icon={<Globe />} title="Language & Offline Storage" />
          <PanelBody className="space-y-4 text-xs">
            <div className="space-y-1">
              <Label htmlFor="pref-locale">Interface language</Label>
              <NativeSelect id="pref-locale" value={locale} onChange={(e) => setLocale(e.target.value as Locale)}>
                {(Object.keys(LOCALE_LABELS) as Locale[]).map((code) => (
                  <option key={code} value={code}>
                    {LOCALE_LABELS[code]}
                  </option>
                ))}
              </NativeSelect>
            </div>
            {isDemo && (
              <div className="space-y-1">
                <Label htmlFor="pref-demo-role">Active demo role</Label>
                <NativeSelect id="pref-demo-role" value={user?.roles[0] ?? 'patient'} onChange={(e) => switchDemoRole(e.target.value as Role)}>
                  <option value="patient">Patient</option>
                  <option value="clinician">Clinician</option>
                  <option value="chw">Community Health Worker</option>
                  <option value="facility_operator">Facility Operator</option>
                  <option value="facility_admin">Facility Admin</option>
                </NativeSelect>
              </div>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={async () => {
                await clearOfflineQueue()
                toast.info('Local IndexedDB offline queue cleared.')
              }}
            >
              <Trash2 /> Clear local IndexedDB queue
            </Button>
          </PanelBody>
        </Panel>

        <Panel className="md:col-span-2">
          <PanelHeader icon={<Settings />} title="PWA & Environment Readiness" />
          <PanelBody className="text-xs text-muted-foreground">
            Service worker caches static UI assets only; authenticated medical payloads are never cached in HTTP CacheStorage.
          </PanelBody>
        </Panel>
      </div>
    </div>
  )
}
