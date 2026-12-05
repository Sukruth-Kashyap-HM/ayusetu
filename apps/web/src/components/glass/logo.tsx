import { cn } from '@/lib/utils'

/**
 * Original AYUSETHU geometric mark:
 * Architectural bridge arch + subtle heartbeat pulse + Polar/Glacier/Racing Red.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 44 44" fill="none" className={cn('size-9', className)} aria-hidden>
      <rect width="44" height="44" rx="13" className="fill-[#0B172A] dark:fill-[#0F1F38]" />
      <path d="M8 29c4.8-7.6 9.4-11 14-11s9.2 3.4 14 11" stroke="#D6E7F2" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M10.5 31.5h23" stroke="#D6E7F2" strokeOpacity="0.4" strokeWidth="1.5" strokeLinecap="round" />
      <path
        d="M9 22.5h7.2l2.4-6 3.5 11 2.7-7.2 2.1 2.2H35"
        stroke="#E4002B"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function Logo({ className, compact, tagline }: { className?: string; compact?: boolean; tagline?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark />
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="font-display text-[15px] font-semibold tracking-[0.12em]">
            AYU<span className="text-primary">SETHU</span>
          </span>
          {tagline && <span className="mt-0.5 hidden text-[10px] tracking-wide text-muted-foreground sm:block">Bridging Lives. Connecting Care.</span>}
        </span>
      )}
    </span>
  )
}
