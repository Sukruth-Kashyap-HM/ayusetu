import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

export const badgeVariants = cva('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide [&_svg]:size-3', {
  variants: {
    tone: {
      neutral: 'border-border-strong bg-muted/60 text-muted-foreground',
      primary: 'border-primary/30 bg-primary/10 text-primary',
      info: 'border-secondary/30 bg-secondary/10 text-secondary',
      success: 'border-success/30 bg-success/10 text-success',
      warning: 'border-warning/30 bg-warning/10 text-warning',
      danger: 'border-danger/30 bg-danger/10 text-danger',
      demo: 'border-warning/40 bg-warning/10 font-mono uppercase tracking-[0.12em] text-warning',
    },
  },
  defaultVariants: { tone: 'neutral' },
})

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, tone, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />
}
