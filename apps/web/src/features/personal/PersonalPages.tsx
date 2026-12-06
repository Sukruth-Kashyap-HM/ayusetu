import * as React from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  Activity,
  Bell,
  CalendarClock,
  CheckCircle2,
  Globe,
  Palette,
  Pill,
  Plus,
  Settings,
  Target,
  Trash2,
  UserRound,
  Wifi,
} from 'lucide-react'
import { Panel, PanelBody, PanelHeader, Mono } from '@/components/ui/panel'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input, NativeSelect, Label } from '@/components/ui/input'
import { EmptyState, PageHeader, SourceBadge } from '@/components/feedback/states'
import { qk, useAppointments, useFollowUps, useGoals, useMedications, useNotifications } from '@/services/queries'
import { api } from '@/services/api/endpoints'
import { describeError } from '@/services/api/client'
import { getApiBaseUrl, getWsBaseUrl, setApiBaseUrlOverride } from '@/lib/env'
import { useSessionStore } from '@/stores/session'
import { useUiStore, type Locale, type ThemePref } from '@/stores/ui'
import { LOCALE_LABELS, useT } from '@/lib/i18n'
import { GoalCalendar } from './GoalCalendar'
import { clearOfflineQueue } from '@/services/offline/queue'
import { formatDateTime } from '@/lib/utils'
import type { Role } from '@/types/domain'
import { toast } from 'sonner'

export function AppointmentsPage() {
  const t = useT()
  const qc = useQueryClient()
  const isDemo = useSessionStore((s) => s.isDemo)
  const appts = useAppointments()
  const followups = useFollowUps()

  const [title, setTitle] = React.useState('')
  const [dateStr, setDateStr] = React.useState(() => new Date(Date.now() + 86_400_000).toISOString().slice(0, 16))
  const [notes, setNotes] = React.useState('')

  const createAppt = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isDemo) {
      toast.info('Sign in with a real account to save appointment requests.')
      return
    }
    try {
      await api.appointments.create({ title, scheduled_for: new Date(dateStr).toISOString(), notes })
      await qc.invalidateQueries({ queryKey: qk.appointments })
      await qc.invalidateQueries({ queryKey: qk.notifications })
      setTitle('')
      setNotes('')
      toast.success('Appointment request saved.')
    } catch (err) {
      toast.error(describeError(err))
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t('personal.appointmentsEyebrow')}
        title={t('personal.appointmentsTitle')}
        badge={<SourceBadge source={appts.data?.source ?? followups.data?.source} />}
      />

      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        <div className="space-y-4">
          <h2 className="font-display text-lg font-semibold">{t('nav.appointments')}</h2>
          {(appts.data?.data ?? []).length === 0 ? (
            <EmptyState title="No appointments requested yet" description="Submit a consultation request using the form or browse verified specialists first." />
          ) : (
            <div className="space-y-3">
              {(appts.data?.data ?? []).map((a) => (
                <Panel key={a.id}>
                  <PanelBody className="flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="text-sm font-semibold">{a.title}</p>
                      <p className="text-muted-foreground">{formatDateTime(a.scheduledFor)} {a.notes ? `· ${a.notes}` : ''}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={a.status === 'accepted' || a.status === 'completed' ? 'success' : a.status === 'cancelled' ? 'danger' : 'warning'}>{a.status}</Badge>
                      {!isDemo && a.status === 'requested' && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={async () => {
                            await api.appointments.updateStatus(a.id, 'cancelled')
                            await qc.invalidateQueries({ queryKey: qk.appointments })
                          }}
                        >
                          Cancel
                        </Button>
                      )}
                    </div>
                  </PanelBody>
                </Panel>
              ))}
            </div>
          )}

          <h2 className="font-display text-lg font-semibold pt-2">Follow-up Tasks</h2>
          {(followups.data?.data ?? []).length === 0 ? (
            <EmptyState title="No follow-up reminders" description="Create follow-ups in CommunityCare or your care dashboard." />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {(followups.data?.data ?? []).map((f) => (
                <Panel key={f.id}>
                  <PanelBody className="flex items-start justify-between gap-3 text-xs">
                    <div className="flex items-start gap-2.5">
                      <CalendarClock className="mt-0.5 size-4 text-primary" aria-hidden />
                      <div>
                        <p className="font-semibold">{f.title}</p>
                        <p className="text-muted-foreground">{f.facility ?? 'Personal reminder'} · {formatDateTime(f.dueAt)}</p>
                      </div>
                    </div>
                    {!isDemo && f.status !== 'done' ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          await api.followups.updateStatus(f.id, 'done')
                          await qc.invalidateQueries({ queryKey: qk.followups })
                        }}
                      >
                        Done
                      </Button>
                    ) : (
                      <Badge tone={f.status === 'done' ? 'success' : 'primary'}>{f.status}</Badge>
                    )}
                  </PanelBody>
                </Panel>
              ))}
            </div>
          )}
        </div>

        <Panel className="h-fit">
          <PanelHeader icon={<Plus />} title="Request Appointment" />
          <PanelBody>
            <form onSubmit={createAppt} className="space-y-3 text-xs">
              <div className="space-y-1">
                <Label htmlFor="ap-title">Consultation reason / title</Label>
                <Input id="ap-title" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Chest X-ray follow-up review" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ap-dt">Preferred date & time</Label>
                <Input id="ap-dt" type="datetime-local" required value={dateStr} onChange={(e) => setDateStr(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ap-notes">Notes (optional)</Label>
                <Input id="ap-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
              <Button type="submit" className="w-full">Save Appointment Request</Button>
            </form>
          </PanelBody>
        </Panel>
      </div>
    </div>
  )
}

