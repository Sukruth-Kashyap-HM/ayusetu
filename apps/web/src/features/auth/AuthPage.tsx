import * as React from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, ArrowRight, CheckCircle2, Eye, EyeOff, FlaskConical, Lock, Mail, ShieldAlert, UserRound } from 'lucide-react'
import { AuthShell } from './AuthShell'
import { Button } from '@/components/ui/button'
import { Input, Label, FieldError, NativeSelect } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/primitives'
import { Badge } from '@/components/ui/badge'
import { LogoMark } from '@/components/glass/logo'
import { isFirebaseConfigured } from '@/lib/env'
import { signInWithEmail, signInWithGoogle, signUpWithEmail } from '@/services/auth/firebase'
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

export function AuthPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const isSignup = location.pathname.includes('/signup')
  const setUser = useSessionStore((s) => s.setUser)

  const [showPw, setShowPw] = React.useState(false)
  const [authError, setAuthError] = React.useState<string | null>(null)
  const [verificationPendingEmail, setVerificationPendingEmail] = React.useState<string | null>(null)
  const [morphing, setMorphing] = React.useState(false)

  const loginForm = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '', rememberMe: true },
  })

  const signupForm = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
      confirmPassword: '',
      role: 'patient',
      aiConsent: false,
    },
  })

  const watchedPw = signupForm.watch('password') ?? ''
  const watchedRole = signupForm.watch('role')
  const strength = passwordStrength(watchedPw)

  const switchMode = (target: '/auth/login' | '/auth/signup') => {
    if (location.pathname === target) return
    setAuthError(null)
    setVerificationPendingEmail(null)
    setMorphing(true)
    setTimeout(() => {
      navigate(target)
      setMorphing(false)
    }, 240)
  }

  const onLogin = async (values: LoginValues) => {
    setAuthError(null)
    try {
      const fbUser = await signInWithEmail(values.email, values.password)
      setUser({
        id: fbUser.uid,
        displayName: fbUser.displayName ?? values.email,
        email: fbUser.email ?? values.email,
        emailVerified: fbUser.emailVerified,
        roles: ['patient'],
        facilities: [],
        mfaEnrolled: false,
      })
      if (!fbUser.emailVerified) {
        navigate('/auth/verify-otp?mode=email')
      } else {
        navigate('/app')
      }
    } catch (err) {
      setAuthError(describeError(err))
    }
  }

  const onGoogle = async () => {
    setAuthError(null)
    try {
      const fbUser = await signInWithGoogle()
      setUser({
        id: fbUser.uid,
        displayName: fbUser.displayName ?? 'Authenticated User',
        email: fbUser.email ?? '',
        emailVerified: fbUser.emailVerified,
        roles: ['patient'],
        facilities: [],
        mfaEnrolled: false,
      })
      navigate('/app')
    } catch (err) {
      setAuthError(describeError(err))
    }
  }

  const onSignup = async (values: SignupValues) => {
    setAuthError(null)
    try {
      const fbUser = await signUpWithEmail({
        email: values.email,
        password: values.password,
        displayName: values.fullName,
      })
      setUser({
        id: fbUser.uid,
        displayName: values.fullName,
        email: values.email,
        emailVerified: false,
        roles: ['patient'],
        requestedRole: values.role as Role,
        facilities: [],
        mfaEnrolled: false,
      })
      setVerificationPendingEmail(values.email)
    } catch (err) {
      setAuthError(describeError(err))
    }
  }

  const enterDemo = (role: Role = 'patient') => {
    setUser(demoUser(role), { isDemo: true })
    navigate('/app')
  }

  return (
    <AuthShell>
      <motion.div
        layout
        transition={springSmooth}
        className="glass-strong glow-border w-full overflow-hidden rounded-[1.75rem] p-6 text-pearl shadow-[0_32px_90px_-24px_rgba(0,0,0,0.85)] sm:p-8"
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
              <div className="relative grid size-20 place-items-center rounded-2xl border border-aurora/40 bg-aurora/10 shadow-[0_0_50px_rgba(55,216,197,0.35)]">
                <LogoMark className="size-11" />
              </div>
              <p className="font-mono text-xs tracking-widest text-silver uppercase">Switching mode…</p>
            </motion.div>
          ) : verificationPendingEmail ? (
            <motion.div
              key="verify-pending"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-4 text-center"
            >
              <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-aurora/15 text-aurora">
                <CheckCircle2 className="size-7" />
              </div>
              <h1 className="font-display text-2xl font-semibold">Verification pending</h1>
              <p className="text-sm text-silver">
                A verification email has been sent to <strong className="text-pearl">{verificationPendingEmail}</strong>. Confirm your email before accessing facility or clinical workflows.
              </p>
              <div className="flex flex-col gap-2 pt-2">
                <Button onClick={() => navigate('/auth/verify-otp?mode=email')}>
                  Continue to OTP / Verification <ArrowRight />
                </Button>
                <Button variant="ghost" onClick={() => setVerificationPendingEmail(null)}>
                  Back to sign in
                </Button>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key={isSignup ? 'signup' : 'login'}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22 }}
            >
              <div className="mb-6 flex items-start justify-between gap-3">
                <div>
                  <p className="eyebrow text-aurora/80">RAD-RELAY Identity</p>
                  <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-pearl">
                    {isSignup ? 'Create Account' : 'Welcome Back'}
                  </h1>
                  <p className="mt-1 text-xs text-silver">
                    {isSignup
                      ? 'Register for patient, community, or facility workflows.'
                      : 'Sign in with your verified RAD-RELAY account.'}
                  </p>
                </div>
                <Badge tone={isFirebaseConfigured ? 'success' : 'warning'}>
                  {isFirebaseConfigured ? 'Auth ready' : 'Auth unconfigured'}
                </Badge>
              </div>

              {authError && (
                <div role="alert" className="mb-4 flex items-start gap-2.5 rounded-xl border border-danger/40 bg-danger/10 px-3.5 py-2.5 text-xs text-red-200">
                  <AlertCircle className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />
                  <span>{authError}</span>
                </div>
              )}

              {!isSignup ? (
                <form onSubmit={loginForm.handleSubmit(onLogin)} className="space-y-4" noValidate>
                  <div className="space-y-1.5">
                    <Label htmlFor="login-email" className="text-pearl/90">Email</Label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3.5 top-3.5 size-4 text-silver/70" aria-hidden />
                      <Input
                        id="login-email"
                        type="email"
                        autoComplete="email"
                        placeholder="name@facility.org"
                        className="pl-10 text-pearl"
                        aria-invalid={Boolean(loginForm.formState.errors.email)}
                        {...loginForm.register('email')}
                      />
                    </div>
                    <FieldError message={loginForm.formState.errors.email?.message} />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="login-password" className="text-pearl/90">Password</Label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-3.5 size-4 text-silver/70" aria-hidden />
                      <Input
                        id="login-password"
                        type={showPw ? 'text' : 'password'}
                        autoComplete="current-password"
                        placeholder="••••••••"
                        className="pl-10 pr-10 text-pearl"
                        aria-invalid={Boolean(loginForm.formState.errors.password)}
                        {...loginForm.register('password')}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPw((v) => !v)}
                        aria-label={showPw ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-2.5 grid size-6 place-items-center rounded text-silver hover:text-pearl"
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
                        <label className="flex cursor-pointer items-center gap-2 text-silver">
                          <Checkbox checked={Boolean(field.value)} onCheckedChange={(v) => field.onChange(Boolean(v))} />
                          Remember me on this browser
                        </label>
                      )}
                    />
                    <Link to="/auth/forgot-password" className="text-aurora hover:underline">
                      Forgot password?
                    </Link>
                  </div>

                  <Button type="submit" className="w-full" size="lg" loading={loginForm.formState.isSubmitting}>
                    Sign In <ArrowRight />
                  </Button>

                  <div className="relative py-1 text-center text-[11px] uppercase tracking-widest text-silver/60">
                    <span className="bg-[#0b1f27] px-2">or</span>
                  </div>

                  <Button type="button" variant="outline" className="w-full border-white/15 text-pearl hover:bg-white/5" onClick={onGoogle}>
                    Continue with Google {isFirebaseConfigured ? '' : '(requires Firebase config)'}
                  </Button>
                </form>
              ) : (
                <form onSubmit={signupForm.handleSubmit(onSignup)} className="space-y-3.5" noValidate>
                  <div className="space-y-1">
                    <Label htmlFor="signup-name" className="text-pearl/90">Full name</Label>
                    <div className="relative">
                      <UserRound className="pointer-events-none absolute left-3.5 top-3.5 size-4 text-silver/70" aria-hidden />
                      <Input
                        id="signup-name"
                        autoComplete="name"
                        placeholder="Asha Rao"
                        className="pl-10 text-pearl"
                        aria-invalid={Boolean(signupForm.formState.errors.fullName)}
                        {...signupForm.register('fullName')}
                      />
                    </div>
                    <FieldError message={signupForm.formState.errors.fullName?.message} />
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="signup-email" className="text-pearl/90">Email</Label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3.5 top-3.5 size-4 text-silver/70" aria-hidden />
                      <Input
                        id="signup-email"
                        type="email"
                        autoComplete="email"
                        placeholder="name@example.org"
                        className="pl-10 text-pearl"
                        aria-invalid={Boolean(signupForm.formState.errors.email)}
                        {...signupForm.register('email')}
                      />
                    </div>
                    <FieldError message={signupForm.formState.errors.email?.message} />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor="signup-pw" className="text-pearl/90">Password</Label>
                      <div className="relative">
                        <Input
                          id="signup-pw"
                          type={showPw ? 'text' : 'password'}
                          autoComplete="new-password"
                          className="pr-9 text-pearl"
                          aria-invalid={Boolean(signupForm.formState.errors.password)}
                          {...signupForm.register('password')}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPw((v) => !v)}
                          aria-label={showPw ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-2.5 grid size-6 place-items-center rounded text-silver hover:text-pearl"
                        >
                          {showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                        </button>
                      </div>
                      <FieldError message={signupForm.formState.errors.password?.message} />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="signup-pw2" className="text-pearl/90">Confirm password</Label>
                      <Input
                        id="signup-pw2"
                        type={showPw ? 'text' : 'password'}
                        autoComplete="new-password"
                        className="text-pearl"
                        aria-invalid={Boolean(signupForm.formState.errors.confirmPassword)}
                        {...signupForm.register('confirmPassword')}
                      />
                      <FieldError message={signupForm.formState.errors.confirmPassword?.message} />
                    </div>
                  </div>

                  {watchedPw.length > 0 && (
                    <div className="space-y-1">
                      <div className="flex gap-1">
                        {[1, 2, 3, 4].map((n) => (
                          <div key={n} className={`h-1 flex-1 rounded-full ${strength.score >= n ? 'bg-aurora' : 'bg-white/10'}`} />
                        ))}
                      </div>
                      <p className="text-[11px] text-silver">Strength: {strength.label}</p>
                    </div>
                  )}

                  <div className="space-y-1">
                    <Label htmlFor="signup-role" className="text-pearl/90">Workflow role</Label>
                    <NativeSelect id="signup-role" className="text-pearl" {...signupForm.register('role')}>
                      <option value="patient">Patient / Caregiver</option>
                      <option value="clinician">Clinician / Receiving Specialist</option>
                      <option value="chw">Community Health Worker</option>
                      <option value="facility_operator">Facility Operator / Radiology Technician</option>
                    </NativeSelect>
                    {watchedRole !== 'patient' && (
                      <p className="flex items-start gap-1.5 pt-1 text-[11px] text-amber-300">
                        <ShieldAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                        Privileged roles require server-side facility authorisation; self-selection does not grant clinical access.
                      </p>
                    )}
                  </div>

                  <div className="space-y-2 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs text-silver">
                    <Controller
                      control={signupForm.control}
                      name="acceptTerms"
                      render={({ field }) => (
                        <label className="flex cursor-pointer items-start gap-2">
                          <Checkbox
                            checked={field.value === true}
                            onCheckedChange={(v) => field.onChange(v === true ? true : undefined)}
                            aria-invalid={Boolean(signupForm.formState.errors.acceptTerms)}
                          />
                          <span>
                            I acknowledge the <strong className="text-pearl">Terms and Conditions</strong> (required).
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
                          <Checkbox
                            checked={field.value === true}
                            onCheckedChange={(v) => field.onChange(v === true ? true : undefined)}
                            aria-invalid={Boolean(signupForm.formState.errors.acceptPrivacy)}
                          />
                          <span>
                            I acknowledge the <strong className="text-pearl">Privacy Policy</strong> (required).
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
                          <span>Optional: allow assistive AI processing on explicitly selected records (can be changed later).</span>
                        </label>
                      )}
                    />
                  </div>

                  <Button type="submit" className="w-full" size="lg" loading={signupForm.formState.isSubmitting}>
                    Create Account <ArrowRight />
                  </Button>
                </form>
              )}

              <div className="mt-5 flex items-center justify-between text-xs text-silver">
                <span>{isSignup ? 'Already have an account?' : 'Need an account?'}</span>
                <button
                  type="button"
                  onClick={() => switchMode(isSignup ? '/auth/login' : '/auth/signup')}
                  className="font-semibold text-aurora hover:underline"
                >
                  {isSignup ? 'Sign In' : 'Create Account'}
                </button>
              </div>

              {/* Explicit, honest demo workspace entry */}
              <div className="mt-6 rounded-2xl border border-amber-400/25 bg-amber-400/[0.06] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-amber-300">
                    <FlaskConical className="size-3.5" aria-hidden /> Synthetic demo mode
                  </span>
                  <Link to="/auth/verify-otp?mode=email" className="text-[11px] text-aurora hover:underline">
                    View OTP screen
                  </Link>
                </div>
                <p className="mt-1 text-xs text-silver">
                  Explore the frontend with synthetic demonstration fixtures. Does not bypass or simulate real Firebase auth.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant="secondary" onClick={() => enterDemo('patient')}>
                    Enter Demo Workspace
                  </Button>
                  <Button type="button" size="sm" variant="outline" className="border-white/15 text-pearl" onClick={() => enterDemo('clinician')}>
                    Clinician Demo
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
