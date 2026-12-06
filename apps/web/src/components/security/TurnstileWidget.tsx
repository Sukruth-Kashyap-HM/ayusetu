import * as React from 'react'
import { ShieldCheck } from 'lucide-react'
import { env, isTurnstileConfigured } from '@/lib/env'

interface TurnstileApi {
  render: (
    container: HTMLElement,
    opts: {
      sitekey: string
      action?: string
      theme?: 'light' | 'dark' | 'auto'
      callback?: (token: string) => void
      'expired-callback'?: () => void
      'error-callback'?: () => void
    },
  ) => string
  reset: (widgetId?: string) => void
  remove: (widgetId: string) => void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

const SCRIPT_ID = 'cf-turnstile-script'

function ensureTurnstileScript(onReady: () => void) {
  if (window.turnstile) {
    onReady()
    return
  }
  const existing = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null
  if (existing) {
    existing.addEventListener('load', onReady, { once: true })
    return
  }
  const s = document.createElement('script')
  s.id = SCRIPT_ID
  s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
  s.async = true
  s.defer = true
  s.addEventListener('load', onReady, { once: true })
  document.head.appendChild(s)
}

export function TurnstileWidget({
  action,
  onToken,
  resetKey = 0,
}: {
  action: 'login' | 'signup'
  onToken: (token: string | null) => void
  resetKey?: number
}) {
  const containerRef = React.useRef<HTMLDivElement>(null)
  const widgetIdRef = React.useRef<string | null>(null)
  const onTokenRef = React.useRef(onToken)
  onTokenRef.current = onToken

  React.useEffect(() => {
    if (!isTurnstileConfigured) return
    let mounted = true

    const renderWidget = () => {
      if (!mounted || !containerRef.current || !window.turnstile) return
      if (widgetIdRef.current) {
        try {
          window.turnstile.remove(widgetIdRef.current)
        } catch {
          /* ignore cleanup */
        }
        widgetIdRef.current = null
      }
      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: env.turnstileSiteKey,
        action,
        theme: 'dark',
        callback: (tok) => onTokenRef.current(tok),
        'expired-callback': () => onTokenRef.current(null),
        'error-callback': () => onTokenRef.current(null),
      })
    }

    ensureTurnstileScript(renderWidget)

    return () => {
      mounted = false
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current)
        } catch {
          /* ignore */
        }
        widgetIdRef.current = null
      }
    }
  }, [action])

  React.useEffect(() => {
    if (resetKey > 0 && widgetIdRef.current && window.turnstile) {
      onTokenRef.current(null)
      try {
        window.turnstile.reset(widgetIdRef.current)
      } catch {
        /* ignore */
      }
    }
  }, [resetKey])

  if (!isTurnstileConfigured) return null

  return (
    <div data-no-translate className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
      <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-[#D6E7F2]">
        <ShieldCheck className="size-3.5 text-emerald-400" aria-hidden />
        Cloudflare Human Verification (Bot Protection)
      </p>
      <div ref={containerRef} className="min-h-[65px] overflow-x-auto" />
    </div>
  )
}