export function GoalsPage() {
  const t = useT()
  const qc = useQueryClient()
  const isDemo = useSessionStore((s) => s.isDemo)
  const goals = useGoals()
  const meds = useMedications()

  const [gLabel, setGLabel] = React.useState('')
  const [gTarget, setGTarget] = React.useState('30')
  const [gUnit, setGUnit] = React.useState('min/day')

  const [mName, setMName] = React.useState('')
  const [mSched, setMSched] = React.useState('')
  const [mBy, setMBy] = React.useState('Self-recorded')

  const addGoal = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isDemo) return toast.info('Sign in to persist health goals.')
    try {
      await api.goals.create({ label: gLabel, progress: 0, target: Number(gTarget) || 1, unit: gUnit })
      await qc.invalidateQueries({ queryKey: qk.goals })
      setGLabel('')
      toast.success('Health goal saved.')
    } catch (err) {
      toast.error(describeError(err))
    }
  }

  const addMed = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isDemo) return toast.info('Sign in to persist medication records.')
    try {
      await api.medications.create({ name: mName, schedule: mSched, prescribed_by: mBy })
      await qc.invalidateQueries({ queryKey: qk.medications })
      setMName('')
      setMSched('')
      toast.success('Medication record saved.')
    } catch (err) {
      toast.error(describeError(err))
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={t('personal.goalsEyebrow')} title={t('personal.goalsTitle')} badge={<SourceBadge source={goals.data?.source} />} />
      <GoalCalendar goals={goals.data?.data ?? []} />
      <div className="grid gap-5 md:grid-cols-2">
        <Panel>
          <PanelHeader icon={<Target />} title={t('personal.dailyGoals')} />
          <PanelBody className="space-y-4 text-xs">
            {(goals.data?.data ?? []).length === 0 ? (
              <p className="rounded-xl border border-dashed border-border p-4 text-center text-muted-foreground">No health goals added yet.</p>
            ) : (
              <div className="space-y-2.5">
                {(goals.data?.data ?? []).map((g) => (
                  <div key={g.id} className="flex items-center justify-between gap-2 rounded-xl border border-border p-3">
                    <div>
                      <span className="font-semibold">{g.label}</span>
                      <p className="font-mono text-primary">{g.progress} / {g.target} {g.unit}</p>
                    </div>
                    {!isDemo && (
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={async () => {
                            await api.goals.update(g.id, Math.min(g.target, g.progress + 1))
                            await qc.invalidateQueries({ queryKey: qk.goals })
                          }}
                        >
                          +1
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={async () => {
                            await api.goals.remove(g.id)
                            await qc.invalidateQueries({ queryKey: qk.goals })
                          }}
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
            <form onSubmit={addGoal} className="space-y-2 border-t border-border pt-3">
              <Label htmlFor="g-lbl">Add goal</Label>
              <Input id="g-lbl" required value={gLabel} onChange={(e) => setGLabel(e.target.value)} placeholder="e.g. Daily walking" />
              <div className="grid grid-cols-2 gap-2">
                <Input type="number" step="0.5" value={gTarget} onChange={(e) => setGTarget(e.target.value)} placeholder="Target" />
                <Input value={gUnit} onChange={(e) => setGUnit(e.target.value)} placeholder="Unit" />
              </div>
              <Button type="submit" size="sm">Add Goal</Button>
            </form>
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader icon={<Pill />} title={t('personal.medsReminders')} />
          <PanelBody className="space-y-4 text-xs">
            {(meds.data?.data ?? []).length === 0 ? (
              <p className="rounded-xl border border-dashed border-border p-4 text-center text-muted-foreground">No medication reminders saved. Never alter doses without consulting your doctor.</p>
            ) : (
              <div className="space-y-2.5">
                {(meds.data?.data ?? []).map((m) => (
                  <div key={m.id} className="flex items-center justify-between gap-2 rounded-xl border border-border p-3">
                    <div>
                      <p className="font-semibold">{m.name}</p>
                      <p className="text-muted-foreground">{m.schedule} · {m.prescribedBy}</p>
                    </div>
                    {!isDemo && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          await api.medications.remove(m.id)
                          await qc.invalidateQueries({ queryKey: qk.medications })
                        }}
                      >
                        <Trash2 />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
            <form onSubmit={addMed} className="space-y-2 border-t border-border pt-3">
              <Label htmlFor="med-name">Record prescribed medication reminder</Label>
              <Input id="med-name" required value={mName} onChange={(e) => setMName(e.target.value)} placeholder="Medicine name & strength (from your prescription)" />
              <Input required value={mSched} onChange={(e) => setMSched(e.target.value)} placeholder="Schedule (e.g. Once daily after breakfast)" />
              <Input value={mBy} onChange={(e) => setMBy(e.target.value)} placeholder="Prescribing clinician / facility" />
              <Button type="submit" size="sm">Save Reminder</Button>
            </form>
          </PanelBody>
        </Panel>
      </div>
    </div>
  )
}

export function NotificationsPage() {
  const t = useT()
  const qc = useQueryClient()
  const isDemo = useSessionStore((s) => s.isDemo)
  const notifs = useNotifications()
  const [localRead, setLocalRead] = React.useState<Record<string, boolean>>({})

  const markAll = async () => {
    if (!isDemo) {
      await api.notifications.markAllRead()
      await qc.invalidateQueries({ queryKey: qk.notifications })
      toast.success('All notifications marked as read.')
    } else {
      const all: Record<string, boolean> = {}
      notifs.data?.data.forEach((n) => { all[n.id] = true })
      setLocalRead(all)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t('personal.notificationsEyebrow')}
        title={t('personal.notificationsTitle')}
        badge={<SourceBadge source={notifs.data?.source} />}
        actions={
          <Button size="sm" variant="outline" onClick={markAll}>
            <CheckCircle2 /> {t('personal.markAllRead')}
          </Button>
        }
      />
      {(notifs.data?.data ?? []).length === 0 ? (
        <EmptyState title="No notifications" description="CareLink receipts, appointment updates, and security alerts appear here." />
      ) : (
        <div className="space-y-2.5">
          {(notifs.data?.data ?? []).map((n) => {
            const isRead = localRead[n.id] || n.read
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
                  {!isRead && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        if (!isDemo) {
                          await api.notifications.markRead(n.id)
                          await qc.invalidateQueries({ queryKey: qk.notifications })
                        } else {
                          setLocalRead((p) => ({ ...p, [n.id]: true }))
                        }
                      }}
                    >
                      Mark read
                    </Button>
                  )}
                </PanelBody>
              </Panel>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function ProfilePage() {
  const t = useT()
  const user = useSessionStore((s) => s.user)
  const setUser = useSessionStore((s) => s.setUser)
  const isDemo = useSessionStore((s) => s.isDemo)
  const setLocale = useUiStore((s) => s.setLocale)

  const [displayName, setDisplayName] = React.useState(user?.displayName ?? '')
  const [lang, setLang] = React.useState(user?.language ?? 'en')
  const [saving, setSaving] = React.useState(false)

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isDemo) return toast.info('Sign in with a real account to save profile changes.')
    setSaving(true)
    try {
      const updated = await api.auth.updateProfile({ display_name: displayName, language: lang })
      setUser(updated)
      setLocale(lang as Locale)
      toast.success('Profile updated.')
    } catch (err) {
      toast.error(describeError(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={t('personal.profileEyebrow')} title={t('personal.profileTitle')} badge={isDemo ? <SourceBadge source="demo" /> : undefined} />
      <Panel className="max-w-xl">
        <PanelHeader icon={<UserRound />} title={user?.displayName ?? 'User'} description={user?.email} />
        <PanelBody className="space-y-4 text-xs">
          <div className="flex justify-between border-b border-border pb-2">
            <span className="text-muted-foreground">Authorised roles</span>
            <span className="font-mono font-semibold">{user?.roles.join(', ')}</span>
          </div>
          <div className="flex justify-between border-b border-border pb-2">
            <span className="text-muted-foreground">Email verified</span>
            <span>{user?.emailVerified ? 'Yes' : 'Pending'}</span>
          </div>
          <div className="flex justify-between border-b border-border pb-2">
            <span className="text-muted-foreground">MFA status</span>
            <span>{user?.mfaEnrolled ? 'TOTP Active' : 'Not enrolled'}</span>
          </div>
          <form onSubmit={saveProfile} className="space-y-3 pt-1">
            <div className="space-y-1">
              <Label htmlFor="prof-name">Display name</Label>
              <Input id="prof-name" required value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="prof-lang">Preferred language</Label>
              <NativeSelect id="prof-lang" value={lang} onChange={(e) => setLang(e.target.value)}>
                <option value="en">English</option>
                <option value="hi">Hindi (हिन्दी)</option>
                <option value="kn">Kannada (ಕನ್ನಡ)</option>
              </NativeSelect>
            </div>
            <Button type="submit" size="sm" loading={saving}>Save Profile</Button>
          </form>
        </PanelBody>
      </Panel>
    </div>
  )
}

export function SettingsPage() {
  const t = useT()
  const theme = useUiStore((s) => s.theme)
  const setTheme = useUiStore((s) => s.setTheme)
  const locale = useUiStore((s) => s.locale)
  const setLocale = useUiStore((s) => s.setLocale)
  const sidebarCollapsed = useUiStore((s) => s.sidebarCollapsed)
  const setSidebarCollapsed = useUiStore((s) => s.setSidebarCollapsed)
  const user = useSessionStore((s) => s.user)
  const isDemo = useSessionStore((s) => s.isDemo)
  const switchDemoRole = useSessionStore((s) => s.switchDemoRole)

  const [apiOverride, setApiOverride] = React.useState(() => getApiBaseUrl())
  const [healthResult, setHealthResult] = React.useState<string>('')

  const testServerConnection = async () => {
    try {
      const h = await api.system.health()
      setHealthResult(`Connected: ${h.app} (${h.env}) on ${h.host}:${h.port}`)
      toast.success('Backend API reachable.')
    } catch (err) {
      const msg = describeError(err)
      setHealthResult(`Unreachable: ${msg}`)
      toast.error(msg)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={t('personal.settingsEyebrow')} title={t('personal.settingsTitle')} />
      <div className="grid gap-5 md:grid-cols-2">
        <Panel>
          <PanelHeader icon={<Palette />} title="Appearance & Navigation" />
          <PanelBody className="space-y-4 text-xs">
            <div className="space-y-1">
              <Label htmlFor="pref-theme">Theme</Label>
              <NativeSelect id="pref-theme" value={theme} onChange={(e) => setTheme(e.target.value as ThemePref)}>
                <option value="light">Light (Polar White / Glacier Blue)</option>
                <option value="dark">Dark (Midnight Navy)</option>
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
          <PanelHeader icon={<Wifi />} title="Mobile-to-Laptop Server Connectivity" />
          <PanelBody className="space-y-3 text-xs">
            <p className="text-muted-foreground">
              Active API URL: <Mono>{getApiBaseUrl() || 'Unconfigured'}</Mono> · WebSocket URL: <Mono>{getWsBaseUrl() || 'Unconfigured'}</Mono>
            </p>
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-[260px] flex-1 space-y-1">
                <Label htmlFor="api-override">Override API base URL (optional, stored per session)</Label>
                <Input id="api-override" value={apiOverride} onChange={(e) => setApiOverride(e.target.value)} placeholder="http://192.168.1.x:8000" />
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setApiBaseUrlOverride(apiOverride)
                  toast.success('Session API URL override saved.')
                }}
              >
                Apply URL
              </Button>
              <Button type="button" size="sm" onClick={testServerConnection}>
                <Activity /> Ping /health
              </Button>
            </div>
            {healthResult && <p className="font-mono text-primary">{healthResult}</p>}
          </PanelBody>
        </Panel>

        <Panel className="md:col-span-2">
          <PanelHeader icon={<Settings />} title="PWA & Cache Safety" />
          <PanelBody className="text-xs text-muted-foreground">
            Service worker caches static UI assets only; authenticated medical payloads are never cached in HTTP CacheStorage.
          </PanelBody>
        </Panel>
      </div>
    </div>
  )
}
