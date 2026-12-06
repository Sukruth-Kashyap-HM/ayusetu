import * as React from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { AnimatePresence, motion } from 'motion/react'
import { SignIn, SignUp, useAuth, useUser } from '@clerk/react'
import { AlertCircle, ArrowRight, CheckCircle2, Eye, EyeOff, FlaskConical, KeyRound, Lock, Mail, ShieldAlert, Sparkles, UserRound } from 'lucide-react'
import { AuthShell } from './AuthShell'
import { Button } from '@/components/ui/button'
import { Input, Label, FieldError, NativeSelect } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/primitives'
import { Badge } from '@/components/ui/badge'
import { LogoMark } from '@/components/glass/logo'
import { isApiConfigured, isClerkConfigured, isFirebaseConfigured, isTurnstileConfigured } from '@/lib/env'
import { TurnstileWidget } from '@/components/security/TurnstileWidget'
import { signInWithEmail, signInWithGoogle, signUpWithEmail } from '@/services/auth/firebase'
import { api } from '@/services/api/endpoints'
import { describeError } from '@/services/api/client'
import { useSessionStore } from '@/stores/session'
import { demoUser } from '@/mocks/fixtures'
import { springSmooth } from '@/animations/presets'
import type { Role } from '@/types/domain'

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address.'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
  rememberMe: z.boolean().optional(),
})

const signupSchema = z
  .object({
    fullName: z.string().min(2, 'Enter your full name.'),
    email: z.string().email('Enter a valid email address.'),
    password: z.string().min(8, 'Use at least 8 characters.'),
    confirmPassword: z.string().min(8, 'Confirm your password.'),
    role: z.enum(['patient', 'clinician', 'chw', 'facility_operator']),
    acceptTerms: z.literal(true, { message: 'You must acknowledge the Terms and Conditions.' }),
    acceptPrivacy: z.literal(true, { message: 'You must acknowledge the Privacy Policy.' }),
    aiConsent: z.boolean().optional(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  })

type LoginValues = z.infer<typeof loginSchema>
type SignupValues = z.infer<typeof signupSchema>

function passwordStrength(pw: string): { score: number; label: string } {
  let s = 0
  if (pw.length >= 8) s++
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++
  if (/\d/.test(pw)) s++
  if (/[^A-Za-z0-9]/.test(pw)) s++
  const labels = ['Too short', 'Weak', 'Fair', 'Strong', 'Very strong']
  return { score: s, label: labels[s] ?? 'Too short' }
}

class ClerkBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean }> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false }
  }
  static getDerivedStateFromError() {
    return { hasError: true }
  }
  override render() {
    if (this.state.hasError) {
      return (
        <p className="rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs text-amber-200">
          Clerk UI unavailable without active ClerkProvider — use Email & Password + SMTP OTP below.
        </p>
      )
    }
    return this.props.children
  }
}

