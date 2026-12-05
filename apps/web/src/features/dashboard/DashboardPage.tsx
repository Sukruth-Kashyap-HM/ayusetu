import * as React from 'react'
import { Link } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { QRCodeSVG } from 'qrcode.react'
import {
  Activity,
  ArrowRight,
  Bot,
  Camera,
  FileDown,
  FileText,
  HeartHandshake,
  Landmark,
  MonitorDot,
  Plus,
  QrCode,
  Radio,
  ScanLine,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react'
import { Panel, PanelBody, PanelHeader, Skeleton } from '@/components/ui/panel'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input, Label, NativeSelect } from '@/components/ui/input'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { AIDisclaimer, EmptyState, SourceBadge } from '@/components/feedback/states'
import { AnatomicalFrameSequence } from '@/components/visuals/AnatomicalFrameSequence'
import { useSessionStore } from '@/stores/session'
import { useT } from '@/lib/i18n'
import {
  qk,
  useAppointments,
  useFollowUps,
  useMeasurements,
  useNotifications,
  useRecords,
  useSchemes,
  useSpecialists,
  useTransfers,
} from '@/services/queries'
import { api, type HealthMeasurement } from '@/services/api/endpoints'
import { apiRequest, describeError } from '@/services/api/client'
import { formatDate, formatDateTime, formatRelative } from '@/lib/utils'
import { toast } from 'sonner'

function greetingKey(): 'greeting.morning' | 'greeting.afternoon' | 'greeting.evening' {
  const h = new Date().getHours()
  if (h < 12) return 'greeting.morning'
  if (h < 17) return 'greeting.afternoon'
  return 'greeting.evening'
}

