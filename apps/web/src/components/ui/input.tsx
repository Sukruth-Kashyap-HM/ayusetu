import * as React from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className, type = 'text', ...props }, ref) => (
  <input
    ref={ref}
    type={type}
    className={cn(
      'flex h-11 w-full rounded-xl border border-input bg-[color-mix(in_oklab,var(--background)_55%,transparent)] px-3.5 text-sm text-foreground shadow-[inset_0_1px_0_var(--glass-highlight)] transition-[border-color,box-shadow,background-color] duration-200 placeholder:text-muted-foreground/70',
      'focus-visible:border-primary/70 focus-visible:bg-[color-mix(in_oklab,var(--background)_75%,transparent)] focus-visible:shadow-[0_0_0_4px_color-mix(in_oklab,var(--rr-aurora)_18%,transparent)] focus-visible:outline-none',
      'aria-[invalid=true]:border-danger/70 aria-[invalid=true]:shadow-[0_0_0_4px_color-mix(in_oklab,var(--rr-error)_14%,transparent)]',
      'disabled:cursor-not-allowed disabled:opacity-60 file:mr-3 file:border-0 file:bg-transparent file:text-sm file:font-medium',
      className,
    )}
    {...props}
  />
))
Input.displayName = 'Input'

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      'flex min-h-24 w-full rounded-xl border border-input bg-[color-mix(in_oklab,var(--background)_55%,transparent)] px-3.5 py-3 text-sm text-foreground placeholder:text-muted-foreground/70 transition-[border-color,box-shadow] focus-visible:border-primary/70 focus-visible:shadow-[0_0_0_4px_color-mix(in_oklab,var(--rr-aurora)_18%,transparent)] focus-visible:outline-none',
      className,
    )}
    {...props}
  />
))
Textarea.displayName = 'Textarea'

export const Label = ({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) => (
  <label className={cn('text-[13px] font-medium text-foreground/90', className)} {...props} />
)

export const NativeSelect = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(({ className, children, ...props }, ref) => {
  const isAutoWidth = Boolean(className?.includes('w-auto'))
  return (
    <div className={cn('relative inline-flex items-center', isAutoWidth ? 'w-auto' : 'w-full')}>
      <select
        ref={ref}
        className={cn(
          'rr-select h-10 w-full rounded-xl border border-input bg-[color-mix(in_oklab,var(--background)_55%,transparent)] px-3.5 py-1.5 pr-9 text-sm leading-tight text-foreground focus-visible:border-primary/70 focus-visible:outline-none',
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 size-4 text-muted-foreground" aria-hidden />
    </div>
  )
})
NativeSelect.displayName = 'NativeSelect'

export function FieldError({ id, message }: { id?: string; message?: string }) {
  if (!message) return null
  return (
    <p id={id} role="alert" className="text-xs font-medium text-danger">
      {message}
    </p>
  )
}
