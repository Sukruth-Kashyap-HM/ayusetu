import { Link, useLocation } from 'react-router'
import { ArrowLeft, ShieldAlert } from 'lucide-react'
import { Logo } from '@/components/glass/logo'
import { Panel, PanelBody } from '@/components/ui/panel'

export function LegalPage() {
  const { pathname } = useLocation()
  const isPrivacy = pathname.includes('privacy')
  const isAi = pathname.includes('ai-limitations')

  const title = isPrivacy ? 'Privacy & Data Retention Policy' : isAi ? 'Medical AI Limitations & Safety Notice' : 'Terms and Conditions & Acceptable Use'

  return (
    <div className="min-h-screen bg-background px-5 py-10 text-foreground md:px-10">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between">
          <Logo tagline />
          <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline">
            <ArrowLeft className="size-3.5" /> Back to AYUSETHU
          </Link>
        </div>

        <div role="note" className="flex items-start gap-2.5 rounded-xl border border-warning/35 bg-warning/10 p-4 text-xs text-warning">
          <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            <strong>Research Prototype Notice:</strong> Policy texts are engineering drafts requiring qualified Indian privacy, legal (DPDP framework), security, and clinical review before any real-patient deployment. Do not treat as certified legal or medical compliance.
          </span>
        </div>

        <Panel>
          <PanelBody className="space-y-4 text-sm leading-relaxed text-muted-foreground">
            <h1 className="font-display text-2xl font-semibold text-foreground">{title}</h1>

            {isPrivacy && (
              <>
                <p><strong className="text-foreground">Data Stored:</strong> Account identifiers, preferences, consent timestamps, user-recorded measurements, encrypted HealthBridge metadata, CareLink manifests, and hash-chained audit logs.</p>
                <p><strong className="text-foreground">Ephemeral AI Chat:</strong> Temporary assistant conversations are held in TTL memory only and deleted upon clear, logout, or inactivity expiry. They are never saved in relational database rows or browser localStorage.</p>
                <p><strong className="text-foreground">Cookies & Browser Storage:</strong> UI theme/language preferences use `localStorage`; active session state uses `sessionStorage`; offline CareLink transfer manifests use `IndexedDB`.</p>
                <p><strong className="text-foreground">Account Deletion:</strong> Re-authenticated account deletion revokes sessions, removes stored documents, and de-identifies profile records in primary storage. Backup snapshots expire per configured retention windows.</p>
              </>
            )}

            {isAi && (
              <>
                <p><strong className="text-foreground">Not a Medical Device:</strong> AYUSETHU AI pipelines (OpenCV quality checks, WoundLens U-Net, DenseNet CXR research classifier, MedGemma adapter) are research and assistive visual-documentation tools only.</p>
                <p><strong className="text-foreground">No Autonomous Diagnosis:</strong> Outputs must never be treated as a diagnosis, emergency triage, rule-out, or prescription. All findings require qualified professional clinical review.</p>
                <p><strong className="text-foreground">Limitations:</strong> Model availability depends on validated datasets and configured credentials; unavailable models report explicit unavailable states without fabricated results.</p>
              </>
            )}

            {!isPrivacy && !isAi && (
              <>
                <p><strong className="text-foreground">Acceptable Use:</strong> Use synthetic or appropriately de-identified medical data for research demonstrations. Never upload unauthorised identifiable patient health records or executable/malicious files.</p>
                <p><strong className="text-foreground">Consent & Roles:</strong> Privileged clinical or facility roles require explicit backend verification and cannot be self-assigned.</p>
                <p><strong className="text-foreground">Governing Review:</strong> Production clinical deployment requires institutional ethics, security, and legal approval.</p>
              </>
            )}
          </PanelBody>
        </Panel>
      </div>
    </div>
  )
}
