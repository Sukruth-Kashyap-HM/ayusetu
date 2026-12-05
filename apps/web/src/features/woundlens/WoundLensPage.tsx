import * as React from 'react'
import { Camera, CheckCircle2, FileDown, Info, RefreshCw, ShieldAlert, SlidersHorizontal, SwitchCamera, Upload } from 'lucide-react'
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel'
import { Button } from '@/components/ui/button'
import { Input, Label } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Checkbox, Tabs } from '@/components/ui/primitives'
import { AIDisclaimer, PageHeader, RequireLiveAuthNotice } from '@/components/feedback/states'
import { api } from '@/services/api/endpoints'
import { describeError } from '@/services/api/client'
import type { AIResult } from '@/types/domain'
import { toast } from 'sonner'

export function WoundLensPage() {
  const [tab, setTab] = React.useState('capture')
  const [cameraActive, setCameraActive] = React.useState(false)
  const [facingMode, setFacingMode] = React.useState<'environment' | 'user'>('environment')
  const [cameraError, setCameraError] = React.useState<string | null>(null)
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null)
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null)
  const [location, setLocation] = React.useState('Left ankle — outer side')
  const [capturedDate, setCapturedDate] = React.useState(() => new Date().toISOString().slice(0, 10))
  const [scaleRef, setScaleRef] = React.useState(false)
  const [qualityMsg, setQualityMsg] = React.useState<{ ok: boolean; note: string } | null>(null)
  const [analysisLoading, setAnalysisLoading] = React.useState(false)
  const [analysisError, setAnalysisError] = React.useState<string | null>(null)
  const [analysisResult, setAnalysisResult] = React.useState<AIResult | null>(null)
  const [overlayOpacity, setOverlayOpacity] = React.useState(55)
  const [savingPdf, setSavingPdf] = React.useState(false)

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
      setCameraError('Live camera not available here. Use "Upload or Take Photo" below.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: mode }, audio: false })
      streamRef.current = stream
      setCameraActive(true)
      requestAnimationFrame(() => {
        if (videoRef.current) videoRef.current.srcObject = stream
      })
    } catch {
      setCameraError('Camera permission denied or HTTPS needed. Use "Upload or Take Photo" below.')
    }
  }

  const runBasicQualityCheck = (src: string) => {
    const img = new Image()
    img.onload = () => {
      if (img.width < 320 || img.height < 240) {
        setQualityMsg({ ok: false, note: `Photo resolution is small (${img.width}x${img.height}). Move closer in good light.` })
      } else {
        setQualityMsg({ ok: true, note: `Photo resolution looks clear (${img.width}x${img.height}px). Ready for Wound Check.` })
      }
    }
    img.src = src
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
    c.toBlob(
      (blob) => {
        if (!blob) return
        const file = new File([blob], `wound-capture-${Date.now()}.jpg`, { type: 'image/jpeg' })
        const url = URL.createObjectURL(file)
        setSelectedFile(file)
        setPreviewUrl(url)
        setAnalysisResult(null)
        setAnalysisError(null)
        runBasicQualityCheck(url)
        stopCamera()
      },
      'image/jpeg',
      0.92,
    )
  }

  const onFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const url = URL.createObjectURL(file)
    setSelectedFile(file)
    setPreviewUrl(url)
    setAnalysisResult(null)
    setAnalysisError(null)
    runBasicQualityCheck(url)
  }

  const requestAnalysis = async () => {
    if (!selectedFile) {
      toast.error('Upload or capture a wound photograph first.')
      return
    }
    setAnalysisLoading(true)
    setAnalysisError(null)
    try {
      const res = await api.wound.analyse({
        photoRef: selectedFile.name,
        location: `${location} (${capturedDate})`,
        scaleReference: scaleRef,
        file: selectedFile,
      })
      setAnalysisResult(res)
      setTab('compare')
      toast.success(res.status === 'succeeded' ? 'Real U-Net wound segmentation completed.' : 'OpenCV photo check completed.')
    } catch (err) {
      setAnalysisError(describeError(err))
      toast.error(describeError(err))
    } finally {
      setAnalysisLoading(false)
    }
  }

  const saveReport = async () => {
    if (!analysisResult) return
    setSavingPdf(true)
    try {
      const res = await api.ai.generatePdf({
        title: `Wound Check Report — ${location}`,
        input_ref: analysisResult.inputRef,
        findings: analysisResult.findings.map((f) => f.label),
        quality_warnings: analysisResult.qualityWarnings,
      })
      toast.success(`Saved PDF (${res.byteSize} bytes) to My Health Records.`)
    } catch (err) {
      toast.error(describeError(err))
    } finally {
      setSavingPdf(false)
    }
  }

  const maskArtifact = analysisResult?.outputArtifacts?.find((a) => a.kind === 'segmentation_mask_png')
  const maskUrl = maskArtifact?.dataBase64 ? `data:${maskArtifact.mimeType};base64,${maskArtifact.dataBase64}` : null

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Wound Check · Real U-Net + OpenCV"
        title="Wound Photo & Visual Tracking"
        description="Take or upload a clear wound photo. Our trained PyTorch U-Net outlines the visible wound region and checks lighting quality for your doctor."
      />

      <AIDisclaimer />

      <RequireLiveAuthNotice />

      <Tabs
        value={tab}
        onValueChange={setTab}
        layoutId="woundlens-tabs"
        items={[
          { value: 'capture', label: '1. Take / Upload Photo', icon: <Camera /> },
          { value: 'compare', label: '2. Segmentation Mask & Report', icon: <SlidersHorizontal /> },
        ]}
      />

      {tab === 'capture' && (
        <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
          <Panel>
            <PanelHeader
              icon={<Camera />}
              title="Wound Photo Intake"
              description="Original photo is never modified. Avoid showing faces or ID numbers."
            />
            <PanelBody className="space-y-4">
              <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-2xl border border-dashed border-border-strong bg-muted/40">
                {cameraActive ? (
                  <>
                    <video ref={videoRef} autoPlay playsInline muted className="h-full w-full object-cover" />
                    <div className="pointer-events-none absolute inset-6 rounded-2xl border-2 border-dashed border-primary/60" aria-hidden />
                  </>
                ) : previewUrl ? (
                  <img src={previewUrl} alt="Captured wound preview" className="h-full w-full object-contain" />
                ) : (
                  <div className="px-6 text-center text-sm text-muted-foreground">
                    <Camera className="mx-auto mb-2 size-8 opacity-60" aria-hidden />
                    <p>Tap "Open camera" or "Upload or Take Photo" below.</p>
                  </div>
                )}
              </div>

              {cameraError && (
                <p role="alert" className="rounded-xl border border-warning/30 bg-warning/10 px-3.5 py-2.5 text-xs text-warning">
                  {cameraError}
                </p>
              )}

              {qualityMsg && (
                <div
                  className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs ${
                    qualityMsg.ok ? 'border-success/30 bg-success/10 text-success' : 'border-warning/30 bg-warning/10 text-warning'
                  }`}
                >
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
                    <Button type="button" onClick={snapPhoto}>Capture frame</Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        const next = facingMode === 'environment' ? 'user' : 'environment'
                        setFacingMode(next)
                        startCamera(next)
                      }}
                    >
                      <SwitchCamera /> Flip
                    </Button>
                    <Button type="button" variant="ghost" onClick={stopCamera}>Cancel</Button>
                  </>
                )}

                <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-border-strong px-4 py-2 text-sm font-medium hover:border-primary/60">
                  <Upload className="size-4" aria-hidden />
                  <span>{previewUrl ? 'Choose another photo' : 'Upload or Take Photo'}</span>
                  <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={onFileUpload} />
                </label>

                {previewUrl && (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setPreviewUrl(null)
                      setSelectedFile(null)
                      setQualityMsg(null)
                      setAnalysisResult(null)
                    }}
                  >
                    <RefreshCw /> Clear
                  </Button>
                )}
              </div>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader title="Body Area & Run Analysis" />
            <PanelBody className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="wound-location">Where is the wound located?</Label>
                <Input id="wound-location" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Foot, Ankle, Hand" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="wound-date">Date photo was taken</Label>
                <Input id="wound-date" type="date" value={capturedDate} onChange={(e) => setCapturedDate(e.target.value)} />
              </div>
              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border p-3 text-xs">
                <Checkbox checked={scaleRef} onCheckedChange={(v) => setScaleRef(Boolean(v))} />
                <span>
                  <strong className="block text-foreground">Small ruler or coin placed next to wound</strong>
                  <span className="text-muted-foreground">Helps calibrate size safely. Never guess exact size without a ruler.</span>
                </span>
              </label>

              <ul className="space-y-1.5 text-xs text-muted-foreground">
                <li>• Hold camera ~25 cm away in clean daylight.</li>
                <li>• Avoid harsh flash reflections.</li>
              </ul>

              <Button type="button" className="w-full" disabled={!selectedFile} loading={analysisLoading} onClick={requestAnalysis}>
                Run Wound Check (U-Net Model)
              </Button>

              {analysisError && (
                <p role="alert" className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs text-danger">
                  {analysisError}
                </p>
              )}
            </PanelBody>
          </Panel>
        </div>
      )}

      {tab === 'compare' && (
        <div className="grid gap-5 lg:grid-cols-[1.35fr_1fr]">
          <Panel>
            <PanelHeader
              icon={<SlidersHorizontal />}
              title="Original Photo vs Real U-Net Mask"
              description="Highlighted mask pixels come from the trained PyTorch WoundUNet model."
              action={analysisResult && <Badge tone={analysisResult.status === 'succeeded' ? 'success' : 'warning'}>{analysisResult.status}</Badge>}
            />
            <PanelBody className="space-y-4">
              {!analysisResult ? (
                <div className="rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
                  Upload or capture a wound photo first and click <strong>Run Wound Check (U-Net Model)</strong>.
                </div>
              ) : (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="rounded-xl border border-border p-3">
                      <p className="mb-2 text-xs font-semibold">Original photo</p>
                      <div className="grid aspect-square place-items-center overflow-hidden rounded-lg bg-muted">
                        {previewUrl && <img src={previewUrl} alt="Original wound" className="h-full w-full object-contain" />}
                      </div>
                    </div>
                    <div className="rounded-xl border border-border p-3">
                      <div className="mb-2 flex items-center justify-between text-xs">
                        <span className="font-semibold">U-Net Segmentation Mask</span>
                        <span className="font-mono text-muted-foreground">{overlayOpacity}%</span>
                      </div>
                      <div className="relative grid aspect-square place-items-center overflow-hidden rounded-lg bg-muted">
                        {previewUrl && <img src={previewUrl} alt="Wound overlay base" className="h-full w-full object-contain" />}
                        {maskUrl && (
                          <img
                            src={maskUrl}
                            alt="WoundUNet segmentation mask"
                            style={{ opacity: overlayOpacity / 100 }}
                            className="pointer-events-none absolute inset-0 h-full w-full object-contain mix-blend-screen"
                          />
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="overlay-opacity">Mask overlay strength ({overlayOpacity}%)</Label>
                    <input
                      id="overlay-opacity"
                      type="range"
                      min={0}
                      max={100}
                      value={overlayOpacity}
                      onChange={(e) => setOverlayOpacity(Number(e.target.value))}
                      className="w-full accent-primary"
                    />
                  </div>
                </>
              )}
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader icon={<Info />} title="Check Results & Doctor Summary" />
            <PanelBody className="space-y-3 text-xs">
              {analysisResult && (
                <>
                  <div className="space-y-1.5 rounded-xl border border-border p-3">
                    <p><span className="text-muted-foreground">Model:</span> <span className="font-mono">{analysisResult.modelId} ({analysisResult.modelVersion})</span></p>
                    <p><span className="text-muted-foreground">Body area:</span> {location}</p>
                    {analysisResult.findings.map((f, idx) => (
                      <p key={idx} className="font-medium text-foreground">{f.label}</p>
                    ))}
                  </div>
                  {analysisResult.qualityWarnings.map((w) => (
                    <p key={w} className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 p-2.5 text-warning">
                      <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                      <span>{w}</span>
                    </p>
                  ))}
                  <Button type="button" className="w-full" loading={savingPdf} onClick={saveReport}>
                    <FileDown /> Save PDF to My Health Records
                  </Button>
                </>
              )}
              <p className="leading-relaxed text-muted-foreground">
                This tool helps document visible wound area cleanly for a doctor. Always visit a qualified health clinic if redness spreads, pain worsens, or fever appears.
              </p>
            </PanelBody>
          </Panel>
        </div>
      )}
    </div>
  )
}
