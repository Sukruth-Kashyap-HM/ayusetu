import * as React from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { usePrefersReducedMotion } from '@/hooks/use-media'
import { cn } from '@/lib/utils'

gsap.registerPlugin(ScrollTrigger)

export type SequenceSlug = 'living-heart' | 'lungs-airflow' | 'anatomical-tree' | 'heart-blood'

interface SequenceManifest {
  slug: SequenceSlug
  title: string
  frameCount: number
  width: number
  height: number
  poster: string
  frames: string[]
}

interface Props {
  slug: SequenceSlug
  /** Optional ref of the outer scroll section; when omitted, scrubs over the canvas container itself. */
  triggerRef?: React.RefObject<HTMLElement | null>
  className?: string
  /** Optional fallback frame index when reduced motion or low bandwidth is active. */
  staticFrameIndex?: number
  /** Show subtle illustrative caption below/corner. */
  caption?: string
  objectFit?: 'contain' | 'cover'
}

/**
 * Reusable scroll-driven anatomical sequence renderer.
 * - Loads manifest.json on demand
 * - Uses adaptive sliding-window frame preloading (keeps ~14 nearby frames cached, never loads all 4 archives at once)
 * - Scrubs smoothly via GSAP ScrollTrigger + requestAnimationFrame
 * - Falls back cleanly to static WebP poster when reduced motion or slow connection is detected
 */
export function AnatomicalFrameSequence({
  slug,
  triggerRef,
  className,
  staticFrameIndex = 0,
  caption = 'Illustrative anatomical visualisation — not live patient data',
  objectFit = 'contain',
}: Props) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null)
  const wrapperRef = React.useRef<HTMLDivElement>(null)
  const reducedMotion = usePrefersReducedMotion()

  const [manifest, setManifest] = React.useState<SequenceManifest | null>(null)
  const [errored, setErrored] = React.useState(false)
  const [isLowBandwidth] = React.useState(() => {
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection
    return Boolean(conn?.saveData || conn?.effectiveType === 'slow-2g' || conn?.effectiveType === '2g')
  })

  const cacheRef = React.useRef<Map<number, HTMLImageElement>>(new Map())
  const targetIdxRef = React.useRef(staticFrameIndex)
  const drawnIdxRef = React.useRef(-1)

  React.useEffect(() => {
    let active = true
    cacheRef.current.clear()
    drawnIdxRef.current = -1
    fetch(`/frames/${slug}/manifest.json`)
      .then((r) => {
        if (!r.ok) throw new Error('Manifest unavailable')
        return r.json() as Promise<SequenceManifest>
      })
      .then((m) => {
        if (active) setManifest(m)
      })
      .catch(() => {
        if (active) setErrored(true)
      })
    return () => {
      active = false
      cacheRef.current.clear()
    }
  }, [slug])

  const drawImageToCanvas = React.useCallback(
    (img: HTMLImageElement) => {
      const canvas = canvasRef.current
      if (!canvas || !img.complete || img.naturalWidth === 0) return
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      const cw = canvas.width
      const ch = canvas.height
      ctx.clearRect(0, 0, cw, ch)
      const iw = img.naturalWidth
      const ih = img.naturalHeight
      const scale = objectFit === 'cover' ? Math.max(cw / iw, ch / ih) : Math.min(cw / iw, ch / ih)
      const dw = iw * scale
      const dh = ih * scale
      const dx = (cw - dw) / 2
      const dy = (ch - dh) / 2
      ctx.drawImage(img, dx, dy, dw, dh)
    },
    [objectFit],
  )

  const preloadWindow = React.useCallback((m: SequenceManifest, centerIdx: number) => {
    const cache = cacheRef.current
    const start = Math.max(0, centerIdx - 4)
    const end = Math.min(m.frameCount - 1, centerIdx + 8)
    for (let i = start; i <= end; i++) {
      if (!cache.has(i)) {
        const img = new Image()
        img.decoding = 'async'
        img.src = m.frames[i]!
        img.onload = () => {
          if (i === targetIdxRef.current && drawnIdxRef.current !== i) {
            drawnIdxRef.current = i
            drawImageToCanvas(img)
          }
        }
        cache.set(i, img)
      }
    }
    // Evict far frames to keep browser memory bounded
    if (cache.size > 24) {
      for (const k of cache.keys()) {
        if (Math.abs(k - centerIdx) > 12) {
          cache.delete(k)
        }
      }
    }
  }, [drawImageToCanvas])

  // Draw initial frame & attach GSAP ScrollTrigger scrub
  React.useEffect(() => {
    if (!manifest || reducedMotion || isLowBandwidth) return
    preloadWindow(manifest, staticFrameIndex)

    let rafId = 0
    const renderLoop = () => {
      const idx = targetIdxRef.current
      if (idx !== drawnIdxRef.current) {
        const img = cacheRef.current.get(idx)
        if (img && img.complete && img.naturalWidth > 0) {
          drawnIdxRef.current = idx
          drawImageToCanvas(img)
        }
      }
      rafId = requestAnimationFrame(renderLoop)
    }
    rafId = requestAnimationFrame(renderLoop)

    const trigEl = triggerRef?.current ?? wrapperRef.current
    const st = trigEl
      ? ScrollTrigger.create({
          trigger: trigEl,
          start: 'top bottom',
          end: 'bottom top',
          scrub: true,
          onUpdate: (self) => {
            const next = Math.min(manifest.frameCount - 1, Math.max(0, Math.round(self.progress * (manifest.frameCount - 1))))
            if (next !== targetIdxRef.current) {
              targetIdxRef.current = next
              preloadWindow(manifest, next)
            }
          },
        })
      : null

    return () => {
      cancelAnimationFrame(rafId)
      st?.kill()
    }
  }, [manifest, reducedMotion, isLowBandwidth, staticFrameIndex, triggerRef, preloadWindow, drawImageToCanvas])

  const posterSrc = `/frames/${slug}/poster.webp`

  return (
    <div ref={wrapperRef} className={cn('relative overflow-hidden', className)}>
      {reducedMotion || isLowBandwidth || errored ? (
        <img
          src={posterSrc}
          alt={manifest?.title ?? 'Anatomical illustration'}
          loading="lazy"
          className={cn('h-full w-full', objectFit === 'cover' ? 'object-cover' : 'object-contain')}
        />
      ) : (
        <canvas
          ref={canvasRef}
          width={manifest?.width ?? 1280}
          height={manifest?.height ?? 720}
          aria-label={manifest?.title ?? 'Interactive anatomical scroll sequence'}
          className="h-full w-full"
        />
      )}
      {caption && (
        <span className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-background/75 px-3 py-1 font-mono text-[10px] text-muted-foreground backdrop-blur-md">
          {caption}
        </span>
      )}
    </div>
  )
}