function ClerkAuthWidget({ isSignup }: { isSignup: boolean }) {
  const { getToken } = useAuth()
  const { isLoaded, isSignedIn, user: clerkUser } = useUser()
  const setUser = useSessionStore((s) => s.setUser)
  const navigate = useNavigate()
  const [exchanging, setExchanging] = React.useState(false)
  const [errMsg, setErrMsg] = React.useState<string | null>(null)
  const syncedRef = React.useRef<string | null>(null)

  React.useEffect(() => {
    if (!isLoaded || !isSignedIn || !clerkUser?.id || syncedRef.current === clerkUser.id) return
    syncedRef.current = clerkUser.id
    setExchanging(true)
    setErrMsg(null)
    void (async () => {
      try {
        const sessionToken = await getToken().catch(() => null)
        const res = await api.auth.clerkExchange({
          clerk_user_id: clerkUser.id,
          full_name: clerkUser.fullName ?? undefined,
          email: clerkUser.primaryEmailAddress?.emailAddress ?? undefined,
          session_token: sessionToken ?? undefined,
        })
        setUser(res.user, { accessToken: res.accessToken, isDemo: false })
        navigate('/app')
      } catch (err) {
        setErrMsg(describeError(err))
      } finally {
        setExchanging(false)
      }
    })()
  }, [isLoaded, isSignedIn, clerkUser, getToken, setUser, navigate])

  const clerkAppearance = {
    elements: {
      rootBox: 'w-full max-w-full',
      cardBox: 'w-full max-w-full shadow-none',
      card: 'w-full max-w-full px-4 py-5',
    },
  }

  return (
    <div className="w-full space-y-3 overflow-x-hidden">
      {errMsg && (
        <div role="alert" className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-red-200">
          {errMsg}
        </div>
      )}
      {exchanging ? (
        <div className="rounded-xl border border-white/15 bg-white/5 p-6 text-center text-xs text-[#D6E7F2]">
          Verifying Clerk Google / Email OTP session with AYUSETHU database…
        </div>
      ) : isSignup ? (
        <SignUp routing="hash" fallbackRedirectUrl="/auth/signup#clerk-done" forceRedirectUrl="/auth/signup#clerk-done" appearance={clerkAppearance} />
      ) : (
        <SignIn routing="hash" fallbackRedirectUrl="/auth/login#clerk-done" forceRedirectUrl="/auth/login#clerk-done" appearance={clerkAppearance} />
      )}
    </div>
  )
}

function initialAuthMethod(): 'password' | 'clerk' {
  if (typeof window === 'undefined') return 'password'
  const marker = `${window.location.hash}${window.location.search}`.toLowerCase()
  if (marker.includes('sso-callback') || marker.includes('__clerk') || marker.includes('clerk-done') || marker.includes('factor') || marker.includes('verify')) {
    return 'clerk'
  }
  return sessionStorage.getItem('ayusethu.authMethod') === 'clerk' ? 'clerk' : 'password'
}

