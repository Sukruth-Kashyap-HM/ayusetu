import * as React from 'react'
import { Link } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { QRCodeSVG } from 'qrcode.react'
import {
  Activity,
  ArrowRight,
  Bot,
  CalendarClock,
  Camera,
  FileDown,
  FolderHeart,
  Landmark,
  MonitorDot,
  Plus,
  QrCode,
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
  useMeasurements,
  useNotifications,
  useRecords,
  useSchemes,
  useSpecialists,
} from '@/services/queries'
import { api, type HealthMeasurement } from '@/services/api/endpoints'
import { apiRequest, describeError } from '@/services/api/client'
import { formatDate, formatDateTime } from '@/lib/utils'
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
  const specialists = useSpecialists()
  const appointments = useAppointments()
  const schemes = useSchemes()
  const notifications = useNotifications()

  const heroRef = React.useRef<HTMLElement>(null)

  const [measOpen, setMeasOpen] = React.useState(false)
  const [mKind, setMKind] = React.useState<HealthMeasurement['kind']>('blood_pressure')
  const [mVal1, setMVal1] = React.useState('')
  const [mVal2, setMVal2] = React.useState('')
  const [mUnit, setMUnit] = React.useState('mmHg')
  const [mSaving, setMSaving] = React.useState(false)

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
      toast.info('Sign in with an AYUSETHU backend account to save health readings.')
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
      toast.success('Health reading saved.')
    } catch (err) {
      toast.error(describeError(err))
    } finally {
      setMSaving(false)
    }
  }

  const startCameraPair = async () => {
    if (isDemo) {
      setPairToken('demo-preview-token')
      setPairStatus('Demo preview — sign in with backend for live phone camera upload')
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
      setPairStatus('Scan on your smartphone to take a wound photo and send directly to your records.')
      setPairOpen(true)
    } catch (err) {
      toast.error(describeError(err))
    }
  }

  const generateSampleReport = async () => {
    if (isDemo) {
      toast.info('PDF report saving works with a live backend account.')
      return
    }
    try {
      const res = await api.ai.generatePdf({
        title: 'AYUSETHU Health Summary Report',
        input_ref: user?.email ?? 'patient-vault',
        findings: ['Generated from authorised user records. Always discuss results with a doctor.'],
      })
      await qc.invalidateQueries({ queryKey: qk.records })
      toast.success(`Saved PDF (${res.byteSize} bytes) to My Health Records.`)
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
    <div className="space-y-10">
      {/* Simple Cinematic Hero */}
      <section ref={heroRef} className="glacier-atmosphere relative overflow-hidden rounded-[2rem] border border-border px-6 py-9 md:px-12 md:py-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="eyebrow">{t('dash.homeEyebrow')}</p>
            <p className="mt-1 text-sm font-medium text-muted-foreground">
              {t(greetingKey())}, <span className="font-semibold text-foreground">{user?.displayName}</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            {isDemo && <SourceBadge source="demo" />}
            <Button size="sm" variant="secondary" onClick={startCameraPair}>
              <QrCode /> {t('hero.ctaPhonePhoto')}
            </Button>
          </div>
        </div>

        <div className="relative mt-5 flex flex-col items-center justify-center py-3">
          <h1 className="pointer-events-none relative z-10 text-center font-display text-[clamp(2.3rem,7.2vw,6.2rem)] font-semibold leading-[0.98] tracking-tight text-foreground/90">
            {t('hero.titleLine1')}
            <br />
            <span className="text-foreground/75">{t('hero.titleLine2')}</span>
          </h1>

          <div className="relative z-20 mt-6 w-[min(86vw,400px)] md:-mt-12 md:w-[420px]">
            <AnatomicalFrameSequence
              slug="living-heart"
              triggerRef={heroRef}
              className="aspect-[16/10] w-full rounded-3xl shadow-[0_28px_70px_-22px_rgba(11,23,42,0.34)] ring-1 ring-white/50"
              caption="Illustrative health visual · Not live vitals"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
          <Button size="lg" asChild>
            <Link to="/app/woundlens"><Camera /> {t('hero.ctaWound')}</Link>
          </Button>
          <Button size="lg" variant="secondary" asChild>
            <Link to="/app/radiology"><ScanLine /> {t('hero.ctaCxr')}</Link>
          </Button>
          <Button size="lg" variant="outline" asChild>
            <Link to="/app/healthbridge"><FolderHeart /> {t('nav.healthbridge')}</Link>
          </Button>
        </div>
      </section>

      {/* Health Checks & Scans */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">{t('dash.toolsEyebrow')}</p>
            <h2 className="font-display text-2xl font-semibold tracking-tight">{t('dash.toolsTitle')}</h2>
          </div>
          <AIDisclaimer compact />
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { to: '/app/woundlens', title: t('nav.woundlens'), desc: 'Take or upload a wound photo for real U-Net check', icon: Camera },
            { to: '/app/radiology', title: t('nav.radiology'), desc: 'Real DenseNet X-ray heatmap + simple explanation', icon: ScanLine },
            { to: '/app/viewer', title: t('nav.viewer'), desc: 'Zoom, brightness & measure DICOM or scan files', icon: MonitorDot },
            { to: '/app/assistant', title: t('nav.assistant'), desc: 'Ask health questions in simple everyday language', icon: Bot },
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

      {/* Health Readings */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">{t('dash.readingsEyebrow')}</p>
            <h2 className="font-display text-2xl font-semibold tracking-tight">{t('dash.readingsTitle')}</h2>
          </div>
          <Button size="sm" onClick={() => setMeasOpen(true)}>
            <Plus /> {t('dash.addReading')}
          </Button>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <Panel>
            <PanelHeader icon={<Activity />} title={t('dash.bp')} />
            <PanelBody>
              {measurements.isLoading ? (
                <Skeleton className="h-14 w-full" />
              ) : bpLatest ? (
                <div>
                  <p className="font-display text-2xl font-semibold">
                    {bpLatest.valuePrimary}/{bpLatest.valueSecondary ?? '—'} <span className="text-sm font-normal text-muted-foreground">{bpLatest.unit}</span>
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">{formatDateTime(bpLatest.recordedAt)}</p>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">No blood pressure saved yet.</p>
              )}
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader icon={<Activity />} title={t('dash.sugar')} />
            <PanelBody>
              {measurements.isLoading ? (
                <Skeleton className="h-14 w-full" />
              ) : glucoseLatest ? (
                <div>
                  <p className="font-display text-2xl font-semibold">
                    {glucoseLatest.valuePrimary} <span className="text-sm font-normal text-muted-foreground">{glucoseLatest.unit}</span>
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">{formatDateTime(glucoseLatest.recordedAt)}</p>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">No blood sugar reading saved yet.</p>
              )}
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader icon={<Activity />} title={t('dash.pulse')} />
            <PanelBody>
              {measurements.isLoading ? (
                <Skeleton className="h-14 w-full" />
              ) : hrLatest ? (
                <div>
                  <p className="font-display text-2xl font-semibold">
                    {hrLatest.valuePrimary} <span className="text-sm font-normal text-muted-foreground">{hrLatest.unit}</span>
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">{measList.length} reading(s) saved</p>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">No pulse reading saved yet ({measList.length} total).</p>
              )}
            </PanelBody>
          </Panel>
        </div>
      </section>

      {/* Records + Doctors & Schemes */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel>
          <PanelHeader
            icon={<FolderHeart />}
            title={t('dash.recordsTitle')}
            action={
              <Button size="sm" variant="outline" onClick={generateSampleReport}>
                <FileDown /> PDF Summary
              </Button>
            }
          />
          <PanelBody className="space-y-2.5">
            {(records.data?.data ?? []).length === 0 ? (
              <EmptyState
                title={t('dash.noReportsTitle')}
                description={t('dash.noReportsDesc')}
                action={<Button size="sm" asChild><Link to="/app/healthbridge">{t('dash.openRecords')}</Link></Button>}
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
                <Link to="/app/healthbridge">{t('dash.openRecords')} <ArrowRight /></Link>
              </Button>
            </div>
          </PanelBody>
        </Panel>

        <div className="grid gap-4 sm:grid-cols-2">
          <Panel>
            <PanelHeader icon={<Stethoscope />} title={t('nav.specialists')} />
            <PanelBody className="space-y-2 text-xs">
              <p className="text-muted-foreground">Find verified public hospitals (AIIMS, NIMHANS, eSanjeevani) and {(specialists.data?.data ?? []).length} verified specialist(s).</p>
              <Button size="sm" variant="secondary" asChild>
                <Link to="/app/specialists">{t('dash.browseDirectory')}</Link>
              </Button>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader icon={<Landmark />} title={t('nav.schemebridge')} />
            <PanelBody className="space-y-2 text-xs">
              <p className="text-muted-foreground">{(schemes.data?.data ?? []).length} verified government health benefit portals indexed.</p>
              <Button size="sm" variant="outline" asChild>
                <Link to="/app/schemebridge">{t('dash.viewSchemes')}</Link>
              </Button>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader icon={<CalendarClock />} title={t('nav.appointments')} />
            <PanelBody className="space-y-2 text-xs">
              <p className="text-muted-foreground">{(appointments.data?.data ?? []).length} appointment request(s) tracked.</p>
              <Button size="sm" variant="outline" asChild>
                <Link to="/app/appointments">{t('dash.manageVisits')}</Link>
              </Button>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader icon={<ShieldCheck />} title={t('dash.securityPrivacy')} />
            <PanelBody className="space-y-2 text-xs">
              <p className="text-muted-foreground">{(notifications.data?.data ?? []).filter((n) => !n.read).length} unread alert(s).</p>
              <Button size="sm" variant="outline" asChild>
                <Link to="/app/privacy">{t('nav.privacy')}</Link>
              </Button>
            </PanelBody>
          </Panel>
        </div>
      </div>

      {/* Add Reading Modal */}
      <Dialog open={measOpen} onOpenChange={setMeasOpen}>
        <DialogContent title="Save Health Reading" description="Saved privately with date and units.">
          <form onSubmit={saveMeasurement} className="space-y-3 text-xs">
            <div className="space-y-1">
              <Label htmlFor="m-kind">Reading type</Label>
              <NativeSelect id="m-kind" value={mKind} onChange={(e) => onKindChange(e.target.value as HealthMeasurement['kind'])}>
                <option value="blood_pressure">Blood Pressure (Top / Bottom)</option>
                <option value="glucose">Blood Sugar (Glucose)</option>
                <option value="weight">Body Weight</option>
                <option value="heart_rate">Pulse / Heart Rate</option>
                <option value="spo2">Oxygen (SpO2 %)</option>
              </NativeSelect>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="m-val1">{mKind === 'blood_pressure' ? 'Top number (Systolic)' : 'Reading value'}</Label>
                <Input id="m-val1" type="number" step="0.1" required value={mVal1} onChange={(e) => setMVal1(e.target.value)} />
              </div>
              {mKind === 'blood_pressure' ? (
                <div className="space-y-1">
                  <Label htmlFor="m-val2">Bottom number (Diastolic)</Label>
                  <Input id="m-val2" type="number" step="0.1" required value={mVal2} onChange={(e) => setMVal2(e.target.value)} />
                </div>
              ) : (
                <div className="space-y-1">
                  <Label htmlFor="m-unit">Unit</Label>
                  <Input id="m-unit" value={mUnit} onChange={(e) => setMUnit(e.target.value)} />
                </div>
              )}
            </div>
            <Button type="submit" className="w-full" loading={mSaving}>Save Reading</Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Phone Camera QR Modal */}
      <Dialog open={pairOpen} onOpenChange={setPairOpen}>
        <DialogContent title="Send Photo from Phone" description="Scan this QR on your phone camera to take a wound/document photo and send it straight here.">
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
