import * as React from 'react'
import {
  Contrast,
  FolderOpen,
  Move,
  RefreshCw,
  RotateCw,
  Ruler,
  SlidersHorizontal,
  Sun,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { Panel, PanelBody, PanelHeader, Mono } from '@/components/ui/panel'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/input'
import { PageHeader, RequireLiveAuthNotice } from '@/components/feedback/states'
import { api } from '@/services/api/endpoints'
import { describeError } from '@/services/api/client'
import { toast } from 'sonner'

interface ViewerMeta {
  filename: string
  width: number
  height: number
  modality: string
  studyDescription: string
  patientRef: string
  studyInstanceUid: string
}

export function ImagingViewerPage() {
  const canvasRef = React.useRef<HTMLCanvasElement>(null)
  const imgRef = React.useRef<HTMLImageElement | null>(null)

  const [meta, setMeta] = React.useState<ViewerMeta | null>(null)
  const [zoom, setZoom] = React.useState(1)
  const [pan, setPan] = React.useState({ x: 0, y: 0 })
  const [brightness, setBrightness] = React.useState(100)
  const [contrast, setContrast] = React.useState(100)
  const [invert, setInvert] = React.useState(false)
  const [rotation, setRotation] = React.useState(0)
  const [tool, setTool] = React.useState<'pan' | 'measure'>('pan')
  const [measurePts, setMeasurePts] = React.useState<{ x: number; y: number }[]>([])
  const [loading, setLoading] = React.useState(false)

  const dragStart = React.useRef<{ x: number; y: number; px: number; py: number } | null>(null)

  const drawCanvas = React.useCallback(() => {
    const canvas = canvasRef.current
    const img = imgRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = '#090D16'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    if (!img) return

    ctx.save()
    ctx.translate(canvas.width / 2 + pan.x, canvas.height / 2 + pan.y)
    ctx.rotate((rotation * Math.PI) / 180)
    ctx.scale(zoom, zoom)
    ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) invert(${invert ? 100 : 0}%)`

    const fit = Math.min((canvas.width * 0.88) / img.width, (canvas.height * 0.88) / img.height)
    const w = img.width * fit
    const h = img.height * fit
    ctx.drawImage(img, -w / 2, -h / 2, w, h)
    ctx.restore()

    // Draw 2-point pixel ruler in screen space
    if (measurePts.length > 0) {
      ctx.save()
      ctx.strokeStyle = '#37D8C5'
      ctx.fillStyle = '#37D8C5'
      ctx.lineWidth = 2
      measurePts.forEach((pt) => {
        ctx.beginPath()
        ctx.arc(pt.x, pt.y, 5, 0, Math.PI * 2)
        ctx.fill()
      })
      if (measurePts.length === 2 && measurePts[0] && measurePts[1]) {
        const a = measurePts[0]
        const b = measurePts[1]
        ctx.beginPath()
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(b.x, b.y)
        ctx.stroke()
        const pxDist = Math.hypot(b.x - a.x, b.y - a.y) / zoom
        ctx.font = 'bold 13px sans-serif'
        ctx.fillText(`${pxDist.toFixed(1)} px`, (a.x + b.x) / 2 + 8, (a.y + b.y) / 2 - 8)
      }
      ctx.restore()
    }
  }, [zoom, pan, brightness, contrast, invert, rotation, measurePts])

  React.useEffect(() => {
    drawCanvas()
  }, [drawCanvas])

  const loadSrc = (src: string, nextMeta: ViewerMeta) => {
    const im = new Image()
    im.onload = () => {
      imgRef.current = im
      setMeta({ ...nextMeta, width: im.width, height: im.height })
      setZoom(1)
      setPan({ x: 0, y: 0 })
      setBrightness(100)
      setContrast(100)
      setInvert(false)
      setRotation(0)
      setMeasurePts([])
      requestAnimationFrame(drawCanvas)
    }
    im.src = src
  }

  const onFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setLoading(true)
    try {
      if (file.name.toLowerCase().endsWith('.dcm') || file.type === 'application/dicom') {
        const res = await api.studies.previewDicom(file)
        loadSrc(`data:image/png;base64,${res.pngBase64}`, {
          filename: res.filename,
          width: res.width,
          height: res.height,
          modality: res.modality,
          studyDescription: res.studyDescription,
          patientRef: res.patientRef,
          studyInstanceUid: res.studyInstanceUid,
        })
        toast.success(`Decoded DICOM ${res.modality} slice cleanly.`)
      } else {
        loadSrc(URL.createObjectURL(file), {
          filename: file.name,
          width: 0,
          height: 0,
          modality: 'Image',
          studyDescription: file.name,
          patientRef: 'Local Scan',
          studyInstanceUid: '—',
        })
      }
    } catch (err) {
      toast.error(describeError(err))
    } finally {
      setLoading(false)
    }
  }

  const resetAll = () => {
    setZoom(1)
    setPan({ x: 0, y: 0 })
    setBrightness(100)
    setContrast(100)
    setInvert(false)
    setRotation(0)
    setMeasurePts([])
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const x = ((e.clientX - rect.left) * canvas.width) / rect.width
    const y = ((e.clientY - rect.top) * canvas.height) / rect.height

    if (tool === 'measure') {
      setMeasurePts((pts) => (pts.length >= 2 ? [{ x, y }] : [...pts, { x, y }]))
      return
    }
    dragStart.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y }
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStart.current || tool !== 'pan') return
    setPan({
      x: dragStart.current.px + (e.clientX - dragStart.current.x),
      y: dragStart.current.py + (e.clientY - dragStart.current.y),
    })
  }

  const handlePointerUp = () => {
    dragStart.current = null
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Interactive Medical Scan & DICOM Viewer"
        title="Scan & DICOM Viewer"
        description="Open any medical X-ray photo or .dcm DICOM file directly in your browser. Zoom, pan, adjust contrast/brightness, invert grayscale, rotate, or measure pixel distance."
        actions={
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow transition hover:opacity-95">
            <FolderOpen className="size-4" />
            <span>{loading ? 'Decoding…' : 'Open Scan or .dcm File'}</span>
            <input type="file" accept="image/*,.dcm,application/dicom" className="sr-only" onChange={onFileSelected} />
          </label>
        }
      />

      <RequireLiveAuthNotice />

      {/* Interactive Toolbar — every control works */}
      <Panel>
        <PanelBody className="flex flex-wrap items-center gap-2 py-3 text-xs">
          <Button type="button" size="sm" variant={tool === 'pan' ? 'primary' : 'outline'} onClick={() => setTool('pan')}>
            <Move /> Pan
          </Button>
          <Button type="button" size="sm" variant={tool === 'measure' ? 'primary' : 'outline'} onClick={() => setTool('measure')}>
            <Ruler /> Measure
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setZoom((z) => Math.min(5, +(z + 0.25).toFixed(2)))}>
            <ZoomIn /> Zoom +
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setZoom((z) => Math.max(0.25, +(z - 0.25).toFixed(2)))}>
            <ZoomOut /> Zoom -
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setRotation((r) => (r + 90) % 360)}>
            <RotateCw /> Rotate 90°
          </Button>
          <Button type="button" size="sm" variant={invert ? 'secondary' : 'outline'} onClick={() => setInvert((v) => !v)}>
            <SlidersHorizontal /> Invert
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={resetAll}>
            <RefreshCw /> Reset
          </Button>
          <Badge tone="neutral" className="ml-auto">{Math.round(zoom * 100)}% · {rotation}°</Badge>
        </PanelBody>
      </Panel>

      <div className="grid gap-5 lg:grid-cols-[1fr_290px]">
        <Panel>
          <PanelBody className="p-3">
            <div className="relative overflow-hidden rounded-2xl border border-border bg-[#090D16]">
              <canvas
                ref={canvasRef}
                width={900}
                height={560}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerLeave={handlePointerUp}
                className={`h-[440px] w-full touch-none ${tool === 'measure' ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'}`}
              />
              {!meta && (
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-white/75">
                  <FolderOpen className="mb-3 size-10 opacity-70" />
                  <p className="text-sm font-semibold">No scan loaded yet</p>
                  <p className="mt-1 max-w-sm text-xs text-white/60">Click "Open Scan or .dcm File" above to view X-rays, scans, or DICOM slices with real window/level adjustment.</p>
                </div>
              )}
            </div>
          </PanelBody>
        </Panel>

        <div className="space-y-4">
          <Panel>
            <PanelHeader title="Window & Brightness" />
            <PanelBody className="space-y-4 text-xs">
              <div className="space-y-1">
                <Label htmlFor="v-bright" className="flex items-center gap-1.5"><Sun className="size-3.5" /> Brightness ({brightness}%)</Label>
                <input id="v-bright" type="range" min={30} max={220} value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} className="w-full accent-primary" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="v-contrast" className="flex items-center gap-1.5"><Contrast className="size-3.5" /> Contrast ({contrast}%)</Label>
                <input id="v-contrast" type="range" min={40} max={240} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} className="w-full accent-primary" />
              </div>
              <p className="text-[11px] text-muted-foreground">
                Tip: Switch tool to <strong>Measure</strong> and click 2 points on the scan to measure pixel distance.
              </p>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader title="Scan / DICOM Details" />
            <PanelBody className="space-y-2 text-xs">
              {meta ? (
                <>
                  <p><span className="text-muted-foreground">File:</span> {meta.filename}</p>
                  <p><span className="text-muted-foreground">Modality:</span> {meta.modality}</p>
                  <p><span className="text-muted-foreground">Dimensions:</span> {meta.width} × {meta.height} px</p>
                  <p><span className="text-muted-foreground">Description:</span> {meta.studyDescription}</p>
                  <p><span className="text-muted-foreground">Patient Ref:</span> <Mono>{meta.patientRef}</Mono></p>
                  <p className="break-all"><span className="text-muted-foreground">Study UID:</span> <Mono>{meta.studyInstanceUid}</Mono></p>
                </>
              ) : (
                <p className="text-muted-foreground">Load an image or DICOM file to inspect metadata.</p>
              )}
            </PanelBody>
          </Panel>
        </div>
      </div>
    </div>
  )
}
