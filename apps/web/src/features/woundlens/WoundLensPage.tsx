import * as React from 'react'
import { Link, useSearchParams } from 'react-router'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts'
import { Camera, CheckCircle2, Info, Radio, RefreshCw, Ruler, ShieldAlert, SlidersHorizontal, SwitchCamera, Upload } from 'lucide-react'
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel'
import { Button } from '@/components/ui/button'
import { Input, Label } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Checkbox, Tabs } from '@/components/ui/primitives'
import { AIDisclaimer, DemoBadge, PageHeader, SourceBadge, UnavailableState } from '@/components/feedback/states'
import { api } from '@/services/api/endpoints'
import { describeError } from '@/services/api/client'
import { useWounds } from '@/services/queries'
import { useSessionStore } from '@/stores/session'
import { demoAIResult, demoWoundAreaSeries } from '@/mocks/fixtures'
import { formatDate } from '@/lib/utils'
import type { AIResult } from '@/types/domain'

export function WoundLensPage() {
  const [params] = useSearchParams()
  const isDemo = useSessionStore((s) => s.isDemo)
  const wounds = useWounds()

  const [tab, setTab] = React.useState(params.get('mode') === 'camera' ? 'capture' : 'capture')
  const [cameraActive, setCameraActive] = React.useState(false)
  const [facingMode, setFacingMode] = React.useState<'environment' | 'user'>('environment')
  const [cameraError, setCameraError] = React.useState<string | null>(null)
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null)
  const [location, setLocation] = React.useState('Left ankle — lateral')
  const [capturedDate, setCapturedDate] = React.useState(() => new Date().toISOString().slice(0, 10))
  const [scaleRef, setScaleRef] = React.useState(false)
  const [qualityMsg, setQualityMsg] = React.useState<{ ok: boolean; note: string } | null>(null)
  const [analysisLoading, setAnalysisLoading] = React.useState(false)
  const [analysisError, setAnalysisError] = React.useState<string | null>(null)
  const [analysisResult, setAnalysisResult] = React.useState<AIResult | null>(null)
  const [overlayOpacity, setOverlayOpacity] = React.useState(55)

  const videoRef = React.useRef<HTMLVideoElement>(null)
  const streamRef = React.useRef<MediaStream | null>(null)

  const stopCamera = React.useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    setCameraActive(false)
  }, [])

  React.useEffect(() => () => stopCamera(), [stopCamera])

  const startCamera = async (mode: 'environment' | 'user' = facingMode) => {
    setCameraError(null)
    stopCamera()
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera access is not available in this browser. Upload a photo instead.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: mode }, audio: false })
      streamRef.current = stream
      setCameraActive(true)
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream
        }
      })
    } catch {
      setCameraError('Camera permission denied or no camera device detected. You can upload an image file below.')
    }
  }

  const snapPhoto = () => {
    const v = videoRef.current
    if (!v) return
    const c = document.createElement('canvas')
    c.width = v.videoWidth || 640
    c.height = v.videoHeight || 480
    const ctx = c.getContext('2d')
    if (!ctx) return
    ctx.drawImage(v, 0, 0, c.width, c.height)
    const url = c.toDataURL('image/jpeg', 0.9)
    setPreviewUrl(url)
    runBasicQualityCheck(url)
    stopCamera()
  }

  const onFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const url = URL.createObjectURL(file)
    setPreviewUrl(url)
    setAnalysisResult(null)
    setAnalysisError(null)
    runBasicQualityCheck(url)
  }

  const runBasicQualityCheck = (src: string) => {
    const img = new Image()
    img.onload = () => {
      if (img.width < 320 || img.height < 240) {
        setQualityMsg({ ok: false, note: `Low resolution (${img.width}×${img.height}). Retake closer in bright, even light.` })
      } else {
        setQualityMsg({ ok: true, note: `Basic framing pre-check passed (${img.width}×${img.height}px).` })
      }
    }
    img.src = src
  }

  const requestAnalysis = async () => {
    setAnalysisLoading(true)
    setAnalysisError(null)
    try {
      const res = await api.wound.analyse({
        photoRef: previewUrl ?? 'local-upload',
        location,
        scaleReference: scaleRef,
      })
      setAnalysisResult(res)
      setTab('compare')
    } catch (err) {
      setAnalysisError(describeError(err))
    } finally {
      setAnalysisLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="WoundLens · Visual Documentation"
        title="Wound Documentation & Visual Tracking"
        description="Structured capture, framing quality checks, dated comparison, and CareLink sharing for professional review. Not a diagnostic engine."
        badge={isDemo ? <DemoBadge /> : undefined}
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link to="/app/carelink?source=woundlens">
              <Radio /> Share via CareLink
            </Link>
          </Button>
        }
      />

      <AIDisclaimer />

      <Tabs
        value={tab}
        onValueChange={setTab}
        layoutId="woundlens-tabs"
        items={[
          { value: 'capture', label: 'Capture & Upload', icon: <Camera /> },
          { value: 'compare', label: 'Comparison & AI Output', icon: <SlidersHorizontal /> },
          { value: 'timeline', label: 'Timeline & Area', icon: <Ruler /> },
        ]}
      />

      {tab === 'capture' && (
        <div className="grid gap-5 lg:grid-cols-[1.35fr_1fr]">
          <Panel>
            <PanelHeader
              icon={<Camera />}
              title="Camera & Photo Intake"
              description="Original file is preserved unchanged; avoid capturing unnecessary patient-identifying marks."
            />
            <PanelBody className="space-y-4">
              <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-2xl border border-dashed border-border-strong bg-muted/40">
                {cameraActive ? (
                  <>
                    <video ref={videoRef} autoPlay playsInline muted className="h-full w-full object-cover" />
                    {/* Framing reticle */}
                    <div className="pointer-events-none absolute inset-6 rounded-2xl border-2 border-dashed border-aurora/60" aria-hidden />
                  </>
                ) : previewUrl ? (
                  <img src={previewUrl} alt="Captured wound preview" className="h-full w-full object-contain" />
                ) : (
                  <div className="px-6 text-center text-sm text-muted-foreground">
                    <Camera className="mx-auto mb-2 size-8 opacity-60" aria-hidden />
                    <p>Start the camera or upload a wound photograph.</p>
                  </div>
                )}
              </div>

              {cameraError && (
                <p role="alert" className="rounded-xl border border-warning/30 bg-warning/10 px-3.5 py-2.5 text-xs text-warning">
                  {cameraError}
                </p>
              )}

              {qualityMsg && (
                <div className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs ${qualityMsg.ok ? 'border-success/30 bg-success/10 text-success' : 'border-warning/30 bg-warning/10 text-warning'}`}>
                  <CheckCircle2 className="size-4 shrink-0" aria-hidden />
                  <span>{qualityMsg.note}</span>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {!cameraActive ? (
                  <Button type="button" onClick={() => startCamera(facingMode)}>
                    <Camera /> Open camera
                  </Button>
                ) : (
                  <>
                    <Button type="button" onClick={snapPhoto}>
                      Capture frame
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        const next = facingMode === 'environment' ? 'user' : 'environment'
                        setFacingMode(next)
                        startCamera(next)
                      }}
                    >
                      <SwitchCamera /> Flip camera
                    </Button>
                    <Button type="button" variant="ghost" onClick={stopCamera}>
                      Cancel
                    </Button>
                  </>
                )}

                <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-border-strong px-4 py-2 text-sm font-medium hover:border-primary/60">
                  <Upload className="size-4" aria-hidden />
                  <span>{previewUrl ? 'Replace image' : 'Upload photo'}</span>
                  <input type="file" accept="image/*" className="sr-only" onChange={onFileUpload} />
                </label>

                {previewUrl && (
                  <Button type="button" variant="ghost" onClick={() => { setPreviewUrl(null); setQualityMsg(null); setAnalysisResult(null) }}>
                    <RefreshCw /> Retake
                  </Button>
                )}
              </div>
            </PanelBody>
          </Panel>

          <div className="space-y-4">
            <Panel>
              <PanelHeader title="Capture Metadata & Guidance" />
              <PanelBody className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="wound-location">Anatomical location</Label>
                  <Input id="wound-location" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Left ankle — lateral" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="wound-date">Capture date</Label>
                  <Input id="wound-date" type="date" value={capturedDate} onChange={(e) => setCapturedDate(e.target.value)} />
                </div>
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border p-3 text-xs">
                  <Checkbox checked={scaleRef} onCheckedChange={(v) => setScaleRef(Boolean(v))} />
                  <span>
                    <strong className="block text-foreground">Scale reference visible in frame</strong>
                    <span className="text-muted-foreground">Area estimation is only enabled when a valid calibration marker is present.</span>
                  </span>
                </label>

                <ul className="space-y-1.5 text-xs text-muted-foreground">
                  <li>• Hold camera parallel to the surface at ~25–30 cm.</li>
                  <li>• Use diffuse natural light; avoid harsh flash glare.</li>
                  <li>• Exclude faces, ID bands, or unnecessary identifiers.</li>
                </ul>

                <Button type="button" className="w-full" disabled={!previewUrl} loading={analysisLoading} onClick={requestAnalysis}>
                  Request CNN / U-Net segmentation
                </Button>

                {analysisError && (
                  <UnavailableState
                    title="WoundLens ML endpoint unavailable"
                    description={analysisError}
                    action={
                      isDemo && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setAnalysisResult({ ...demoAIResult, timestamp: new Date().toISOString() })
                            setTab('compare')
                          }}
                        >
                          Inspect synthetic fixture result
                        </Button>
                      )
                    }
                  />
                )}
              </PanelBody>
            </Panel>
          </div>
        </div>
      )}

      {tab === 'compare' && (
        <div className="grid gap-5 lg:grid-cols-[1.35fr_1fr]">
          <Panel>
            <PanelHeader
              icon={<SlidersHorizontal />}
              title="Original vs Segmentation Overlay"
              description="Overlays come only from a connected U-Net model or explicitly labelled synthetic fixture."
              action={analysisResult ? <DemoBadge label="Fixture" /> : undefined}
            />
            <PanelBody className="space-y-4">
              {!analysisResult ? (
                <UnavailableState
                  title="No segmentation artifact loaded"
                  description="Run an analysis with a connected backend or inspect the synthetic fixture in demo mode."
                  action={
                    isDemo && (
                      <Button size="sm" variant="secondary" onClick={() => setAnalysisResult(demoAIResult)}>
                        Load synthetic fixture metadata
                      </Button>
                    )
                  }
                />
              ) : (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="rounded-xl border border-border p-3">
                      <p className="mb-2 text-xs font-semibold">Original image</p>
                      <div className="grid aspect-square place-items-center overflow-hidden rounded-lg bg-muted">
                        {previewUrl ? (
                          <img src={previewUrl} alt="Original wound" className="h-full w-full object-cover" />
                        ) : (
                          <span className="px-4 text-center text-xs text-muted-foreground">Synthetic placeholder (no patient photo stored)</span>
                        )}
                      </div>
                    </div>
                    <div className="rounded-xl border border-border p-3">
                      <div className="mb-2 flex items-center justify-between text-xs">
                        <span className="font-semibold">Overlay view</span>
                        <span className="font-mono text-muted-foreground">{overlayOpacity}%</span>
                      </div>
                      <div className="relative grid aspect-square place-items-center overflow-hidden rounded-lg bg-muted">
                        {previewUrl ? (
                          <img src={previewUrl} alt="Overlay base" className="h-full w-full object-cover" />
                        ) : (
                          <span className="px-4 text-center text-xs text-muted-foreground">Awaiting output artifact from U-Net worker</span>
                        )}
                        {analysisResult.outputArtifacts.length > 0 && (
                          <div className="pointer-events-none absolute inset-0 bg-aurora/35" style={{ opacity: overlayOpacity / 100 }} />
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="overlay-opacity">Overlay opacity ({overlayOpacity}%)</Label>
                    <input
                      id="overlay-opacity"
                      type="range"
                      min={0}
                      max={100}
                      value={overlayOpacity}
                      onChange={(e) => setOverlayOpacity(Number(e.target.value))}
                      className="w-full accent-[var(--rr-aurora)]"
                    />
                  </div>
                </>
              )}
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader icon={<Info />} title="Model Provenance & Limitations" />
            <PanelBody className="space-y-3 text-xs">
              <div className="rounded-xl border border-border p-3 space-y-1.5">
                <p><span className="text-muted-foreground">Model ID:</span> <span className="font-mono">{analysisResult?.modelId ?? 'Not connected'}</span></p>
                <p><span className="text-muted-foreground">Version:</span> <span className="font-mono">{analysisResult?.modelVersion ?? '—'}</span></p>
                <p><span className="text-muted-foreground">Task:</span> <span className="font-mono">{analysisResult?.taskName ?? 'wound_segmentation'}</span></p>
                <p><span className="text-muted-foreground">Scale reference:</span> {scaleRef || analysisResult?.measurements?.scaleReferenceDetected ? 'Present' : 'Not detected — area not calculated'}</p>
              </div>
              {analysisResult?.qualityWarnings.map((w) => (
                <p key={w} className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 p-2.5 text-warning">
                  <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>{w}</span>
                </p>
              ))}
              <p className="leading-relaxed text-muted-foreground">
                WoundLens provides visual documentation and region-tracking support only. It does not determine infection status, healing trajectory diagnoses, or treatment plans.
              </p>
            </PanelBody>
          </Panel>
        </div>
      )}

      {tab === 'timeline' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Panel>
            <PanelHeader
              icon={<Ruler />}
              title="Visible-Area Measurement History"
              description="Measurements appear only when a calibrated scale reference was detected."
              action={<SourceBadge source={wounds.data?.source} />}
            />
            <PanelBody>
              {isDemo ? (
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={demoWoundAreaSeries.map((d) => ({ ...d, label: formatDate(d.date) }))}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(164,184,190,0.18)" />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#A4B8BE' }} />
                      <YAxis unit=" cm²" tick={{ fontSize: 11, fill: '#A4B8BE' }} />
                      <RTooltip />
                      <Area type="monotone" dataKey="areaCm2" stroke="#37D8C5" fill="#37D8C5" fillOpacity={0.2} name="Visible area (cm²)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <UnavailableState title="No calibrated area measurements" description="Capture entries with a scale reference and connected measurement worker." />
              )}
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader title="Recorded Wound Entries" action={<SourceBadge source={wounds.data?.source} />} />
            <PanelBody className="space-y-2.5">
              {wounds.data?.data.map((w) => (
                <div key={w.id} className="flex items-center justify-between gap-3 rounded-xl border border-border p-3 text-xs">
                  <div>
                    <p className="font-semibold">{w.location}</p>
                    <p className="text-muted-foreground">{formatDate(w.capturedAt)} · Scale ref: {w.scaleReference ? 'Yes' : 'No'}</p>
                  </div>
                  <Badge tone={w.quality === 'good' ? 'success' : 'warning'}>{w.quality.replace('_', ' ')}</Badge>
                </div>
              ))}
            </PanelBody>
          </Panel>
        </div>
      )}
    </div>
  )
}
