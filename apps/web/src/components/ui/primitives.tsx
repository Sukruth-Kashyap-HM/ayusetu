import * as React from 'react'
import { Tooltip as T, Tabs as Tb, Switch as Sw, Checkbox as Cb } from 'radix-ui'
import { Check } from 'lucide-react'
import { motion } from 'motion/react'
import { cn } from '@/lib/utils'

/* ---------- Tooltip ---------- */
export const TooltipProvider = T.Provider

export function Tooltip({ content, children, side = 'right', disabled }: { content: React.ReactNode; children: React.ReactNode; side?: 'top' | 'right' | 'bottom' | 'left'; disabled?: boolean }) {
  if (disabled) return <>{children}</>
  return (
    <T.Root delayDuration={120}>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content
          side={side}
          sideOffset={10}
          className="glass-strong z-[60] rounded-lg px-2.5 py-1.5 text-xs font-medium text-foreground data-[state=delayed-open]:animate-[rr-fade-in_.15s_ease-out]"
        >
          {content}
        </T.Content>
      </T.Portal>
    </T.Root>
  )
}

/* ---------- Tabs with animated pill ---------- */
export function Tabs({
  value,
  onValueChange,
  items,
  className,
  layoutId = 'tabs-pill',
}: {
  value: string
  onValueChange: (v: string) => void
  items: { value: string; label: React.ReactNode; icon?: React.ReactNode }[]
  className?: string
  layoutId?: string
}) {
  return (
    <Tb.Root value={value} onValueChange={onValueChange}>
      <Tb.List className={cn('inline-flex max-w-full gap-1 overflow-x-auto rounded-full border border-border bg-muted/50 p-1 scrollbar-thin', className)}>
        {items.map((it) => (
          <Tb.Trigger
            key={it.value}
            value={it.value}
            className="relative flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium text-muted-foreground transition-colors data-[state=active]:text-foreground [&_svg]:size-3.5"
          >
            {value === it.value && (
              <motion.span layoutId={layoutId} className="absolute inset-0 rounded-full bg-card-solid shadow-sm ring-1 ring-border" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />
            )}
            <span className="relative flex items-center gap-1.5">
              {it.icon}
              {it.label}
            </span>
          </Tb.Trigger>
        ))}
      </Tb.List>
    </Tb.Root>
  )
}

/* ---------- Switch ---------- */
export function Switch({ className, ...props }: React.ComponentProps<typeof Sw.Root>) {
  return (
    <Sw.Root
      className={cn(
        'peer inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border border-border-strong bg-muted transition-colors data-[state=checked]:border-primary/60 data-[state=checked]:bg-primary disabled:opacity-50',
        className,
      )}
      {...props}
    >
      <Sw.Thumb className="block size-[18px] translate-x-[3px] rounded-full bg-white shadow-md transition-transform duration-300 ease-[var(--ease-spring)] data-[state=checked]:translate-x-[22px]" />
    </Sw.Root>
  )
}

/* ---------- Checkbox ---------- */
export function Checkbox({ className, ...props }: React.ComponentProps<typeof Cb.Root>) {
  return (
    <Cb.Root
      className={cn(
        'grid size-[18px] shrink-0 place-items-center rounded-[6px] border border-border-strong bg-background/40 transition-colors data-[state=checked]:border-primary data-[state=checked]:bg-primary aria-[invalid=true]:border-danger',
        className,
      )}
      {...props}
    >
      <Cb.Indicator>
        <Check className="size-3 text-primary-foreground" strokeWidth={3} />
      </Cb.Indicator>
    </Cb.Root>
  )
}
