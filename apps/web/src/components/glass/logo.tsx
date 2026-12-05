import { cn } from '@/lib/utils'

/** Original RAD-RELAY mark: orbit + relay pulse inside a core. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" fill="none" className={cn('size-8', className)} aria-hidden>
      <defs>
        <radialGradient id="rr-core" cx="50%" cy="45%" r="55%">
          <stop offset="0%" stopColor="#37D8C5" stopOpacity=".55" />
          <stop offset="100%" stopColor="#37D8C5" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="20" cy="20" r="13" fill="url(#rr-core)" />
      <circle cx="20" cy="20" r="11" stroke="#37D8C5" strokeOpacity=".55" strokeWidth="1.6" />
      <ellipse cx="20" cy="20" rx="17" ry="6.5" stroke="#398CFF" strokeWidth="1.4" transform="rotate(-28 20 20)" strokeOpacity=".85" />
      <path d="M9.5 20.5h5l2.6-5.6 3.9 11 2.7-5.4h6.8" stroke="#37D8C5" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="33.4" cy="13.2" r="1.6" fill="#398CFF" />
    </svg>
  )
}

export function Logo({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark />
      {!compact && (
        <span className="font-display text-[15px] font-semibold tracking-[0.08em]">
          RAD<span className="text-primary">·</span>RELAY
        </span>
      )}
    </span>
  )
}
