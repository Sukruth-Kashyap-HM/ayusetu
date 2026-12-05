import * as React from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, ArrowLeft, ArrowRight, Check, FlaskConical, MailCheck, ShieldCheck } from 'lucide-react'
import { AuthShell } from './AuthShell'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useCountdown } from '@/hooks/use-media'
import { api } from '@/services/api/endpoints'
import { describeError } from '@/services/api/client'
import { env, isApiConfigured, isFirebaseConfigured } from '@/lib/env'
import { springSnappy, springSmooth } from '@/animations/presets'
import { cn } from '@/lib/utils'

type ChallengeMode = 'email' | 'mfa' | 'recovery' | 'device'

const MODE_COPY: Record<ChallengeMode, { title: string; subtitle: string; detail: string }> = {
  email: {
    title: 'Verify your email',
    subtitle: 'Enter the verification code issued by your authentication provider.',
    detail: 'Email verification is required before sharing records or receiving clinical notifications.',
  },
  mfa: {
    title: 'Multi-factor challenge',
    subtitle: 'Enter the 6-digit authenticator code for privileged access.',
    detail: 'Clinician and facility operator actions require MFA when enabled.',
  },
  recovery: {
    title: 'Password recovery check',
    subtitle: 'Enter the recovery code sent to your registered address.',
    detail: 'Confirm ownership before resetting your sign-in credentials.',
  },
  device: {
    title: 'New-device verification',
    subtitle: 'Confirm this browser session with your verification code.',
    detail: 'Unrecognised browsers require explicit confirmation before accessing local keys.',
  },
}

