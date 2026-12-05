import * as React from 'react'
import { Link } from 'react-router'
import { Download, KeyRound, Laptop, ShieldAlert, ShieldCheck, ShieldOff, Trash2 } from 'lucide-react'
import { Panel, PanelBody, PanelHeader, Mono } from '@/components/ui/panel'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/primitives'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { PageHeader, SourceBadge } from '@/components/feedback/states'
import { useAudit, useShares } from '@/services/queries'
import { useSessionStore } from '@/stores/session'
import { formatDate, formatDateTime } from '@/lib/utils'
import { toast } from 'sonner'

export function PrivacySecurityPage() {
  const user = useSessionStore((s) => s.user)
  const shares = useShares()
  const audit = useAudit()

  const [aiConsent, setAiConsent] = React.useState(false)
  const [mfaRequested, setMfaRequested] = React.useState(user?.mfaEnrolled ?? false)
  const [revoked, setRevoked] = React.useState<Record<string, boolean>>({})
  const [deleteConfirm, setDeleteConfirm] = React.useState(false)

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Privacy & Security Centre"
        title="Identity, Consents, Permissions & Audit"
        description="Manage verification, MFA, active browser sessions, consent toggles, and data export or deletion requests."
        badge={<SourceBadge source={audit.data?.source} />}
      />

      <div role="note" className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
        <ShieldAlert className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
        <span>
          Frontend route guards never replace server-side authorisation. All sensitive reads, shares, and exports are enforced by FastAPI + PostgreSQL RLS.
        </span>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel>
          <PanelHeader icon={<KeyRound />} title="Account & Authentication Security" />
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
                <p className="font-semibold">Multi-factor authentication (MFA)</p>
                <p className="text-muted-foreground">Recommended for clinician & facility accounts.</p>
              </div>
              <Switch checked={mfaRequested} onCheckedChange={setMfaRequested} aria-label="Toggle MFA preference" />
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <Button size="sm" variant="outline" asChild>
                <Link to="/auth/verify-otp?mode=mfa">Test MFA challenge UI</Link>
              </Button>
              <Button size="sm" variant="outline" asChild>
                <Link to="/auth/forgot-password">Password recovery</Link>
              </Button>
            </div>
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader icon={<Laptop />} title="Active Sessions & Trusted Devices" />
          <PanelBody className="space-y-3 text-xs">
            <div className="flex items-center justify-between rounded-xl border border-border p-3">
              <div>
                <p className="font-semibold">Current browser session</p>
                <p className="text-muted-foreground">Session metadata stored in sessionStorage only · expires on tab close.</p>
              </div>
              <Badge tone="success">Active</Badge>
            </div>
            <div className="rounded-xl border border-border p-3">
              <p className="font-semibold">Consent records</p>
              <div className="mt-2 flex items-center justify-between">
                <span>Allow optional assistive AI processing</span>
                <Switch checked={aiConsent} onCheckedChange={setAiConsent} aria-label="AI processing consent" />
              </div>
              <p className="mt-2 text-[11px] text-muted-foreground">Terms & Privacy Policy acknowledgements are tracked server-side on signup.</p>
            </div>
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader icon={<ShieldCheck />} title="Document Access & Share Revocation" />
          <PanelBody className="space-y-2.5 text-xs">
            {(shares.data?.data ?? []).map((s) => {
              const isRevoked = revoked[s.id] || Boolean(s.revokedAt)
              return (
                <div key={s.id} className="flex items-center justify-between rounded-xl border border-border p-3">
                  <div>
                    <p className="font-semibold">{s.recipient}</p>
                    <p className="text-muted-foreground">{s.purpose} · expires {formatDate(s.expiresAt)}</p>
                  </div>
                  {isRevoked ? (
                    <Badge tone="danger">Revoked</Badge>
                  ) : (
                    <Button size="sm" variant="outline" onClick={() => { setRevoked((p) => ({ ...p, [s.id]: true })); toast.info('Access revoked.') }}>
                      <ShieldOff /> Revoke
                    </Button>
                  )}
                </div>
              )
            })}
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader title="Data Rights & Security Audit" />
          <PanelBody className="space-y-4 text-xs">
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => toast.info('Data export request queued (requires FastAPI export job).')}>
                <Download /> Request data export
              </Button>
              <Button size="sm" variant="danger" onClick={() => setDeleteConfirm(true)}>
                <Trash2 /> Request account deletion
              </Button>
            </div>
            <div className="space-y-1.5 border-t border-border pt-3">
              <p className="font-semibold">Recent audit events</p>
              {(audit.data?.data ?? []).slice(0, 4).map((ev) => (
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
        <DialogContent title="Request Account Deletion" description="Deletion removes account identity and revokes active share tokens once processed by the backend.">
          <p className="text-xs text-muted-foreground">
            In this frontend-only phase, no backend account exists to delete. When connected, this submits an authenticated deletion request subject to facility retention rules.
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setDeleteConfirm(false)}>Cancel</Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => {
                setDeleteConfirm(false)
                toast.info('Deletion request flow verified (awaiting backend endpoint).')
              }}
            >
              Confirm request
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