export function AuthPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const isSignup = location.pathname.includes('/signup')
  const setUser = useSessionStore((s) => s.setUser)

  const [authMethod, setAuthMethod] = React.useState<'password' | 'clerk'>(initialAuthMethod)
  const selectAuthMethod = (m: 'password' | 'clerk') => {
    setAuthMethod(m)
    try {
      sessionStorage.setItem('ayusethu.authMethod', m)
    } catch {
      /* ignore storage restrictions */
    }
  }
  const [showPw, setShowPw] = React.useState(false)
  const [authError, setAuthError] = React.useState<string | null>(null)
  const [morphing, setMorphing] = React.useState(false)
  const [demoLoading, setDemoLoading] = React.useState(false)

  // Inline email OTP state (direct on login / register page — OTP is NEVER displayed on screen)
  const [otpPendingEmail, setOtpPendingEmail] = React.useState<string | null>(null)
  const [otpInput, setOtpInput] = React.useState('')
  const [otpStatusMsg, setOtpStatusMsg] = React.useState<string | null>(null)
  const [otpBusy, setOtpBusy] = React.useState(false)
  const [turnstileToken, setTurnstileToken] = React.useState<string | null>(null)
  const [turnstileResetKey, setTurnstileResetKey] = React.useState(0)

  const loginForm = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '', rememberMe: true },
  })

  const signupForm = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: { fullName: '', email: '', password: '', confirmPassword: '', role: 'patient', aiConsent: true },
  })

  const watchedPw = signupForm.watch('password') ?? ''
  const watchedRole = signupForm.watch('role')
  const strength = passwordStrength(watchedPw)

  const switchMode = (target: '/auth/login' | '/auth/signup') => {
    if (location.pathname === target) return
    setAuthError(null)
    setOtpPendingEmail(null)
    setMorphing(true)
    setTimeout(() => {
      navigate(target)
      setMorphing(false)
    }, 220)
  }

  const sendEmailOtpChallenge = async (email: string) => {
    setOtpBusy(true)
    setOtpStatusMsg(null)
    try {
      const r = await api.auth.requestOtp({ email, purpose: 'email_verification', channel: 'email' })
      if (r.delivered) {
        setOtpStatusMsg(`A 6-digit verification OTP has been sent directly to ${email}. Check your inbox (or spam folder).`)
      } else {
        setOtpStatusMsg(
          `SMTP delivery note: ${r.detail ?? 'mail server closed auth'}. Check inbox if received, use Clerk Google/Inbox OTP above, or continue directly.`,
        )
      }
    } catch (err) {
      setOtpStatusMsg(describeError(err))
    } finally {
      setOtpBusy(false)
    }
  }

  const verifyInlineEmailOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!otpPendingEmail || otpInput.trim().length < 4) return
    setOtpBusy(true)
    setAuthError(null)
    try {
      const res = await api.auth.verifyOtp({
        email: otpPendingEmail,
        purpose: 'email_verification',
        code: otpInput.trim(),
      })
      if (res.verified) {
        setUser(res.user, { isDemo: false })
        navigate('/app')
      }
    } catch (err) {
      setAuthError(describeError(err))
    } finally {
      setOtpBusy(false)
    }
  }

  const onLogin = async (values: LoginValues) => {
    setAuthError(null)
    if (isTurnstileConfigured && isApiConfigured && !turnstileToken) {
      setAuthError("Please complete the Cloudflare 'I am not a robot' check first.")
      return
    }
    try {
      if (isApiConfigured) {
        const res = await api.auth.login({
          email: values.email,
          password: values.password,
          turnstile_token: turnstileToken ?? undefined,
        })
        setUser(res.user, { accessToken: res.accessToken, isDemo: false })
        if (!res.user.emailVerified) {
          setOtpPendingEmail(res.user.email)
          await sendEmailOtpChallenge(res.user.email)
          return
        }
        navigate('/app')
        return
      }

      if (isFirebaseConfigured) {
        const fbUser = await signInWithEmail(values.email, values.password)
        const idToken = await fbUser.getIdToken()
        setUser(
          {
            id: fbUser.uid,
            displayName: fbUser.displayName ?? values.email,
            email: fbUser.email ?? values.email,
            emailVerified: fbUser.emailVerified,
            roles: ['patient'],
            facilities: [],
            mfaEnrolled: false,
          },
          { accessToken: idToken },
        )
        navigate('/app')
        return
      }

      setAuthError('Neither AYUSETHU backend API nor Firebase Authentication is configured.')
    } catch (err) {
      setAuthError(describeError(err))
      setTurnstileResetKey((k) => k + 1)
    }
  }

  const onGoogle = async () => {
    setAuthError(null)
    try {
      const fbUser = await signInWithGoogle()
      const idToken = await fbUser.getIdToken()
      setUser(
        {
          id: fbUser.uid,
          displayName: fbUser.displayName ?? 'Authenticated User',
          email: fbUser.email ?? '',
          emailVerified: fbUser.emailVerified,
          roles: ['patient'],
          facilities: [],
          mfaEnrolled: false,
        },
        { accessToken: idToken },
      )
      navigate('/app')
    } catch (err) {
      setAuthError(describeError(err))
      setTurnstileResetKey((k) => k + 1)
    }
  }

  const onSignup = async (values: SignupValues) => {
    setAuthError(null)
    if (isTurnstileConfigured && isApiConfigured && !turnstileToken) {
      setAuthError("Please complete the Cloudflare 'I am not a robot' check first.")
      return
    }
    try {
      if (isApiConfigured) {
        const res = await api.auth.signup({
          full_name: values.fullName,
          email: values.email,
          password: values.password,
          requested_role: values.role,
          accept_terms: true,
          accept_privacy: true,
          ai_consent: Boolean(values.aiConsent),
          turnstile_token: turnstileToken ?? undefined,
        })
        setUser(res.user, { accessToken: res.accessToken, isDemo: false })
        setOtpPendingEmail(res.user.email)
        await sendEmailOtpChallenge(res.user.email)
        return
      }

      if (isFirebaseConfigured) {
        const fbUser = await signUpWithEmail({ email: values.email, password: values.password, displayName: values.fullName })
        const idToken = await fbUser.getIdToken()
        setUser(
          {
            id: fbUser.uid,
            displayName: values.fullName,
            email: values.email,
            emailVerified: false,
            roles: ['patient'],
            requestedRole: values.role as Role,
            facilities: [],
            mfaEnrolled: false,
          },
          { accessToken: idToken },
        )
        navigate('/auth/verify-otp?mode=email')
        return
      }

      setAuthError('Neither AYUSETHU backend API nor Firebase Authentication is configured.')
    } catch (err) {
      setAuthError(describeError(err))
      setTurnstileResetKey((k) => k + 1)
    }
  }

  const enterDemo = async (role: Role = 'patient') => {
    if (isApiConfigured) {
      setDemoLoading(true)
      setAuthError(null)
      const demoEmail = 'demo.patient@example.org'
      const demoPass = 'DemoPatient!2026'
      try {
        let res
        try {
          res = await api.auth.login({ email: demoEmail, password: demoPass })
        } catch {
          res = await api.auth.signup({
            full_name: 'Demo Village Patient',
            email: demoEmail,
            password: demoPass,
            requested_role: 'patient',
            accept_terms: true,
            accept_privacy: true,
            ai_consent: true,
          })
        }
        setUser(res.user, { accessToken: res.accessToken, isDemo: false })
        navigate('/app')
        return
      } catch {
        /* Fallback to offline demo fixtures only if server is unreachable */
      } finally {
        setDemoLoading(false)
      }
    }
    setUser(demoUser(role), { isDemo: true, accessToken: null })
    navigate('/app')
  }

  const authBadgeText = isApiConfigured
    ? isClerkConfigured
      ? 'Clerk + Backend session ready'
      : 'Backend session ready'
    : isFirebaseConfigured
      ? 'Firebase Auth ready'
      : 'Auth unconfigured'

  return (
    <AuthShell>
      <motion.div
        layout
        transition={springSmooth}
        className="glass-strong glow-border w-full overflow-hidden rounded-[1.75rem] border border-white/15 bg-[#0B1628]/85 p-6 text-white shadow-[0_32px_90px_-24px_rgba(0,0,0,0.85)] sm:p-8"
      >
        <AnimatePresence mode="wait">
          {morphing ? (
            <motion.div
              key="morph-emblem"
              initial={{ opacity: 0, scale: 0.78 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.85 }}
              transition={{ duration: 0.2 }}
              className="flex min-h-[300px] flex-col items-center justify-center gap-4"
            >
              <div className="relative grid size-20 place-items-center rounded-2xl border border-[#D6E7F2]/30 bg-[#D6E7F2]/10 shadow-[0_0_50px_rgba(228,0,43,0.3)]">
                <LogoMark className="size-11" />
              </div>
              <p className="font-mono text-xs tracking-widest text-[#9DB4C7] uppercase">Switching mode…</p>
            </motion.div>
          ) : (
            <motion.div
              key={isSignup ? 'signup' : 'login'}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22 }}
            >
              <div className="mb-5 flex items-start justify-between gap-3">
                <div>
                  <p className="eyebrow text-[#D6E7F2]/80">AYUSETHU Identity</p>
                  <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-white">
                    {isSignup ? 'Create Account' : 'Welcome Back'}
                  </h1>
                  <p className="mt-1 text-xs text-[#9DB4C7]">
                    {isSignup
                      ? 'Create your AYUSETHU account to save encrypted health records and run AI checks.'
                      : 'Sign in with Clerk (Google / Email OTP) or your AYUSETHU password.'}
                  </p>
                </div>
                <Badge tone={isApiConfigured || isFirebaseConfigured ? 'success' : 'warning'}>{authBadgeText}</Badge>
              </div>

              {isClerkConfigured && !otpPendingEmail && (
                <div className="mb-5 grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-1 text-xs">
                  <button
                    type="button"
                    onClick={() => selectAuthMethod('password')}
                    className={`rounded-lg px-3 py-2 font-medium transition ${authMethod === 'password' ? 'bg-primary text-white shadow' : 'text-[#9DB4C7] hover:text-white'}`}
                  >
                    Email & Password
                  </button>
                  <button
                    type="button"
                    onClick={() => selectAuthMethod('clerk')}
                    className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 font-medium transition ${authMethod === 'clerk' ? 'bg-primary text-white shadow' : 'text-[#9DB4C7] hover:text-white'}`}
                  >
                    <Sparkles className="size-3.5" /> Clerk (Google / OTP)
                  </button>
                </div>
              )}

              {authError && (
                <div role="alert" className="mb-4 flex items-start gap-2.5 rounded-xl border border-danger/40 bg-danger/10 px-3.5 py-2.5 text-xs text-red-200">
                  <AlertCircle className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />
                  <span>{authError}</span>
                </div>
              )}

              {otpPendingEmail ? (
                <form onSubmit={verifyInlineEmailOtp} className="space-y-4 rounded-2xl border border-white/15 bg-white/[0.04] p-4 text-xs">
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <KeyRound className="size-4 text-primary" /> Verify Email OTP
                  </div>
                  {otpStatusMsg && <p className="leading-relaxed text-[#D6E7F2]">{otpStatusMsg}</p>}
                  <div className="space-y-1.5">
                    <Label htmlFor="inline-otp-code" className="text-white/90">
                      6-Digit Email Verification Code
                    </Label>
                    <Input
                      id="inline-otp-code"
                      value={otpInput}
                      onChange={(e) => setOtpInput(e.target.value)}
                      placeholder="Enter OTP from inbox"
                      maxLength={8}
                      className="font-mono tracking-widest text-white"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button type="submit" loading={otpBusy}>
                      <CheckCircle2 /> Verify & Continue
                    </Button>
                    <Button type="button" variant="outline" className="border-white/15 text-white" disabled={otpBusy} onClick={() => sendEmailOtpChallenge(otpPendingEmail)}>
                      Resend OTP
                    </Button>
                    <Button type="button" variant="ghost" className="text-[#9DB4C7]" onClick={() => navigate('/app')}>
                      Continue to Dashboard
                    </Button>
                  </div>
                </form>
              ) : authMethod === 'clerk' && isClerkConfigured ? (
                <ClerkBoundary>
                  <div className="flex justify-center overflow-x-auto py-1">
                    <ClerkAuthWidget isSignup={isSignup} />
                  </div>
                </ClerkBoundary>
              ) : !isSignup ? (
                <form onSubmit={loginForm.handleSubmit(onLogin)} className="space-y-4" noValidate>
                  <div className="space-y-1.5">
                    <Label htmlFor="login-email" className="text-white/90">Email</Label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3.5 top-3.5 size-4 text-[#9DB4C7]" aria-hidden />
                      <Input
                        id="login-email"
                        type="email"
                        autoComplete="email"
                        placeholder="name@example.org"
                        className="pl-10 text-white"
                        aria-invalid={Boolean(loginForm.formState.errors.email)}
                        {...loginForm.register('email')}
                      />
                    </div>
                    <FieldError message={loginForm.formState.errors.email?.message} />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="login-password" className="text-white/90">Password</Label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-3.5 size-4 text-[#9DB4C7]" aria-hidden />
                      <Input
                        id="login-password"
                        type={showPw ? 'text' : 'password'}
                        autoComplete="current-password"
                        placeholder="••••••••"
                        className="pl-10 pr-10 text-white"
                        aria-invalid={Boolean(loginForm.formState.errors.password)}
                        {...loginForm.register('password')}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPw((v) => !v)}
                        aria-label={showPw ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-2.5 grid size-6 place-items-center rounded text-[#9DB4C7] hover:text-white"
                      >
                        {showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>
                    <FieldError message={loginForm.formState.errors.password?.message} />
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <Controller
                      control={loginForm.control}
                      name="rememberMe"
                      render={({ field }) => (
                        <label className="flex cursor-pointer items-center gap-2 text-[#9DB4C7]">
                          <Checkbox checked={Boolean(field.value)} onCheckedChange={(v) => field.onChange(Boolean(v))} />
                          Remember me on this browser
                        </label>
                      )}
                    />
                    <Link to="/auth/forgot-password" className="text-[#D6E7F2] hover:underline">
                      Forgot password?
                    </Link>
                  </div>

                  <TurnstileWidget action="login" onToken={setTurnstileToken} resetKey={turnstileResetKey} />

                  <Button type="submit" className="w-full" size="lg" loading={loginForm.formState.isSubmitting}>
                    Sign In <ArrowRight />
                  </Button>

                  {!isApiConfigured && isFirebaseConfigured && (
                    <Button type="button" variant="outline" className="w-full border-white/15 text-white hover:bg-white/5" onClick={onGoogle}>
                      Continue with Google
                    </Button>
                  )}
                </form>
              ) : (
                <form onSubmit={signupForm.handleSubmit(onSignup)} className="space-y-3.5" noValidate>
                  <div className="space-y-1">
                    <Label htmlFor="signup-name" className="text-white/90">Full name</Label>
                    <div className="relative">
                      <UserRound className="pointer-events-none absolute left-3.5 top-3.5 size-4 text-[#9DB4C7]" aria-hidden />
                      <Input id="signup-name" autoComplete="name" placeholder="Asha Rao" className="pl-10 text-white" {...signupForm.register('fullName')} />
                    </div>
                    <FieldError message={signupForm.formState.errors.fullName?.message} />
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="signup-email" className="text-white/90">Email</Label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3.5 top-3.5 size-4 text-[#9DB4C7]" aria-hidden />
                      <Input id="signup-email" type="email" autoComplete="email" placeholder="name@example.org" className="pl-10 text-white" {...signupForm.register('email')} />
                    </div>
                    <FieldError message={signupForm.formState.errors.email?.message} />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor="signup-pw" className="text-white/90">Password</Label>
                      <div className="relative">
                        <Input id="signup-pw" type={showPw ? 'text' : 'password'} autoComplete="new-password" className="pr-9 text-white" {...signupForm.register('password')} />
                        <button
                          type="button"
                          onClick={() => setShowPw((v) => !v)}
                          aria-label={showPw ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-2.5 grid size-6 place-items-center rounded text-[#9DB4C7] hover:text-white"
                        >
                          {showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                        </button>
                      </div>
                      <FieldError message={signupForm.formState.errors.password?.message} />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="signup-pw2" className="text-white/90">Confirm password</Label>
                      <Input id="signup-pw2" type={showPw ? 'text' : 'password'} autoComplete="new-password" className="text-white" {...signupForm.register('confirmPassword')} />
                      <FieldError message={signupForm.formState.errors.confirmPassword?.message} />
                    </div>
                  </div>

                  {watchedPw.length > 0 && (
                    <div className="space-y-1">
                      <div className="flex gap-1">
                        {[1, 2, 3, 4].map((n) => (
                          <div key={n} className={`h-1 flex-1 rounded-full ${strength.score >= n ? 'bg-[#E4002B]' : 'bg-white/10'}`} />
                        ))}
                      </div>
                      <p className="text-[11px] text-[#9DB4C7]">Strength: {strength.label}</p>
                    </div>
                  )}

                  <div className="space-y-1">
                    <Label htmlFor="signup-role" className="text-white/90">Account Role</Label>
                    <NativeSelect id="signup-role" className="text-white" {...signupForm.register('role')}>
                      <option value="patient">Patient / Family</option>
                      <option value="chw">ASHA / Community Health Worker</option>
                      <option value="clinician">Doctor / Clinician</option>
                    </NativeSelect>
                    {watchedRole !== 'patient' && (
                      <p className="flex items-start gap-1.5 rounded-lg border border-amber-400/25 bg-amber-400/10 p-2 text-[11px] text-amber-200">
                        <ShieldAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                        <span>Clinician verification requires administrative NMC/State Council registration review.</span>
                      </p>
                    )}
                  </div>

                  <div className="space-y-2 pt-1 text-xs text-[#C4D6E5]">
                    <Controller
                      control={signupForm.control}
                      name="acceptTerms"
                      render={({ field }) => (
                        <label className="flex cursor-pointer items-start gap-2">
                          <Checkbox checked={field.value === true} onCheckedChange={(v) => field.onChange(v === true ? true : undefined)} />
                          <span>
                            I acknowledge the <Link to="/legal/terms" className="text-white underline">Terms and Conditions</Link> (required).
                          </span>
                        </label>
                      )}
                    />
                    <FieldError message={signupForm.formState.errors.acceptTerms?.message} />

                    <Controller
                      control={signupForm.control}
                      name="acceptPrivacy"
                      render={({ field }) => (
                        <label className="flex cursor-pointer items-start gap-2">
                          <Checkbox checked={field.value === true} onCheckedChange={(v) => field.onChange(v === true ? true : undefined)} />
                          <span>
                            I acknowledge the <Link to="/legal/privacy" className="text-white underline">Privacy Policy</Link> (required).
                          </span>
                        </label>
                      )}
                    />
                    <FieldError message={signupForm.formState.errors.acceptPrivacy?.message} />

                    <Controller
                      control={signupForm.control}
                      name="aiConsent"
                      render={({ field }) => (
                        <label className="flex cursor-pointer items-start gap-2">
                          <Checkbox checked={Boolean(field.value)} onCheckedChange={(v) => field.onChange(Boolean(v))} />
                          <span>Allow assistive AI processing on explicitly selected records.</span>
                        </label>
                      )}
                    />
                  </div>

                  <TurnstileWidget action="signup" onToken={setTurnstileToken} resetKey={turnstileResetKey} />

                  <Button type="submit" className="w-full" size="lg" loading={signupForm.formState.isSubmitting}>
                    Create Account <ArrowRight />
                  </Button>
                </form>
              )}

              <div className="mt-5 flex items-center justify-between text-xs text-[#9DB4C7]">
                <span>{isSignup ? 'Already have an account?' : 'Need an account?'}</span>
                <button type="button" onClick={() => switchMode(isSignup ? '/auth/login' : '/auth/signup')} className="font-semibold text-[#D6E7F2] hover:underline">
                  {isSignup ? 'Sign In' : 'Create Account'}
                </button>
              </div>

              <div className="mt-6 rounded-2xl border border-amber-400/25 bg-amber-400/[0.06] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-amber-300">
                    <FlaskConical className="size-3.5" aria-hidden /> Quick Village Demo Mode
                  </span>
                  <Link to="/auth/verify-otp?mode=email" className="text-[11px] text-[#D6E7F2] hover:underline">
                    OTP verification screen
                  </Link>
                </div>
                <p className="mt-1 text-xs text-[#9DB4C7]">
                  Start exploring immediately with a real backend demo account, or sign in with Clerk / Email above.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant="secondary" loading={demoLoading} onClick={() => enterDemo('patient')}>
                    Enter Demo Workspace
                  </Button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </AuthShell>
  )
}
