import * as React from 'react'
import { Link } from 'react-router'
import {
  Contrast,
  Eye,
  FolderOpen,
  Move,
  RefreshCw,
  RotateCw,
  Ruler,
  SlidersHorizontal,
  Sparkles,
  SplitSquareHorizontal,
  Sun,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { Panel, PanelBody, PanelHeader, Mono } from '@/components/ui/panel'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Label, NativeSelect } from '@/components/ui/input'
import { Switch } from '@/components/ui/primitives'
import { PageHeader } from '@/components/feedback/states'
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

type CvFilterMode = 'none' | 'clahe' | 'edge' | 'sharpen' | 'thermal'
type WindowPreset = 'default' | 'lung' | 'bone' | 'soft' | 'high'

const WINDOW_PRESETS: Record<WindowPreset, { label: string; brightness: number; contrast: number; invert: boolean }> = {
  default: { label: 'Default', brightness: 100, contrast: 100, invert: false },
  lung: { label: 'Lung Window', brightness: 118, contrast: 135, invert: false },
  bone: { label: 'Bone / Fracture', brightness: 88, contrast: 165, invert: false },
  soft: { label: 'Soft Tissue', brightness: 108, contrast: 120, invert: false },
  high: { label: 'Inverted / Subtle', brightness: 105, contrast: 145, invert: true },
}

function applyCanvasPixelFilter(srcCanvas: HTMLCanvasElement, mode: CvFilterMode): HTMLCanvasElement {
  if (mode === 'none') return srcCanvas
  const w = srcCanvas.width
  const h = srcCanvas.height
  const out = document.createElement('canvas')
  out.width = w
  out.height = h
  const sctx = srcCanvas.getContext('2d')
  const octx = out.getContext('2d')
  if (!sctx || !octx) return srcCanvas

  const imgData = sctx.getImageData(0, 0, w, h)
  const data = imgData.data
  const gray = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) {
    const p = i * 4
    gray[i] = 0.299 * data[p]! + 0.587 * data[p + 1]! + 0.114 * data[p + 2]!
  }

  if (mode === 'clahe') {
    const hist = new Uint32Array(256)
    for (let i = 0; i < gray.length; i++) {
      const bin = Math.min(255, Math.max(0, gray[i]! | 0))
      hist[bin] = (hist[bin] ?? 0) + 1
    }
    const cdf = new Float32Array(256)
    let acc = 0
    for (let i = 0; i < 256; i++) {
      acc += hist[i]!
      cdf[i] = acc / gray.length
    }
    for (let i = 0; i < gray.length; i++) {
      const val = Math.round(cdf[Math.min(255, Math.max(0, gray[i]! | 0))]! * 255)
      const p = i * 4
      data[p] = val
      data[p + 1] = val
      data[p + 2] = val
    }
  } else if (mode === 'edge') {
    const outBuf = new Uint8ClampedArray(data.length)
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x
        const gx =
          -gray[idx - w - 1]! + gray[idx - w + 1]! - 2 * gray[idx - 1]! + 2 * gray[idx + 1]! - gray[idx + w - 1]! + gray[idx + w + 1]!
        const gy =
          -gray[idx - w - 1]! - 2 * gray[idx - w]! - gray[idx - w + 1]! + gray[idx + w - 1]! + 2 * gray[idx + w]! + gray[idx + w + 1]!
        const mag = Math.min(255, Math.round(Math.hypot(gx, gy)))
        const p = idx * 4
        outBuf[p] = mag
        outBuf[p + 1] = Math.min(255, Math.round(mag * 1.1))
        outBuf[p + 2] = Math.min(255, Math.round(mag * 1.25))
        outBuf[p + 3] = 255
      }
    }
    imgData.data.set(outBuf)
  } else if (mode === 'sharpen') {
    const outBuf = new Uint8ClampedArray(data.length)
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x
        const sharp = 5 * gray[idx]! - gray[idx - 1]! - gray[idx + 1]! - gray[idx - w]! - gray[idx + w]!
        const v = Math.min(255, Math.max(0, Math.round(sharp)))
        const p = idx * 4
        outBuf[p] = v
        outBuf[p + 1] = v
        outBuf[p + 2] = v
        outBuf[p + 3] = 255
      }
    }
    imgData.data.set(outBuf)
  } else if (mode === 'thermal') {
    for (let i = 0; i < gray.length; i++) {
      const t = gray[i]! / 255
      const p = i * 4
      data[p] = Math.min(255, Math.round(255 * Math.max(0, Math.min(1, 1.5 - Math.abs(4 * t - 3)))))
      data[p + 1] = Math.min(255, Math.round(255 * Math.max(0, Math.min(1, 1.5 - Math.abs(4 * t - 2)))))
      data[p + 2] = Math.min(255, Math.round(255 * Math.max(0, Math.min(1, 1.5 - Math.abs(4 * t - 1)))))
    }
  }

  octx.putImageData(imgData, 0, 0)
  return out
}

