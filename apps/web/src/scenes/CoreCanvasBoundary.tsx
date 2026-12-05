import * as React from 'react'
import { StaticCoreFallback } from './StaticCoreFallback'
import { detectWebGL, useIsMobile, usePrefersReducedMotion } from '@/hooks/use-media'

const LazyMedicalCore = React.lazy(() => import('./MedicalCoreScene'))

class SceneErrorBoundary extends React.Component<{ children: React.ReactNode; fallback: React.ReactNode }, { hasError: boolean }> {
  override state = { hasError: false }
  static getDerivedStateFromError() {
    return { hasError: true }
  }
  override render() {
    if (this.state.hasError) return this.props.fallback
    return this.props.children
  }
}

export function CoreCanvasBoundary({ progressRef, isDark }: { progressRef: React.MutableRefObject<number>; isDark: boolean }) {
  const isMobile = useIsMobile()
  const reducedMotion = usePrefersReducedMotion()
  const [webglOk, setWebglOk] = React.useState(() => detectWebGL())

  const fallback = <StaticCoreFallback className="h-full w-full" />

  if (reducedMotion || !webglOk) {
    return fallback
  }

  return (
    <SceneErrorBoundary fallback={fallback}>
      <React.Suspense fallback={fallback}>
        <LazyMedicalCore progressRef={progressRef} isMobile={isMobile} isDark={isDark} onContextLost={() => setWebglOk(false)} />
      </React.Suspense>
    </SceneErrorBoundary>
  )
}
