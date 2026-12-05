import * as React from 'react'
import { Slot } from 'radix-ui'
import { cva, type VariantProps } from 'class-variance-authority'
import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

export const buttonVariants = cva(
  'group relative inline-flex select-none items-center justify-center gap-2 overflow-hidden whitespace-nowrap rounded-full font-medium transition-[background-color,box-shadow,transform,color,border-color] duration-250 ease-out hover:-translate-y-[1px] active:translate-y-0 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:transition-transform [&_svg]:duration-200 group-hover:[&_svg]:translate-x-0.5',
  {
    variants: {
      variant: {
        primary:
          'bg-primary text-primary-foreground shadow-[0_12px_28px_-10px_color-mix(in_oklab,var(--rr-aurora)_65%,transparent)] hover:shadow-[0_16px_36px_-8px_color-mix(in_oklab,var(--rr-aurora)_78%,transparent)] hover:brightness-105',
        secondary: 'glass text-foreground hover:bg-accent/55 hover:border-border-strong',
        outline: 'border border-border-strong bg-transparent text-foreground hover:border-primary/60 hover:bg-primary/5',
        ghost: 'text-foreground hover:bg-muted',
        danger: 'bg-danger text-white hover:brightness-110',
        link: 'h-auto rounded-none p-0 text-primary underline-offset-4 hover:underline',
      },
      size: {
        sm: 'h-8 px-3.5 text-[13px]',
        md: 'h-10 px-5 text-sm',
        lg: 'h-12 px-7 text-[15px]',
        icon: 'size-10',
        'icon-sm': 'size-8',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
)

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean
  loading?: boolean
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, asChild, loading, children, disabled, ...props }, ref) => {
  const Comp = asChild ? Slot.Root : 'button'
  return (
    <Comp ref={ref} className={cn(buttonVariants({ variant, size }), className)} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
      {asChild ? (
        children
      ) : (
        <>
          {loading && <Loader2 className="animate-spin" aria-hidden />}
          {children}
        </>
      )}
    </Comp>
  )
})
Button.displayName = 'Button'
