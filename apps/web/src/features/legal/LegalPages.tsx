import { Link, useLocation } from 'react-router'
import { ArrowLeft, PhoneCall, ShieldAlert, Stethoscope } from 'lucide-react'
import { Logo } from '@/components/glass/logo'
import { Panel, PanelBody } from '@/components/ui/panel'

export function LegalPage() {
  const { pathname } = useLocation()
  const isPrivacy = pathname.includes('privacy')
  const isAi = pathname.includes('ai-limitations')

  const title = isPrivacy ? 'Privacy & DPDP Data Retention Policy' : isAi ? 'Medical AI Limitations & Mandatory Doctor Review' : 'Terms and Conditions & Acceptable Use'

  return (
    <div className="min-h-screen bg-background px-5 py-10 text-foreground md:px-10">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between">
          <Logo tagline />
          <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline">
            <ArrowLeft className="size-3.5" /> Back to AYUSETHU
          </Link>
        </div>

        <div role="note" className="flex items-start gap-2.5 rounded-xl border border-danger/40 bg-danger/10 p-4 text-xs text-danger">
          <Stethoscope className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            <strong>Mandatory Doctor Visit & Emergency Advisory:</strong> AYUSETHU is an educational & assistive screening tool only — NOT a licensed medical device or doctor substitute. You MUST consult a qualified registered medical practitioner before acting on any AI score, heatmap, or text summary. For emergencies in India, call <strong>108</strong> (Ambulance) or <strong>112</strong> immediately.
          </span>
        </div>

        <div role="note" className="flex items-start gap-2.5 rounded-xl border border-warning/35 bg-warning/10 p-4 text-xs text-warning">
          <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            <strong>DPDP & Prototype Notice:</strong> Designed with Digital Personal Data Protection (DPDP Act 2023) & Telemedicine Practice Guidelines principles (explicit consent, purpose-limited sharing, local AES-256-GCM encryption, and 1-click erasure). Production hospital rollout requires institutional ethics board & statutory legal sign-off.
          </span>
        </div>

        <Panel>
          <PanelBody className="space-y-4 text-sm leading-relaxed text-muted-foreground">
            <h1 className="font-display text-2xl font-semibold text-foreground">{title}</h1>

            {isPrivacy && (
              <>
                <p><strong className="text-foreground">1. Purpose-Limited Storage (DPDP Section 6):</strong> AYUSETHU collects only explicitly consented profile details, health goals, medication reminders, encrypted Document Vault objects (wrapped by AES-256-GCM DEK/KEK), and immutable SHA-256 audit events.</p>
                <p><strong className="text-foreground">2. Ephemeral AI Processing:</strong> Health Helper chat history lives in server RAM TTL memory only and is wiped on clear, logout, or timeout. When you select a Vault document for Health Helper, it is decrypted strictly in RAM for that response and never written unencrypted to disk.</p>
                <p><strong className="text-foreground">3. Your Control & Erasure Rights:</strong> You may download decrypted originals at any time, grant or instantly revoke temporary document shares, or permanently delete your account and stored documents from Privacy & Security.</p>
              </>
            )}

            {isAi && (
              <>
                <p><strong className="text-foreground">1. Screening & Visual Research Aid Only:</strong> DenseNet-121, ResNet-18, WoundUNet, RandomForest/HGB, PyTorch MLP, OpenCV quality checks, and Groq language explanations output statistical probabilities, not clinical diagnoses.</p>
                <p><strong className="text-foreground">2. Mandatory Clinician Verification:</strong> Always show downloaded scans, wound photos, or AyuCard summaries to a qualified doctor at a Primary Health Centre (PHC), district hospital, or verified specialist desk before starting or stopping any medication.</p>
                <p><strong className="text-foreground">3. No Automated Rule-Out:</strong> False positives and false negatives can occur due to lighting, image resolution, or atypical anatomy.</p>
              </>
            )}

            {!isPrivacy && !isAi && (
              <>
                <p><strong className="text-foreground">1. Informed Patient Responsibility & Doctor Visits:</strong> By using AYUSETHU, you acknowledge that all outputs are preliminary research assistance and agree to seek qualified clinical evaluation for symptoms, wounds, or abnormal imaging.</p>
                <p><strong className="text-foreground">2. Acceptable & Ethical Use:</strong> Upload only documents you own or are legally authorised to manage. Executable scripts, spoofed registrations, or automated scraping are strictly prohibited and logged.</p>
                <p><strong className="text-foreground">3. Zero Medical Liability Limitation:</strong> Developers and academic contributors provide this prototype as-is for healthcare accessibility research without clinical warranty; medical decisions remain solely between patient and licensed practitioner.</p>
                <p><strong className="text-foreground">4. Grievance Redressal & Helpline:</strong> Report hospital hygiene, overcharging, or staff misbehaviour via Citizen Grievances or Karnataka Helpline <PhoneCall className="inline size-3.5" /> <strong>104</strong> / Tele-MANAS <strong>14416</strong>.</p>
              </>
            )}
          </PanelBody>
        </Panel>
      </div>
    </div>
  )
}
