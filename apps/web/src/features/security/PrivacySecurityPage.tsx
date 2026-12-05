import * as React from 'react'
import { Link } from 'react-router'
import { QRCodeSVG } from 'qrcode.react'
import { useQueryClient } from '@tanstack/react-query'
import { Download, KeyRound, Laptop, ShieldAlert, ShieldCheck, ShieldOff, Trash2 } from 'lucide-react'
import { Panel, PanelBody, PanelHeader, Mono } from '@/components/ui/panel'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input, Label } from '@/components/ui/input'
import { Switch } from '@/components/ui/primitives'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { PageHeader, SourceBadge } from '@/components/feedback/states'
import { qk, useAudit, useSessions, useShares } from '@/services/queries'
import { api } from '@/services/api/endpoints'
import { describeError } from '@/services/api/client'
import { useSessionStore } from '@/stores/session'
import { formatDate, formatDateTime } from '@/lib/utils'
import { toast } from 'sonner'

export function PrivacySecurityPage() {
  const qc = useQueryClient()
  const user = useSessionStore((s) => s.user)
  const setUser = useSessionStore((s) => s.setUser)
  const isDemo = useSessionStore((s) => s.isDemo)
  const signOut = useSessionStore((s) => s.signOut)

  const shares = useShares()
  const audit = useAudit()
  const sessions = useSessions()

  const [aiConsent, setAiConsent] = React.useState(false)
  const [mfaSetup, setMfaSetup] = React.useState<{ provisioningUri: string; secretBase32: string; backupCodes: string[] } | null>(null)
  const [totpCode, setTotpCode] = React.useState('')
  const [disablePw, setDisablePw] = React.useState('')
  const [deleteConfirm, setDeleteConfirm] = React.useState(false)
  const [deletePw, setDeletePw] = React.useState('')
  const [deletePhrase, setDeletePhrase] = React.useState('')

  const startTotpEnroll = async () => {
    if (isDemo) {
      toast.info('Sign in with a real account to enroll TOTP authenticator MFA.')
      return
    }
    try {
      const res = await api.auth.mfaEnroll()
      setMfaSetup({ provisioningUri: res.provisioningUri, secretBase32: res.secretBase32, backupCodes: res.backupCodes })
      toast.info('Scan the QR code in your authenticator app and confirm the 6-digit code.')
    } catch (err) {
      toast.error(describeError(err))
    }
  }

  const confirmTotp = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const res = await api.auth.mfaVerify(totpCode)
      setUser(res.user)
      setMfaSetup(null)
      setTotpCode('')
      await qc.invalidateQueries({ queryKey: qk.audit })
      toast.success('TOTP Two-Factor Authentication is now active.')
    } catch (err) {
      toast.error(describeError(err))
    }
  }

  const disableTotp = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const res = await api.auth.mfaDisable(disablePw)
      setUser(res.user)
      setDisablePw('')
      await qc.invalidateQueries({ queryKey: qk.audit })
      toast.info('TOTP MFA disabled.')
    } catch (err) {
      toast.error(describeError(err))
    }
  }

  const toggleAiConsent = async (checked: boolean) => {
    setAiConsent(checked)
    if (isDemo) return
    try {
      await api.health.updateConsent({ scope: 'ai_processing', granted: checked })
      await qc.invalidateQueries({ queryKey: qk.audit })
      toast.success(checked ? 'AI processing consent granted.' : 'AI processing consent withdrawn.')
    } catch (err) {
      toast.error(describeError(err))
    }
  }

  const handleExport = async () => {
    if (isDemo) {
      toast.info('Sign in with a real backend account to download your full JSON privacy export.')
      return
    }
    try {
      const data = await api.privacy.exportData()
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `ayusethu-privacy-export-${Date.now()}.json`
      a.click()
      URL.revokeObjectURL(url)
      await qc.invalidateQueries({ queryKey: qk.audit })
      toast.success('Authorised privacy JSON export downloaded.')
    } catch (err) {
      toast.error(describeError(err))
    }
  }

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isDemo) {
      setDeleteConfirm(false)
      toast.info('Demo account cannot be deleted.')
      return
    }
    try {
      await api.privacy.deleteAccount({ password: deletePw, confirm_phrase: deletePhrase as 'DELETE MY ACCOUNT' })
      setDeleteConfirm(false)
      signOut()
      toast.success('Account deleted and active sessions revoked.')
    } catch (err) {
      toast.error(describeError(err))
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Privacy & Security Centre"
        title="Identity, MFA, Consents, Permissions & Audit"
        description="Manage RFC 6238 TOTP MFA, active sessions, share grant revocation, consent records, privacy export, and account deletion."
        badge={<SourceBadge source={audit.data?.source} />}
      />

      <div role="note" className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
        <ShieldAlert className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
        <span>
          Frontend route guards never replace server-side authorisation. All sensitive reads, shares, and exports are enforced by FastAPI + database ownership rules.
        </span>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel>
          <PanelHeader icon={<KeyRound />} title="Account & TOTP Two-Factor Authentication" />
          <PanelBody className="space-y-3 text-xs">
            <div className="flex items-center justify-between rounded-xl border border-border p-3">
              <div>
                <p className="font-semibold">Email verification</p>
                <p className="text-muted-foreground">{user?.email}</p>
              </div>
              <Badge tone={user?.emailVerified ? 'success' : 'warning'}>{user?.emailVerified ? 'Verified' : 'Pending'}</Badge>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-border p-3">
              <div>
                <p className="font-semibold">Authenticator TOTP MFA (RFC 6238)</p>
                <p className="text-muted-foreground">Required for clinician & facility admin roles.</p>
              </div>
              <Badge tone={user?.mfaEnrolled ? 'success' : 'neutral'}>{user?.mfaEnrolled ? 'Enrolled' : 'Not enrolled'}</Badge>
            </div>

            {!user?.mfaEnrolled && !mfaSetup && (
              <Button size="sm" onClick={startTotpEnroll}>Enroll Authenticator TOTP + Backup Codes</Button>
            )}

            {mfaSetup && (
              <div className="space-y-3 rounded-xl border border-primary/30 bg-primary/[0.04] p-3">
                <div className="flex flex-col items-start gap-3 sm:flex-row">
                  <div className="shrink-0 rounded-xl bg-white p-2">
                    <QRCodeSVG value={mfaSetup.provisioningUri} size={110} />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1.5 text-left">
                    <p className="font-semibold">Secret Key (Base32)</p>
                    <Mono className="block break-all text-[11px]">{mfaSetup.secretBase32}</Mono>
                    <p className="font-semibold pt-1">Single-Use Backup Codes (save now)</p>
                    <div className="flex flex-wrap gap-1.5 font-mono text-[10px] text-muted-foreground">
                      {mfaSetup.backupCodes.map((code) => (
                        <span key={code} className="rounded bg-muted px-1.5 py-0.5">{code}</span>
                      ))}
                    </div>
                  </div>
                </div>
                <form onSubmit={confirmTotp} className="flex gap-2">
                  <Input value={totpCode} onChange={(e) => setTotpCode(e.target.value)} placeholder="Enter 6-digit TOTP code" maxLength={6} required />
                  <Button type="submit" size="sm">Verify & Enable</Button>
                </form>
              </div>
            )}

            {user?.mfaEnrolled && (
              <form onSubmit={disableTotp} className="flex gap-2">
                <Input type="password" value={disablePw} onChange={(e) => setDisablePw(e.target.value)} placeholder="Confirm password to disable MFA" required />
                <Button type="submit" size="sm" variant="outline">Disable MFA</Button>
              </form>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              <Button size="sm" variant="outline" asChild>
                <Link to="/auth/verify-otp?mode=email">Email / SMS OTP</Link>
              </Button>
              <Button size="sm" variant="outline" asChild>
                <Link to="/auth/forgot-password">Password recovery</Link>
              </Button>
            </div>
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader icon={<Laptop />} title="Active Sessions & Consents" />
          <PanelBody className="space-y-3 text-xs">
            {(sessions.data?.data ?? []).length === 0 ? (
              <div className="flex items-center justify-between rounded-xl border border-border p-3">
                <div>
                  <p className="font-semibold">Current browser session</p>
                  <p className="text-muted-foreground">Stored in sessionStorage only · clears on tab close.</p>
                </div>
                <Badge tone="success">Active</Badge>
              </div>
            ) : (
              (sessions.data?.data ?? []).map((sess) => (
                <div key={sess.id} className="flex items-center justify-between gap-2 rounded-xl border border-border p-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{sess.userAgent || 'Browser session'}</p>
                    <p className="text-muted-foreground">{sess.ipAddress || 'local'} · {formatDateTime(sess.createdAt)}</p>
                  </div>
                  {sess.current ? (
                    <Badge tone="success">Current</Badge>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        await api.auth.revokeSession(sess.id)
                        await qc.invalidateQueries({ queryKey: qk.sessions })
                        toast.info('Session revoked.')
                      }}
                    >
                      Revoke
                    </Button>
                  )}
                </div>
              ))
            )}

            <div className="rounded-xl border border-border p-3">
              <p className="font-semibold">Consent records</p>
              <div className="mt-2 flex items-center justify-between">
                <span>Allow optional assistive AI processing</span>
                <Switch checked={aiConsent} onCheckedChange={toggleAiConsent} aria-label="AI processing consent" />
              </div>
              <p className="mt-2 text-[11px] text-muted-foreground">Terms & Privacy Policy acknowledgements are logged server-side.</p>
            </div>
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader icon={<ShieldCheck />} title="Document Access & Share Revocation" />
          <PanelBody className="space-y-2.5 text-xs">
            {(shares.data?.data ?? []).length === 0 ? (
              <p className="text-muted-foreground">No active or past document share grants.</p>
            ) : (
              (shares.data?.data ?? []).map((s) => (
                <div key={s.id} className="flex items-center justify-between rounded-xl border border-border p-3">
                  <div>
                    <p className="font-semibold">{s.recipient}</p>
                    <p className="text-muted-foreground">{s.purpose} · expires {formatDate(s.expiresAt)}</p>
                  </div>
                  {s.revokedAt ? (
                    <Badge tone="danger">Revoked</Badge>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        if (isDemo) return
                        await api.shares.revoke(s.id)
                        await qc.invalidateQueries({ queryKey: qk.shares })
                        toast.info('Share access revoked.')
                      }}
                    >
                      <ShieldOff /> Revoke
                    </Button>
                  )}
                </div>
              ))
            )}
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader title="Data Rights & Security Audit" />
          <PanelBody className="space-y-4 text-xs">
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={handleExport}>
                <Download /> Download JSON data export
              </Button>
              <Button size="sm" variant="danger" onClick={() => setDeleteConfirm(true)}>
                <Trash2 /> Request account deletion
              </Button>
            </div>
            <div className="space-y-1.5 border-t border-border pt-3">
              <p className="font-semibold">Recent audit events</p>
              {(audit.data?.data ?? []).slice(0, 5).map((ev) => (
                <div key={ev.id} className="flex items-center justify-between rounded-lg border border-border px-2.5 py-1.5">
                  <Mono>{ev.action}</Mono>
                  <span className="text-muted-foreground">{formatDateTime(ev.eventTime)}</span>
                </div>
              ))}
            </div>
          </PanelBody>
        </Panel>
      </div>

      <Dialog open={deleteConfirm} onOpenChange={setDeleteConfirm}>
        <DialogContent title="Re-Authenticated Account Deletion" description="Removes identity, revokes active sessions & shares, and wipes ephemeral chat.">
          <form onSubmit={handleDeleteAccount} className="space-y-3 text-xs">
            <div className="space-y-1">
              <Label htmlFor="del-pw">Confirm Password</Label>
              <Input id="del-pw" type="password" required value={deletePw} onChange={(e) => setDeletePw(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="del-phrase">Type DELETE MY ACCOUNT</Label>
              <Input id="del-phrase" required value={deletePhrase} onChange={(e) => setDeletePhrase(e.target.value)} placeholder="DELETE MY ACCOUNT" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setDeleteConfirm(false)}>Cancel</Button>
              <Button type="submit" variant="danger" size="sm">Confirm Account Deletion</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