export function ImagingViewerPage() {
  const canvasRef = React.useRef<HTMLCanvasElement>(null)
  const imgRef = React.useRef<HTMLImageElement | null>(null)
  const filteredCanvasRef = React.useRef<HTMLCanvasElement | null>(null)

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
  const [cvMode, setCvMode] = React.useState<CvFilterMode>('none')
  const [preset, setPreset] = React.useState<WindowPreset>('default')
  const [splitCompare, setSplitCompare] = React.useState(false)
  const [magnifierOn, setMagnifierOn] = React.useState(false)
  const [pointerPos, setPointerPos] = React.useState<{ x: number; y: number } | null>(null)

  const dragStart = React.useRef<{ x: number; y: number; px: number; py: number } | null>(null)

  const rebuildFiltered = React.useCallback((img: HTMLImageElement, mode: CvFilterMode) => {
    const tmp = document.createElement('canvas')
    const maxDim = 640
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1))
    tmp.width = Math.max(1, Math.round(img.width * scale))
    tmp.height = Math.max(1, Math.round(img.height * scale))
    const tctx = tmp.getContext('2d')
    if (!tctx) return
    tctx.drawImage(img, 0, 0, tmp.width, tmp.height)
    filteredCanvasRef.current = applyCanvasPixelFilter(tmp, mode)
  }, [])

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

    const processed = filteredCanvasRef.current ?? img
    const fit = Math.min((canvas.width * 0.88) / img.width, (canvas.height * 0.88) / img.height)
    const w = img.width * fit
    const h = img.height * fit

    const renderLayer = (source: CanvasImageSource, clipRightHalf: boolean) => {
      ctx.save()
      if (clipRightHalf) {
        ctx.beginPath()
        ctx.rect(canvas.width / 2, 0, canvas.width / 2, canvas.height)
        ctx.clip()
      }
      ctx.translate(canvas.width / 2 + pan.x, canvas.height / 2 + pan.y)
      ctx.rotate((rotation * Math.PI) / 180)
      ctx.scale(zoom, zoom)
      ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) invert(${invert ? 100 : 0}%)`
      ctx.drawImage(source, -w / 2, -h / 2, w, h)
      ctx.restore()
    }

    if (splitCompare && cvMode !== 'none') {
      renderLayer(img, false)
      renderLayer(processed, true)
      ctx.save()
      ctx.strokeStyle = '#37D8C5'
      ctx.lineWidth = 2
      ctx.setLineDash([6, 4])
      ctx.beginPath()
      ctx.moveTo(canvas.width / 2, 0)
      ctx.lineTo(canvas.width / 2, canvas.height)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.font = 'bold 11px sans-serif'
      ctx.fillStyle = '#FFFFFF'
      ctx.fillText('ORIGINAL', 16, 22)
      ctx.fillStyle = '#37D8C5'
      ctx.fillText(`CV: ${cvMode.toUpperCase()}`, canvas.width / 2 + 12, 22)
      ctx.restore()
    } else {
      renderLayer(processed, false)
    }

    // Hover 2.2x pixel magnifier loupe
    if (magnifierOn && pointerPos) {
      const r = 68
      ctx.save()
      ctx.beginPath()
      ctx.arc(pointerPos.x, pointerPos.y, r, 0, Math.PI * 2)
      ctx.clip()
      ctx.fillStyle = '#090D16'
      ctx.fillRect(pointerPos.x - r, pointerPos.y - r, r * 2, r * 2)
      ctx.translate(pointerPos.x, pointerPos.y)
      ctx.scale(2.2, 2.2)
      ctx.translate(-pointerPos.x + canvas.width / 2 + pan.x, -pointerPos.y + canvas.height / 2 + pan.y)
      ctx.rotate((rotation * Math.PI) / 180)
      ctx.scale(zoom, zoom)
      ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) invert(${invert ? 100 : 0}%)`
      ctx.drawImage(processed, -w / 2, -h / 2, w, h)
      ctx.restore()
      ctx.save()
      ctx.strokeStyle = '#E4002B'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(pointerPos.x, pointerPos.y, r, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()
    }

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
  }, [zoom, pan, brightness, contrast, invert, rotation, measurePts, splitCompare, cvMode, magnifierOn, pointerPos])

  React.useEffect(() => {
    drawCanvas()
  }, [drawCanvas])

  React.useEffect(() => {
    if (imgRef.current) {
      rebuildFiltered(imgRef.current, cvMode)
      drawCanvas()
    }
  }, [cvMode, rebuildFiltered, drawCanvas])

  const loadSrc = (src: string, nextMeta: ViewerMeta) => {
    const img = new Image()
    img.onload = () => {
      imgRef.current = img
      rebuildFiltered(img, cvMode)
      setMeta({ ...nextMeta, width: nextMeta.width || img.width, height: nextMeta.height || img.height })
      setZoom(1)
      setPan({ x: 0, y: 0 })
      setMeasurePts([])
      drawCanvas()
    }
    img.src = src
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

  const applyPreset = (key: WindowPreset) => {
    const p = WINDOW_PRESETS[key]
    setPreset(key)
    setBrightness(p.brightness)
    setContrast(p.contrast)
    setInvert(p.invert)
  }

  const resetAll = () => {
    applyPreset('default')
    setCvMode('none')
    setSplitCompare(false)
    setMagnifierOn(false)
    setZoom(1)
    setPan({ x: 0, y: 0 })
    setRotation(0)
    setMeasurePts([])
  }

  const toCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return null
    const rect = canvas.getBoundingClientRect()
    return {
      x: ((e.clientX - rect.left) * canvas.width) / rect.width,
      y: ((e.clientY - rect.top) * canvas.height) / rect.height,
    }
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = toCanvasCoords(e)
    if (!pt) return
    if (tool === 'measure') {
      setMeasurePts((pts) => (pts.length >= 2 ? [pt] : [...pts, pt]))
      return
    }
    dragStart.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y }
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = toCanvasCoords(e)
    if (pt && magnifierOn) setPointerPos(pt)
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
        eyebrow="Interactive CV-Enhanced Scan & DICOM Viewer"
        title="Scan & DICOM Viewer Pro"
        description="Open PNG, JPG, or .dcm DICOM hospital scans directly in your browser. Apply Lung/Bone window presets, CV Histogram Contrast Equalization, Sobel Edge maps, Thermal false-color, 2.2x Loupe, Split Compare, and pixel ruler measurements."
        actions={
          <div className="flex flex-wrap gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow transition hover:opacity-95">
              <FolderOpen className="size-4" />
              <span>{loading ? 'Decoding…' : 'Open Scan or .dcm File'}</span>
              <input type="file" accept="image/*,.dcm,application/dicom" className="sr-only" onChange={onFileSelected} />
            </label>
            <Button variant="outline" size="sm" asChild>
              <Link to="/app/radiology">
                <Sparkles /> Run AI Check
              </Link>
            </Button>
          </div>
        }
      />

      {/* Interactive Toolbar — presets + CV filters */}
      <Panel>
        <PanelBody className="flex flex-wrap items-center gap-2 py-3 text-xs">
          <Button type="button" size="sm" variant={tool === 'pan' ? 'primary' : 'outline'} onClick={() => setTool('pan')}>
            <Move /> Pan
          </Button>
          <Button type="button" size="sm" variant={tool === 'measure' ? 'primary' : 'outline'} onClick={() => setTool('measure')}>
            <Ruler /> Measure
          </Button>
          <Button type="button" size="sm" variant={magnifierOn ? 'secondary' : 'outline'} onClick={() => setMagnifierOn((v) => !v)}>
            <Eye /> Loupe 2.2x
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
          <NativeSelect
            aria-label="CV Pixel Filter"
            value={cvMode}
            onChange={(e) => setCvMode(e.target.value as CvFilterMode)}
            className="h-8 w-auto text-xs"
          >
            <option value="none">CV Filter: Original</option>
            <option value="clahe">CV: Histogram Contrast (CLAHE)</option>
            <option value="edge">CV: Sobel Edge Highlight</option>
            <option value="sharpen">CV: Edge Sharpen</option>
            <option value="thermal">CV: Thermal Intensity Map</option>
          </NativeSelect>
          {cvMode !== 'none' && (
            <Button type="button" size="sm" variant={splitCompare ? 'secondary' : 'outline'} onClick={() => setSplitCompare((v) => !v)}>
              <SplitSquareHorizontal /> Split Compare
            </Button>
          )}
          <Button type="button" size="sm" variant="ghost" onClick={resetAll}>
            <RefreshCw /> Reset
          </Button>
          <span className="ml-auto font-mono text-muted-foreground">Zoom {Math.round(zoom * 100)}%</span>
        </PanelBody>
      </Panel>

      <div className="grid gap-5 lg:grid-cols-[1fr_295px]">
        <Panel>
          <PanelBody className="p-2">
            <canvas
              ref={canvasRef}
              width={860}
              height={540}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={() => {
                handlePointerUp()
                setPointerPos(null)
              }}
              className={`h-auto w-full rounded-xl bg-[#090D16] ${tool === 'measure' ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'}`}
            />
            {!meta && (
              <p className="py-3 text-center text-xs text-muted-foreground">
                Click &ldquo;Open Scan or .dcm File&rdquo; above to load any hospital DICOM slice or radiograph photo.
              </p>
            )}
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader title="Radiology Window & Tags" />
          <PanelBody className="space-y-4 text-xs">
            <div className="space-y-1.5">
              <Label>Window / Level Presets</Label>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(WINDOW_PRESETS) as WindowPreset[]).map((k) => (
                  <Button
                    key={k}
                    type="button"
                    size="sm"
                    variant={preset === k ? 'primary' : 'outline'}
                    onClick={() => applyPreset(k)}
                    className="justify-start text-[11px]"
                  >
                    {WINDOW_PRESETS[k].label}
                  </Button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="v-bright" className="flex items-center gap-1.5">
                <Sun className="size-3.5" /> Brightness ({brightness}%)
              </Label>
              <input id="v-bright" type="range" min={30} max={220} value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} className="w-full accent-primary" />
            </div>

            <div className="space-y-1">
              <Label htmlFor="v-contrast" className="flex items-center gap-1.5">
                <Contrast className="size-3.5" /> Contrast ({contrast}%)
              </Label>
              <input id="v-contrast" type="range" min={40} max={240} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} className="w-full accent-primary" />
            </div>

            <div className="flex items-center justify-between border-t border-border pt-3">
              <span className="font-medium">Split Original / Filtered</span>
              <Switch checked={splitCompare} onCheckedChange={setSplitCompare} aria-label="Split compare original vs filtered" />
            </div>

            <div className="space-y-1.5 border-t border-border pt-3">
              <p className="font-semibold">Loaded File / DICOM Info</p>
              {meta ? (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Modality</span>
                    <Badge tone="primary">{meta.modality}</Badge>
                  </div>
                  <p><strong className="text-muted-foreground">File:</strong> <Mono>{meta.filename}</Mono></p>
                  <p><strong className="text-muted-foreground">Dimensions:</strong> <Mono>{meta.width} × {meta.height}</Mono></p>
                  <p><strong className="text-muted-foreground">Description:</strong> {meta.studyDescription}</p>
                  <p><strong className="text-muted-foreground">Patient ID:</strong> <Mono>{meta.patientRef}</Mono></p>
                </>
              ) : (
                <p className="text-muted-foreground">No scan loaded yet.</p>
              )}
            </div>
          </PanelBody>
        </Panel>
      </div>
    </div>
  )
}