export function DashboardPage() {
  const t = useT()
  const qc = useQueryClient()
  const user = useSessionStore((s) => s.user)
  const isDemo = useSessionStore((s) => s.isDemo)

  const measurements = useMeasurements()
  const records = useRecords()
  const transfers = useTransfers()
  const specialists = useSpecialists()
  const appointments = useAppointments()
  const followups = useFollowUps()
  const schemes = useSchemes()
  const notifications = useNotifications()

  const heroRef = React.useRef<HTMLElement>(null)

  // Measurement modal state
  const [measOpen, setMeasOpen] = React.useState(false)
  const [mKind, setMKind] = React.useState<HealthMeasurement['kind']>('blood_pressure')
  const [mVal1, setMVal1] = React.useState('')
  const [mVal2, setMVal2] = React.useState('')
  const [mUnit, setMUnit] = React.useState('mmHg')
  const [mSaving, setMSaving] = React.useState(false)

  // Mobile camera pairing QR modal
  const [pairOpen, setPairOpen] = React.useState(false)
  const [pairToken, setPairToken] = React.useState<string | null>(null)
  const [pairStatus, setPairStatus] = React.useState<string>('')
  const [lanWebOrigin, setLanWebOrigin] = React.useState<string>('')

  const onKindChange = (k: HealthMeasurement['kind']) => {
    setMKind(k)
    const unitMap: Record<HealthMeasurement['kind'], string> = {
      blood_pressure: 'mmHg',
      glucose: 'mg/dL',
      weight: 'kg',
      heart_rate: 'bpm',
      spo2: '%',
    }
    setMUnit(unitMap[k])
  }

  const saveMeasurement = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!mVal1) return
    if (isDemo) {
      toast.info('Sign in with an AYUSETHU backend account to persist measurements in PostgreSQL/SQLite.')
      setMeasOpen(false)
      return
    }
    setMSaving(true)
    try {
      await api.health.createMeasurement({
        kind: mKind,
        value_primary: Number(mVal1),
        value_secondary: mKind === 'blood_pressure' && mVal2 ? Number(mVal2) : null,
        unit: mUnit,
        source: 'user_reported',
      })
      await qc.invalidateQueries({ queryKey: qk.measurements })
      setMeasOpen(false)
      setMVal1('')
      setMVal2('')
      toast.success('Health measurement recorded.')
    } catch (err) {
      toast.error(describeError(err))
    } finally {
      setMSaving(false)
    }
  }

  const startCameraPair = async () => {
    if (isDemo) {
      setPairToken('demo-preview-token')
      setPairStatus('Demo preview — sign in with backend for live mobile capture')
      setPairOpen(true)
      return
    }
    try {
      const [res, net] = await Promise.all([
        api.camera.createPair('woundlens'),
        apiRequest<{ primaryLanIp?: string | null }>('/api/v1/system/network-info').catch(() => ({ primaryLanIp: null })),
      ])
      if (net.primaryLanIp && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
        const portPart = window.location.port ? `:${window.location.port}` : ''
        setLanWebOrigin(`${window.location.protocol}//${net.primaryLanIp}${portPart}`)
      } else {
        setLanWebOrigin(window.location.origin)
      }
      setPairToken(res.token)
      setPairStatus('Awaiting smartphone capture…')
      setPairOpen(true)
    } catch (err) {
      toast.error(describeError(err))
    }
  }

  const generateSampleReport = async () => {
    if (isDemo) {
      toast.info('PDF report generation writes an encrypted PDF via FastAPI + ReportLab when signed in.')
      return
    }
    try {
      const res = await api.ai.generatePdf({
        title: 'AYUSETHU Health Summary Report',
        input_ref: user?.email ?? 'patient-vault',
        findings: ['Generated from authorised user records. No autonomous clinical diagnosis performed.'],
      })
      await qc.invalidateQueries({ queryKey: qk.records })
      toast.success(`Encrypted PDF (${res.byteSize} bytes) saved to HealthBridge.`)
    } catch (err) {
      toast.error(describeError(err))
    }
  }

  const measList = measurements.data?.data ?? []
  const bpLatest = measList.find((m) => m.kind === 'blood_pressure')
  const glucoseLatest = measList.find((m) => m.kind === 'glucose')
  const hrLatest = measList.find((m) => m.kind === 'heart_rate')

  const effectivePairOrigin = lanWebOrigin || window.location.origin
  const pairUrl = pairToken ? `${effectivePairOrigin}/camera-pair/${pairToken}` : ''

  return (
    <div className="space-y-12">
      {/* §51.3 — CINEMATIC EDITORIAL DASHBOARD HERO */}
      <section ref={heroRef} className="glacier-atmosphere relative overflow-hidden rounded-[2rem] border border-border px-6 py-10 md:px-12 md:py-14">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="eyebrow">AYUSETHU Personal Health Portal</p>
            <p className="mt-1 text-sm font-medium text-muted-foreground">
              {t(greetingKey())}, <span className="font-semibold text-foreground">{user?.displayName}</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            {isDemo && <SourceBadge source="demo" />}
            <Button size="sm" variant="secondary" onClick={startCameraPair}>
              <QrCode /> Pair Phone Camera
            </Button>
          </div>
        </div>

        {/* Layered oversized typography + photorealistic living heart */}
        <div className="relative mt-6 flex flex-col items-center justify-center py-4">
          <h1 className="pointer-events-none relative z-10 text-center font-display text-[clamp(2.5rem,7.8vw,6.8rem)] font-semibold leading-[0.98] tracking-tight text-foreground/90">
            {t('hero.titleLine1')}
            <br />
            <span className="text-foreground/75">{t('hero.titleLine2')}</span>
          </h1>

          <div className="relative z-20 mt-6 w-[min(88vw,420px)] md:-mt-14 md:w-[440px]">
            <AnatomicalFrameSequence
              slug="living-heart"
              triggerRef={heroRef}
              className="aspect-[16/10] w-full rounded-3xl shadow-[0_28px_70px_-22px_rgba(11,23,42,0.34)] ring-1 ring-white/50"
              caption="Illustrative heart visualisation · Not live patient vitals"
            />
          </div>

          {/* 3 Primary Actions */}
          <div className="relative z-20 mt-7 flex flex-wrap justify-center gap-3">
            <Button size="lg" asChild>
              <Link to="/app/radiology">
                <ScanLine /> {t('hero.ctaImage')}
              </Link>
            </Button>
            <Button size="lg" variant="secondary" asChild>
              <Link to="/app/healthbridge">
                <FileText /> {t('hero.ctaRecords')}
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link to="/app/specialists">
                <Stethoscope /> {t('hero.ctaSpecialist')}
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* SECTION A — PERSONAL HEALTH OVERVIEW (Real data & honest empty states only) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">Section A · Personal Health Overview</p>
            <h2 className="font-display text-2xl font-semibold tracking-tight">Recorded Health Measurements</h2>
            <p className="text-xs text-muted-foreground">Displays stored readings with unit, timestamp, and source — never invented telemetry.</p>
          </div>
          <Button size="sm" onClick={() => setMeasOpen(true)}>
            <Plus /> Record measurement
          </Button>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <Panel>
            <PanelHeader icon={<Activity />} title="Blood Pressure" />
            <PanelBody>
              {measurements.isLoading ? (
                <Skeleton className="h-14 w-full" />
              ) : bpLatest ? (
                <div>
                  <p className="font-display text-2xl font-semibold">
                    {bpLatest.valuePrimary}/{bpLatest.valueSecondary ?? '—'} <span className="text-sm font-normal text-muted-foreground">{bpLatest.unit}</span>
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatDateTime(bpLatest.recordedAt)} · <Badge tone="neutral">{bpLatest.source.replace('_', ' ')}</Badge>
                  </p>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">No blood pressure readings recorded.</p>
              )}
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader icon={<Activity />} title="Blood Glucose" />
            <PanelBody>
              {measurements.isLoading ? (
                <Skeleton className="h-14 w-full" />
              ) : glucoseLatest ? (
                <div>
                  <p className="font-display text-2xl font-semibold">
                    {glucoseLatest.valuePrimary} <span className="text-sm font-normal text-muted-foreground">{glucoseLatest.unit}</span>
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatDateTime(glucoseLatest.recordedAt)} · <Badge tone="neutral">{glucoseLatest.source.replace('_', ' ')}</Badge>
                  </p>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">No blood glucose readings recorded.</p>
              )}
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader icon={<Activity />} title="Heart Rate & History" />
            <PanelBody>
              {measurements.isLoading ? (
                <Skeleton className="h-14 w-full" />
              ) : hrLatest ? (
                <div>
                  <p className="font-display text-2xl font-semibold">
                    {hrLatest.valuePrimary} <span className="text-sm font-normal text-muted-foreground">{hrLatest.unit}</span>
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatDateTime(hrLatest.recordedAt)} · {measList.length} total recorded
                  </p>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">No heart rate readings recorded ({measList.length} total measurements).</p>
              )}
            </PanelBody>
          </Panel>
        </div>
      </section>

      {/* SECTION B — MEDICAL INTELLIGENCE */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">Section B · Medical Intelligence</p>
            <h2 className="font-display text-2xl font-semibold tracking-tight">Imaging & Assistive AI Workspaces</h2>
          </div>
          <AIDisclaimer compact />
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { to: '/app/woundlens', title: 'WoundLens', desc: 'OpenCV quality checks, guided capture & U-Net docs', icon: Camera },
            { to: '/app/radiology?mode=cxr', title: 'Chest X-ray AI', desc: 'Task-specific radiograph routing & Grad-CAM', icon: ScanLine },
            { to: '/app/viewer', title: 'CT / MRI Viewer', desc: 'OHIF & Cornerstone3D DICOMweb workstation', icon: MonitorDot },
            { to: '/app/assistant', title: 'AI & Voice Assistant', desc: 'Ephemeral TTL chat & voice document Q&A', icon: Bot },
          ].map((item) => {
            const Icon = item.icon
            return (
              <Link key={item.to} to={item.to} className="group surface-solid rounded-2xl p-5 transition hover:-translate-y-0.5 hover:border-primary/40">
                <div className="mb-3 grid size-10 place-items-center rounded-xl bg-accent text-secondary group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                  <Icon className="size-5" aria-hidden />
                </div>
                <p className="font-display text-base font-semibold">{item.title}</p>
                <p className="mt-1 text-xs text-muted-foreground">{item.desc}</p>
              </Link>
            )
          })}
        </div>
      </section>

      {/* SECTION C & D — MEDICAL RECORDS + CONNECTED HEALTHCARE */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="eyebrow">Section C · Medical Records</p>
              <h2 className="font-display text-2xl font-semibold tracking-tight">Encrypted HealthBridge Vault</h2>
            </div>
            <Button size="sm" variant="outline" onClick={generateSampleReport}>
              <FileDown /> PDF Report
            </Button>
          </div>
          <Panel>
            <PanelBody className="space-y-2.5">
              {(records.data?.data ?? []).length === 0 ? (
                <EmptyState
                  title="No medical documents uploaded yet"
                  description="Upload reports, prescriptions, or imaging links into your AES-256-GCM encrypted vault."
                  action={<Button size="sm" asChild><Link to="/app/healthbridge">Open HealthBridge</Link></Button>}
                />
              ) : (
                (records.data?.data ?? []).slice(0, 4).map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-2 rounded-xl border border-border px-3.5 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{r.title}</p>
                      <p className="text-muted-foreground">{r.folder} · {formatDate(r.recordDate)}</p>
                    </div>
                    <Badge tone="neutral">{r.ocrStatus}</Badge>
                  </div>
                ))
              )}
              <div className="pt-1 text-right">
                <Button variant="link" size="sm" asChild>
                  <Link to="/app/healthbridge">Open HealthBridge <ArrowRight /></Link>
                </Button>
              </div>
            </PanelBody>
          </Panel>
        </section>

        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="eyebrow">Section D · Connected Healthcare</p>
              <h2 className="font-display text-2xl font-semibold tracking-tight">CareLink & Opt-In Specialists</h2>
            </div>
            <Button size="sm" variant="outline" asChild>
              <Link to="/app/carelink"><Radio /> CareLink</Link>
            </Button>
          </div>
          <Panel>
            <PanelBody className="space-y-3 text-xs">
              <div className="flex items-center justify-between rounded-xl border border-border p-3">
                <div>
                  <p className="font-semibold">Verified opt-in specialists</p>
                  <p className="text-muted-foreground">{(specialists.data?.data ?? []).length} verified · {(appointments.data?.data ?? []).length} appointment request(s)</p>
                </div>
                <Button size="sm" variant="secondary" asChild>
                  <Link to="/app/specialists">Browse / Onboard</Link>
                </Button>
              </div>

              {(transfers.data?.data ?? []).length === 0 ? (
                <p className="rounded-xl border border-dashed border-border-strong p-4 text-center text-muted-foreground">
                  No active CareLink transfers. Start a resumable study handoff in CareLink.
                </p>
              ) : (
                (transfers.data?.data ?? []).slice(0, 2).map((tx) => (
                  <div key={tx.id} className="flex items-center justify-between rounded-xl border border-border p-3">
                    <div>
                      <p className="font-semibold">{tx.studyDescription}</p>
                      <p className="text-muted-foreground">→ {tx.destination}</p>
                    </div>
                    <Badge tone={tx.integrity === 'verified' ? 'success' : 'warning'}>{tx.status}</Badge>
                  </div>
                ))
              )}
            </PanelBody>
          </Panel>
        </section>
      </div>

      {/* SECTION E — HEALTHCARE SUPPORT */}
      <section className="space-y-4">
        <p className="eyebrow">Section E · Healthcare Support & Security</p>
        <div className="grid gap-4 md:grid-cols-3">
          <Panel>
            <PanelHeader icon={<Landmark />} title="SchemeBridge" />
            <PanelBody className="space-y-2 text-xs">
              <p className="text-muted-foreground">{(schemes.data?.data ?? []).length} source-backed public healthcare schemes indexed.</p>
              <Button size="sm" variant="outline" asChild>
                <Link to="/app/schemebridge">Explore Schemes</Link>
              </Button>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader icon={<HeartHandshake />} title="Follow-ups & CommunityCare" />
            <PanelBody className="space-y-2 text-xs">
              {(followups.data?.data ?? []).slice(0, 2).map((f) => (
                <div key={f.id} className="flex justify-between">
                  <span className="truncate font-medium">{f.title}</span>
                  <span className="font-mono text-primary">{formatRelative(f.dueAt)}</span>
                </div>
              ))}
              {(followups.data?.data ?? []).length === 0 && <p className="text-muted-foreground">No upcoming follow-up tasks.</p>}
              <Button size="sm" variant="outline" asChild>
                <Link to="/app/communitycare">Open CommunityCare</Link>
              </Button>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader icon={<ShieldCheck />} title="Security Alerts" />
            <PanelBody className="space-y-2 text-xs">
              <p className="text-muted-foreground">{(notifications.data?.data ?? []).filter((n) => !n.read).length} unread notification(s).</p>
              <Button size="sm" variant="outline" asChild>
                <Link to="/app/privacy">Privacy & Security Centre</Link>
              </Button>
            </PanelBody>
          </Panel>
        </div>
      </section>

      {/* Record Measurement Modal */}
      <Dialog open={measOpen} onOpenChange={setMeasOpen}>
        <DialogContent title="Record Health Measurement" description="Stored with timestamp, unit, and source provenance.">
          <form onSubmit={saveMeasurement} className="space-y-3 text-xs">
            <div className="space-y-1">
              <Label htmlFor="m-kind">Measurement type</Label>
              <NativeSelect id="m-kind" value={mKind} onChange={(e) => onKindChange(e.target.value as HealthMeasurement['kind'])}>
                <option value="blood_pressure">Blood Pressure (Systolic / Diastolic)</option>
                <option value="glucose">Blood Glucose</option>
                <option value="weight">Body Weight</option>
                <option value="heart_rate">Heart Rate</option>
                <option value="spo2">SpO2 Oxygen Saturation</option>
              </NativeSelect>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="m-val1">{mKind === 'blood_pressure' ? 'Systolic' : 'Value'}</Label>
                <Input id="m-val1" type="number" step="0.1" required value={mVal1} onChange={(e) => setMVal1(e.target.value)} />
              </div>
              {mKind === 'blood_pressure' ? (
                <div className="space-y-1">
                  <Label htmlFor="m-val2">Diastolic</Label>
                  <Input id="m-val2" type="number" step="0.1" required value={mVal2} onChange={(e) => setMVal2(e.target.value)} />
                </div>
              ) : (
                <div className="space-y-1">
                  <Label htmlFor="m-unit">Unit</Label>
                  <Input id="m-unit" value={mUnit} onChange={(e) => setMUnit(e.target.value)} />
                </div>
              )}
            </div>
            <Button type="submit" className="w-full" loading={mSaving}>Save measurement</Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Mobile Camera Pairing QR Modal */}
      <Dialog open={pairOpen} onOpenChange={setPairOpen}>
        <DialogContent title="Mobile-to-Laptop Camera Pairing" description="Scan this single-use QR on your smartphone to capture and send an image directly to your encrypted vault.">
          <div className="flex flex-col items-center gap-4 text-center text-xs">
            <div className="rounded-2xl bg-white p-4">
              {pairUrl && <QRCodeSVG value={pairUrl} size={184} />}
            </div>
            <p className="text-muted-foreground">{pairStatus}</p>
            {pairUrl && (
              <Link to={`/camera-pair/${pairToken}`} className="font-mono text-[11px] text-primary underline break-all">
                {pairUrl}
              </Link>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
