import * as React from 'react'
import { Link } from 'react-router'
import {
  ArrowRight,
  Bell,
  CalendarClock,
  Camera,
  CheckCircle2,
  FileText,
  Landmark,
  Pill,
  Radio,
  ScanLine,
  Target,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { Panel, PanelBody, PanelHeader, Progress, Skeleton } from '@/components/ui/panel'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { AIDisclaimer, ErrorState, PageHeader, SourceBadge } from '@/components/feedback/states'
import { useSessionStore } from '@/stores/session'
import { useConnectivityStore } from '@/stores/connectivity'
import { useT } from '@/lib/i18n'
import {
  useFollowUps,
  useGoals,
  useMedications,
  useNotifications,
  useRecords,
  useSchemes,
  useTransfers,
  useWounds,
} from '@/services/queries'
import { demoAIResult } from '@/mocks/fixtures'
import { formatBytes, formatDate, formatRelative } from '@/lib/utils'

function greetingKey(): 'greeting.morning' | 'greeting.afternoon' | 'greeting.evening' {
  const h = new Date().getHours()
  if (h < 12) return 'greeting.morning'
  if (h < 17) return 'greeting.afternoon'
  return 'greeting.evening'
}

export function DashboardPage() {
  const t = useT()
  const user = useSessionStore((s) => s.user)
  const isDemo = useSessionStore((s) => s.isDemo)
  const online = useConnectivityStore((s) => s.online)
  const queued = useConnectivityStore((s) => s.queued)

  const transfers = useTransfers()
  const records = useRecords()
  const followups = useFollowUps()
  const goals = useGoals()
  const medications = useMedications()
  const schemes = useSchemes()
  const notifications = useNotifications()
  const wounds = useWounds()

  const [goalAdjust, setGoalAdjust] = React.useState<Record<string, number>>({})

  const upcomingFollowups = followups.data?.data.filter((f) => f.status === 'upcoming') ?? []
  const activeTransfers = transfers.data?.data.filter((tx) => tx.status !== 'ACKNOWLEDGED') ?? []
  const unreadNotifs = notifications.data?.data.filter((n) => !n.read) ?? []

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Patient & Connected-Care Overview"
        title={`${t(greetingKey())}, ${user?.displayName ?? 'Patient'}`}
        description="View active CareLink transfers, recent records, follow-up reminders, and relevant healthcare-support programmes."
        badge={isDemo ? <SourceBadge source="demo" /> : undefined}
        actions={
          <>
            <Button variant="outline" size="sm" asChild>
              <Link to="/app/woundlens">
                <Camera /> WoundLens
              </Link>
            </Button>
            <Button size="sm" asChild>
              <Link to="/app/carelink">
                <Radio /> Open CareLink
              </Link>
            </Button>
          </>
        }
      />

      {/* Connectivity & Quick Actions strip */}
      <div className="grid gap-3 md:grid-cols-[1.2fr_2fr]">
        <Panel glass>
          <PanelBody className="flex items-center justify-between gap-3 py-4">
            <div className="flex items-center gap-3">
              <div className={`grid size-10 place-items-center rounded-xl ${online ? 'bg-success/15 text-success' : 'bg-warning/15 text-warning'}`}>
                {online ? <Wifi className="size-5" aria-hidden /> : <WifiOff className="size-5" aria-hidden />}
              </div>
              <div>
                <p className="text-sm font-semibold">{online ? 'Network connected' : 'Offline — local queue active'}</p>
                <p className="text-xs text-muted-foreground">
                  {queued > 0 ? `${queued} transfer(s) persisted in IndexedDB` : 'IndexedDB offline queue ready'}
                </p>
              </div>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/app/carelink">Queue</Link>
            </Button>
          </PanelBody>
        </Panel>

        <Panel>
          <PanelBody className="flex flex-wrap items-center gap-2 py-4">
            <span className="mr-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Quick actions</span>
            <Button variant="secondary" size="sm" asChild>
              <Link to="/app/radiology">
                <ScanLine /> Upload imaging
              </Link>
            </Button>
            <Button variant="secondary" size="sm" asChild>
              <Link to="/app/healthbridge">
                <FileText /> Add record
              </Link>
            </Button>
            <Button variant="secondary" size="sm" asChild>
              <Link to="/app/schemebridge">
                <Landmark /> Check schemes
              </Link>
            </Button>
          </PanelBody>
        </Panel>
      </div>

      {/* Main grid */}
      <div className="grid gap-5 lg:grid-cols-3">
        {/* Active CareLink transfers & acknowledgements */}
        <Panel className="lg:col-span-2">
          <PanelHeader
            icon={<Radio />}
            title="CareLink transfers & acknowledgements"
            description="Durable transfer progress and separate specialist receipt state."
            action={<SourceBadge source={transfers.data?.source} />}
          />
          <PanelBody className="space-y-3">
            {transfers.isLoading && <Skeleton className="h-28 w-full" />}
            {transfers.error && <ErrorState error={transfers.error} onRetry={() => transfers.refetch()} />}
            {activeTransfers.map((tx) => {
              const pct = tx.totalBytes > 0 ? Math.round((tx.transferredBytes / tx.totalBytes) * 100) : 0
              return (
                <div key={tx.id} className="rounded-xl border border-border bg-background/40 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold">{tx.studyDescription}</p>
                      <p className="text-xs text-muted-foreground">
                        {tx.sourceFacility} → {tx.destination} ({tx.recipientName})
                      </p>
                    </div>
                    <Badge tone={tx.status === 'PAUSED' ? 'warning' : tx.status === 'RECEIVED' ? 'success' : 'info'}>
                      {tx.status}
                    </Badge>
                  </div>
                  <div className="mt-3 space-y-1.5">
                    <Progress
                      value={pct}
                      tone={tx.status === 'PAUSED' ? 'warning' : 'primary'}
                      label={`Transfer progress for ${tx.studyDescription}`}
                    />
                    <div className="flex flex-wrap justify-between text-[11px] text-muted-foreground">
                      <span>
                        {formatBytes(tx.transferredBytes)} / {formatBytes(tx.totalBytes)} ({pct}%)
                      </span>
                      <span>
                        Integrity: {tx.integrity} · Review: {tx.reviewStatus.replace('_', ' ')}
                      </span>
                    </div>
                  </div>
                </div>
              )
            })}
            <div className="pt-1 text-right">
              <Button variant="link" size="sm" asChild>
                <Link to="/app/carelink">
                  Manage transfers & offline queue <ArrowRight />
                </Link>
              </Button>
            </div>
          </PanelBody>
        </Panel>

        {/* Upcoming appointments & follow-ups */}
        <Panel>
          <PanelHeader
            icon={<CalendarClock />}
            title="Upcoming follow-ups"
            action={<SourceBadge source={followups.data?.source} />}
          />
          <PanelBody className="space-y-2.5">
            {followups.isLoading && <Skeleton className="h-28 w-full" />}
            {followups.error && <ErrorState error={followups.error} onRetry={() => followups.refetch()} />}
            {upcomingFollowups.map((fu) => (
              <div key={fu.id} className="flex items-start justify-between gap-3 rounded-xl border border-border p-3">
                <div>
                  <p className="text-sm font-medium">{fu.title}</p>
                  <p className="text-xs text-muted-foreground">{fu.facility ?? 'Personal reminder'}</p>
                </div>
                <span className="shrink-0 font-mono text-[11px] text-primary">{formatRelative(fu.dueAt)}</span>
              </div>
            ))}
            <Button variant="outline" size="sm" className="w-full" asChild>
              <Link to="/app/appointments">All appointments & reminders</Link>
            </Button>
          </PanelBody>
        </Panel>

        {/* Recent medical records */}
        <Panel>
          <PanelHeader
            icon={<FileText />}
            title="Recent medical records"
            action={<SourceBadge source={records.data?.source} />}
          />
          <PanelBody className="space-y-2.5">
            {records.isLoading && <Skeleton className="h-28 w-full" />}
            {records.error && <ErrorState error={records.error} onRetry={() => records.refetch()} />}
            {records.data?.data.slice(0, 4).map((rec) => (
              <div key={rec.id} className="flex items-center justify-between gap-2 rounded-xl border border-border px-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{rec.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {rec.folder} · {formatDate(rec.recordDate)}
                  </p>
                </div>
                <Badge tone="neutral">{rec.ocrStatus}</Badge>
              </div>
            ))}
            <Button variant="outline" size="sm" className="w-full" asChild>
              <Link to="/app/healthbridge">Open HealthBridge vault</Link>
            </Button>
          </PanelBody>
        </Panel>

        {/* Latest AI analysis (labelled research output) + Wound timeline summary */}
        <Panel>
          <PanelHeader
            icon={<Camera />}
            title="Latest AI & WoundLens"
            action={isDemo ? <SourceBadge source="demo" /> : undefined}
          />
          <PanelBody className="space-y-3">
            {isDemo ? (
              <>
                <AIDisclaimer compact />
                <div className="rounded-xl border border-border p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{demoAIResult.findings[0]?.label}</span>
                    <span className="font-mono text-[10px] text-muted-foreground">{demoAIResult.modelId}</span>
                  </div>
                  <p className="mt-1 text-muted-foreground">{demoAIResult.qualityWarnings[0]}</p>
                </div>
                <div className="text-xs text-muted-foreground">
                  Wound entries recorded: <strong className="text-foreground">{wounds.data?.data.length ?? 0}</strong> (latest{' '}
                  {wounds.data?.data[2] ? formatDate(wounds.data.data[2].capturedAt) : '—'})
                </div>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">Connect an inference service or enter demo mode to preview WoundLens AI outputs.</p>
            )}
            <Button variant="outline" size="sm" className="w-full" asChild>
              <Link to="/app/woundlens">Open WoundLens workspace</Link>
            </Button>
          </PanelBody>
        </Panel>

        {/* Daily health goals & Medication reminders */}
        <Panel>
          <PanelHeader
            icon={<Target />}
            title="Daily goals & medications"
            action={<SourceBadge source={goals.data?.source} />}
          />
          <PanelBody className="space-y-3">
            {goals.data?.data.map((g) => {
              const current = Math.min(g.target, g.progress + (goalAdjust[g.id] ?? 0))
              return (
                <div key={g.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium">{g.label}</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-muted-foreground">
                        {current}/{g.target} {g.unit}
                      </span>
                      <button
                        type="button"
                        onClick={() => setGoalAdjust((p) => ({ ...p, [g.id]: (p[g.id] ?? 0) + 1 }))}
                        className="rounded-md border border-border px-1.5 py-0.5 text-[10px] hover:border-primary"
                      >
                        +1
                      </button>
                    </div>
                  </div>
                  <Progress value={(current / g.target) * 100} />
                </div>
              )
            })}

            <div className="border-t border-border pt-3">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                <Pill className="size-3.5" aria-hidden /> Medication records
              </p>
              {medications.data?.data.map((m) => (
                <div key={m.id} className="flex items-center justify-between py-1 text-xs">
                  <span className="font-medium">{m.name}</span>
                  <span className="text-muted-foreground">{m.schedule}</span>
                </div>
              ))}
            </div>
          </PanelBody>
        </Panel>

        {/* SchemeBridge & Notifications */}
        <Panel className="lg:col-span-2">
          <PanelHeader
            icon={<Landmark />}
            title="Public healthcare schemes to explore"
            description="Official portal links and document checklists — eligibility is decided by the relevant authority."
            action={<SourceBadge source={schemes.data?.source} />}
          />
          <PanelBody className="grid gap-3 sm:grid-cols-2">
            {schemes.data?.data.slice(0, 2).map((s) => (
              <div key={s.id} className="rounded-xl border border-border p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold">{s.name}</p>
                  <Badge tone="neutral">{s.level}</Badge>
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{s.summary}</p>
                <a
                  href={s.officialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  Official portal <ArrowRight className="size-3" />
                </a>
              </div>
            ))}
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader
            icon={<Bell />}
            title="Notifications"
            action={<Badge tone={unreadNotifs.length > 0 ? 'primary' : 'neutral'}>{unreadNotifs.length} unread</Badge>}
          />
          <PanelBody className="space-y-2">
            {notifications.data?.data.slice(0, 3).map((n) => (
              <div key={n.id} className="flex items-start gap-2.5 rounded-xl border border-border p-2.5 text-xs">
                <CheckCircle2 className={`mt-0.5 size-3.5 shrink-0 ${n.read ? 'text-muted-foreground' : 'text-primary'}`} aria-hidden />
                <div className="min-w-0">
                  <p className="font-medium">{n.title}</p>
                  <p className="text-muted-foreground">{n.body}</p>
                </div>
              </div>
            ))}
            <Button variant="link" size="sm" asChild>
              <Link to="/app/notifications">View all notifications</Link>
            </Button>
          </PanelBody>
        </Panel>
      </div>
    </div>
  )
}
