import { cn } from '@/lib/utils'

/** Lightweight vector fallback when WebGL is unavailable or reduced motion is preferred. */
export function StaticCoreFallback({ className }: { className?: string }) {
  return (
    <div className={cn('relative flex items-center justify-center overflow-hidden', className)} aria-hidden>
      <div className="pointer-events-none absolute size-[420px] rounded-full bg-[radial-gradient(circle,color-mix(in_oklab,var(--rr-aurora)_26%,transparent)_0%,color-mix(in_oklab,var(--rr-electric)_10%,transparent)_45%,transparent_72%)] blur-2xl" />
      <svg viewBox="0 0 360 360" fill="none" className="relative z-10 size-[min(78vw,400px)] opacity-90">
        <defs>
          <radialGradient id="static-core-glow" cx="50%" cy="46%" r="50%">
            <stop offset="0%" stopColor="#37D8C5" stopOpacity="0.65" />
            <stop offset="55%" stopColor="#398CFF" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#07161C" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="180" cy="180" r="145" stroke="currentColor" strokeOpacity="0.08" strokeDasharray="3 6" />
        <circle cx="180" cy="180" r="108" stroke="#37D8C5" strokeOpacity="0.32" strokeWidth="1.2" />
        <circle cx="180" cy="180" r="78" fill="url(#static-core-glow)" />
        <ellipse cx="180" cy="180" rx="140" ry="48" transform="rotate(-24 180 180)" stroke="#37D8C5" strokeOpacity="0.55" strokeWidth="1.4" />
        <ellipse cx="180" cy="180" rx="140" ry="48" transform="rotate(32 180 180)" stroke="#398CFF" strokeOpacity="0.5" strokeWidth="1.2" />
        <path
          d="M72 182h52l14-34 18 68 18-52 14 18h100"
          stroke="#37D8C5"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="72" cy="182" r="4" fill="#37D8C5" />
        <circle cx="288" cy="182" r="4" fill="#398CFF" />
        <circle cx="295" cy="118" r="3.5" fill="#37D8C5" />
        <circle cx="96" cy="242" r="3.5" fill="#398CFF" />
      </svg>
    </div>
  )
}