export function VerifyOtpPage() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const rawMode = params.get('mode')
  const mode: ChallengeMode = rawMode === 'mfa' || rawMode === 'recovery' || rawMode === 'device' ? rawMode : 'email'
  const cellCount = Math.min(8, Math.max(4, Number(params.get('digits')) || 6))

  const [digits, setDigits] = React.useState<string[]>(() => Array(cellCount).fill(''))
  const [phase, setPhase] = React.useState<'input' | 'verifying' | 'converging' | 'check' | 'verified'>('input')
  const [error, setError] = React.useState<string | null>(null)
  const [resendSeed, setResendSeed] = React.useState(0)
  const countdown = useCountdown(30, resendSeed)
  const inputsRef = React.useRef<(HTMLInputElement | null)[]>([])

  React.useEffect(() => {
    setDigits(Array(cellCount).fill(''))
    setPhase('input')
    setError(null)
  }, [cellCount, mode])

  const code = digits.join('')
  const complete = digits.every((d) => /^\d$/.test(d))

  const handleChange = (idx: number, val: string) => {
    const clean = val.replace(/\D/g, '')
    setError(null)
    if (!clean) {
      setDigits((prev) => prev.map((d, i) => (i === idx ? '' : d)))
      return
    }
    if (clean.length > 1) {
      // Distributed paste
      const next = [...digits]
      for (let k = 0; k < clean.length && idx + k < cellCount; k++) {
        next[idx + k] = clean[k]!
      }
      setDigits(next)
      const focusIdx = Math.min(cellCount - 1, idx + clean.length)
      inputsRef.current[focusIdx]?.focus()
      return
    }
    setDigits((prev) => prev.map((d, i) => (i === idx ? clean : d)))
    if (idx < cellCount - 1) {
      inputsRef.current[idx + 1]?.focus()
    }
  }

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[idx] && idx > 0) {
      inputsRef.current[idx - 1]?.focus()
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      inputsRef.current[idx - 1]?.focus()
    } else if (e.key === 'ArrowRight' && idx < cellCount - 1) {
      inputsRef.current[idx + 1]?.focus()
    }
  }

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, cellCount)
    if (!pasted) return
    e.preventDefault()
    const next = Array(cellCount)
      .fill('')
      .map((_, i) => pasted[i] ?? '')
    setDigits(next)
    setError(null)
    inputsRef.current[Math.min(cellCount - 1, pasted.length - 1)]?.focus()
  }

  const submitGenuine = async () => {
    if (!complete) {
      setError(`Enter all ${cellCount} digits from your verification message.`)
      return
    }
    if (isApiConfigured) {
      try {
        setPhase('verifying')
        await api.auth.verifyOtp({ email: params.get('email') ?? '', purpose: mode === 'email' ? 'email_verification' : mode, code })
        setPhase('check')
        setTimeout(() => setPhase('verified'), 500)
      } catch (err) {
        setPhase('input')
        setError(describeError(err))
      }
      return
    }
    setError(
      isFirebaseConfigured
        ? 'Server-side OTP verification endpoint (/api/v1/auth/otp/verify) is not connected yet.'
        : 'Authentication provider is not configured in this environment. No OTP can be verified.',
    )
  }

  /** Explicit demo-only preview of the Glassy OTP V15 animation sequence. */
  const previewDemoAnimation = () => {
    if (!env.demoMode) return
    setError(null)
    setDigits(Array.from({ length: cellCount }, (_, i) => String((i * 2 + 2) % 10)))
    setPhase('verifying')
    setTimeout(() => setPhase('converging'), 650)
    setTimeout(() => setPhase('check'), 1350)
    setTimeout(() => setPhase('verified'), 2050)
  }

  const copy = MODE_COPY[mode]

  return (
    <AuthShell>
      <motion.div layout transition={springSmooth} className="glass-strong glow-border w-full rounded-[1.75rem] p-6 text-pearl sm:p-8">
        {/* Challenge type tabs */}
        <div className="mb-5 flex flex-wrap gap-1.5">
          {(['email', 'mfa', 'recovery', 'device'] as ChallengeMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setParams({ mode: m, digits: String(cellCount) })}
              className={cn(
                'rounded-full px-3 py-1 text-[11px] font-medium capitalize transition',
                mode === m ? 'bg-aurora/20 text-aurora ring-1 ring-aurora/40' : 'bg-white/5 text-silver hover:text-pearl',
              )}
            >
              {m === 'mfa' ? 'MFA' : m}
            </button>
          ))}
        </div>

        <AnimatePresence mode="wait">
          {phase === 'verified' ? (
            <motion.div
              key="verified-state"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={springSmooth}
              className="space-y-5 text-center"
            >
              <div className="mx-auto grid size-16 place-items-center rounded-full bg-success/20 text-success ring-1 ring-success/40 shadow-[0_0_40px_rgba(34,197,94,0.35)]">
                <Check className="size-8" strokeWidth={2.8} />
              </div>
              <div>
                <Badge tone="demo" className="mb-2">Animation preview</Badge>
                <h1 className="font-display text-2xl font-semibold">You’re verified</h1>
                <p className="mt-1 text-xs text-silver">Demo animation complete. Real verification requires the backend challenge service.</p>
              </div>
              <div className="space-y-2 text-left text-xs">
                <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5">
                  <span className="inline-flex items-center gap-2 text-pearl">
                    <MailCheck className="size-4 text-success" aria-hidden /> Challenge confirmed (demo preview)
                  </span>
                  <Check className="size-4 text-success" aria-hidden />
                </div>
                <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5">
                  <span className="inline-flex items-center gap-2 text-pearl">
                    <ShieldCheck className="size-4 text-success" aria-hidden /> Session step verified (demo preview)
                  </span>
                  <Check className="size-4 text-success" aria-hidden />
                </div>
              </div>
              <div className="flex gap-2">
                <Button className="flex-1" onClick={() => navigate('/auth/login')}>
                  Continue <ArrowRight />
                </Button>
                <Button variant="outline" className="border-white/15 text-pearl" onClick={() => setPhase('input')}>
                  Replay
                </Button>
              </div>
            </motion.div>
          ) : (
            <motion.div key="challenge-state" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <div className="mb-6 text-center">
                <div className="mx-auto mb-3 grid size-12 place-items-center rounded-2xl border border-white/15 bg-white/5 text-aurora">
                  <MailCheck className="size-5" aria-hidden />
                </div>
                <h1 className="font-display text-2xl font-semibold">{copy.title}</h1>
                <p className="mt-1 text-xs text-silver">{copy.subtitle}</p>
              </div>

              {/* Glassy OTP V15 animated cell grid */}
              {phase === 'check' ? (
                <motion.div
                  initial={{ scale: 0.5, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={springSnappy}
                  className="my-8 flex justify-center"
                >
                  <div className="grid size-16 place-items-center rounded-2xl bg-success text-white shadow-[0_0_40px_rgba(34,197,94,0.45)]">
                    <Check className="size-8" strokeWidth={3} />
                  </div>
                </motion.div>
              ) : (
                <div className="relative my-6">
                  {phase === 'converging' && (
                    <svg viewBox="0 0 120 80" className="pointer-events-none absolute inset-0 m-auto h-24 w-36 text-aurora" aria-hidden>
                      <motion.line
                        x1="20"
                        y1="15"
                        x2="100"
                        y2="65"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        initial={{ pathLength: 0 }}
                        animate={{ pathLength: 1 }}
                        transition={{ duration: 0.45 }}
                      />
                      <motion.line
                        x1="100"
                        y1="15"
                        x2="20"
                        y2="65"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        initial={{ pathLength: 0 }}
                        animate={{ pathLength: 1 }}
                        transition={{ duration: 0.45 }}
                      />
                    </svg>
                  )}

                  <div
                    className={cn(
                      'mx-auto grid gap-2.5 transition-all duration-500',
                      phase === 'converging'
                        ? 'max-w-[140px] grid-cols-2 scale-90'
                        : cellCount <= 4
                          ? 'max-w-[240px] grid-cols-4'
                          : cellCount <= 6
                            ? 'max-w-[330px] grid-cols-6'
                            : 'max-w-[380px] grid-cols-8',
                    )}
                  >
                    {digits.map((d, idx) => (
                      <motion.div key={idx} layout transition={springSnappy}>
                        <input
                          ref={(el) => {
                            inputsRef.current[idx] = el
                          }}
                          type="text"
                          inputMode="numeric"
                          autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                          aria-label={`Verification digit ${idx + 1} of ${cellCount}`}
                          maxLength={cellCount}
                          value={d}
                          disabled={phase !== 'input'}
                          onChange={(e) => handleChange(idx, e.target.value)}
                          onKeyDown={(e) => handleKeyDown(idx, e)}
                          onPaste={handlePaste}
                          className={cn(
                            'h-12 w-full rounded-xl border text-center font-mono text-lg font-semibold transition focus:outline-none',
                            phase === 'converging'
                              ? 'border-success/60 bg-success/15 text-success'
                              : d
                                ? 'border-aurora/60 bg-white/10 text-pearl shadow-[0_0_0_3px_rgba(55,216,197,0.12)]'
                                : 'border-white/15 bg-white/[0.04] text-pearl focus:border-aurora focus:shadow-[0_0_0_4px_rgba(55,216,197,0.18)]',
                          )}
                        />
                      </motion.div>
                    ))}
                  </div>
                </div>
              )}

              <div aria-live="polite" className="min-h-6">
                {error && (
                  <p role="alert" className="mb-3 flex items-start gap-2 rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-red-200">
                    <AlertCircle className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />
                    <span>{error}</span>
                  </p>
                )}
              </div>

              <Button
                type="button"
                size="lg"
                className="w-full"
                loading={phase === 'verifying' || phase === 'converging'}
                disabled={phase !== 'input' || code.length < cellCount}
                onClick={submitGenuine}
              >
                {phase === 'verifying' ? 'Verifying…' : 'Verify code'}
              </Button>

              <div className="mt-4 flex items-center justify-between text-xs text-silver">
                <button
                  type="button"
                  disabled={countdown > 0}
                  onClick={() => setResendSeed((s) => s + 1)}
                  className="text-aurora disabled:text-silver/50"
                >
                  {countdown > 0 ? `Resend in ${countdown}s` : 'Resend code'}
                </button>
                <Link to="/auth/login" className="inline-flex items-center gap-1 hover:text-pearl">
                  <ArrowLeft className="size-3.5" aria-hidden /> Back to sign in
                </Link>
              </div>

              {env.demoMode && (
                <div className="mt-5 rounded-xl border border-amber-400/25 bg-amber-400/[0.06] p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-amber-300">
                      <FlaskConical className="size-3.5" aria-hidden /> UI animation preview
                    </span>
                    <Button type="button" size="sm" variant="secondary" onClick={previewDemoAnimation}>
                      Preview OTP animation
                    </Button>
                  </div>
                  <p className="mt-1.5 text-[11px] text-silver">{copy.detail}</p>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </AuthShell>
  )
}
