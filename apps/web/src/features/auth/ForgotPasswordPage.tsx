import * as React from 'react'
import { Link } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { AlertCircle, ArrowLeft, CheckCircle2, Mail } from 'lucide-react'
import { AuthShell } from './AuthShell'
import { Button } from '@/components/ui/button'
import { Input, Label, FieldError } from '@/components/ui/input'
import { sendPasswordReset } from '@/services/auth/firebase'
import { describeError } from '@/services/api/client'

const schema = z.object({ email: z.string().email('Enter a valid email address.') })

export function ForgotPasswordPage() {
  const [sentTo, setSentTo] = React.useState<string | null>(null)
  const [err, setErr] = React.useState<string | null>(null)
  const form = useForm<{ email: string }>({ resolver: zodResolver(schema), defaultValues: { email: '' } })

  const onSubmit = async ({ email }: { email: string }) => {
    setErr(null)
    try {
      await sendPasswordReset(email)
      setSentTo(email)
    } catch (e) {
      setErr(describeError(e))
    }
  }

  return (
    <AuthShell>
      <div className="glass-strong glow-border w-full rounded-[1.75rem] p-6 text-pearl sm:p-8">
        <p className="eyebrow text-aurora/80">Account recovery</p>
        <h1 className="mt-1 font-display text-2xl font-semibold">Reset your password</h1>
        <p className="mt-1 text-xs text-silver">
          If Firebase Authentication is configured, we will send a password reset link to your email.
        </p>

        {sentTo ? (
          <div className="mt-6 space-y-4">
            <div className="flex items-start gap-2.5 rounded-xl border border-success/40 bg-success/10 p-3.5 text-xs text-green-200">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
              <span>Password reset email requested for {sentTo}.</span>
            </div>
            <Button asChild className="w-full">
              <Link to="/auth/login">Return to Sign In</Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={form.handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
            {err && (
              <div role="alert" className="flex items-start gap-2 rounded-xl border border-danger/40 bg-danger/10 px-3 py-2.5 text-xs text-red-200">
                <AlertCircle className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />
                <span>{err}</span>
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="reset-email" className="text-pearl/90">Email</Label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-3.5 size-4 text-silver/70" aria-hidden />
                <Input id="reset-email" type="email" placeholder="name@facility.org" className="pl-10 text-pearl" {...form.register('email')} />
              </div>
              <FieldError message={form.formState.errors.email?.message} />
            </div>
            <Button type="submit" size="lg" className="w-full" loading={form.formState.isSubmitting}>
              Send recovery email
            </Button>
            <div className="text-center">
              <Link to="/auth/login" className="inline-flex items-center gap-1.5 text-xs text-silver hover:text-pearl">
                <ArrowLeft className="size-3.5" aria-hidden /> Back to sign in
              </Link>
            </div>
          </form>
        )}
      </div>
    </AuthShell>
  )
}
