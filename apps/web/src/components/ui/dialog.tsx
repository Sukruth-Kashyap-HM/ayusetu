import * as React from 'react'
import { Dialog as D } from 'radix-ui'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

export const Dialog = D.Root
export const DialogTrigger = D.Trigger
export const DialogClose = D.Close

export function DialogContent({
  className,
  children,
  title,
  description,
  side = 'center',
  hideClose,
  ...props
}: React.ComponentProps<typeof D.Content> & { title: string; description?: string; side?: 'center' | 'bottom' | 'right'; hideClose?: boolean }) {
  const pos = {
    center:
      'left-1/2 top-1/2 w-[min(92vw,32rem)] -translate-x-1/2 -translate-y-1/2 rounded-3xl data-[state=open]:animate-[rr-dialog-in_.28s_var(--ease-out-expo)] data-[state=closed]:animate-[rr-dialog-out_.18s_ease-in]',
    bottom:
      'inset-x-0 bottom-0 max-h-[88dvh] rounded-t-[1.75rem] pb-[calc(1.25rem+env(safe-area-inset-bottom))] data-[state=open]:animate-[rr-sheet-in_.34s_var(--ease-out-expo)] data-[state=closed]:animate-[rr-sheet-out_.2s_ease-in] sm:left-1/2 sm:w-[min(92vw,30rem)] sm:-translate-x-1/2',
    right: 'inset-y-0 right-0 h-full w-[min(94vw,28rem)] rounded-l-3xl data-[state=open]:animate-[rr-right-in_.3s_var(--ease-out-expo)] data-[state=closed]:animate-[rr-right-out_.2s_ease-in]',
  }[side]
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-50 bg-[var(--scrim)] backdrop-blur-sm data-[state=open]:animate-[rr-fade-in_.2s_ease-out] data-[state=closed]:animate-[rr-fade-out_.15s_ease-in]" />
      <D.Content className={cn('glass-strong fixed z-50 flex flex-col overflow-y-auto p-6 focus:outline-none scrollbar-thin', pos, className)} {...props}>
        {side === 'bottom' && <div aria-hidden className="mx-auto -mt-2 mb-4 h-1.5 w-11 rounded-full bg-border-strong" />}
        <div className="mb-4 pr-8">
          <D.Title className="font-display text-lg font-semibold tracking-tight">{title}</D.Title>
          {description ? <D.Description className="mt-1 text-sm text-muted-foreground">{description}</D.Description> : <D.Description className="sr-only">{title}</D.Description>}
        </div>
        {children}
        {!hideClose && (
          <D.Close className="absolute right-4 top-4 grid size-9 place-items-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground" aria-label="Close">
            <X className="size-4" />
          </D.Close>
        )}
      </D.Content>
    </D.Portal>
  )
}
