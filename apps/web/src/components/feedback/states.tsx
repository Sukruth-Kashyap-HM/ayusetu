import * as React from 'react'
import { useNavigate } from 'react-router'
import { AlertTriangle, FlaskConical, LogIn, PlugZap, ShieldAlert, Inbox, RefreshCw } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { describeError } from '@/services/api/client'
import { useSessionStore } from '@/stores/session'
import { useUiStore } from '@/stores/ui'

const HI_UI: Record<string, string> = {
  'Wound Check & Healing Tracker': 'घाव जांच और हीलिंग ट्रैकर',
  'Chest X-Ray, CT, MRI & Skin AI': 'छाती एक्स-रे, सीटी, एमआरआई और त्वचा AI',
  'Scan & DICOM Viewer': 'स्कैन और DICOM व्यूअर',
  'AYUSETHU Health Helper': 'आयुसेतु स्वास्थ्य सहायक',
  'My Encrypted Health Records': 'मेरे एन्क्रिप्टेड स्वास्थ्य रिकॉर्ड',
  'Doctors & Public Hospitals': 'डॉक्टर और सरकारी अस्पताल',
  'Government Health Schemes': 'सरकारी स्वास्थ्य योजनाएँ',
  'Hospital Hygiene & Conduct Grievance Portal': 'अस्पताल स्वच्छता और आचरण शिकायत पोर्टल',
  'AyuCard Offline QR Health Passport': 'आयुकार्ड ऑफ़लाइन QR स्वास्थ्य पासपोर्ट',
  'Privacy, Security & Legal Terms': 'गोपनीयता, सुरक्षा और कानूनी शर्तें',
  'Privacy, Security & Legal': 'गोपनीयता, सुरक्षा और कानूनी जानकारी',
  'Daily Checkups': 'दैनिक जांच',
  'Health Scans & AI': 'हेल्थ स्कैन और AI',
  'Encrypted Vault': 'एन्क्रिप्टेड वॉल्ट',
  'Verified Public Directory': 'सत्यापित सरकारी निर्देशिका',
  'Citizen Redressal': 'नागरिक शिकायत निवारण',
  'Portable Emergency Identity': 'आपातकालीन स्वास्थ्य पहचान',
}

const KN_UI: Record<string, string> = {
  'Wound Check & Healing Tracker': 'ಗಾಯ ಪರಿಶೀಲನೆ ಮತ್ತು ಗುಣಮುಖ ಟ್ರ್ಯಾಕರ್',
  'Chest X-Ray, CT, MRI & Skin AI': 'ಎದೆ ಎಕ್ಸ್-ರೇ, ಸಿಟಿ, ಎಂಆರ್‌ಐ ಮತ್ತು ಚರ್ಮದ AI',
  'Scan & DICOM Viewer': 'ಸ್ಕ್ಯಾನ್ ಮತ್ತು DICOM ವೀಕ್ಷಕ',
  'AYUSETHU Health Helper': 'ಆಯುಸೇತು ಆರೋಗ್ಯ ಸಹಾಯಕ',
  'My Encrypted Health Records': 'ನನ್ನ ಎನ್‌ಕ್ರಿಪ್ಟ್ ಮಾಡಿದ ಆರೋಗ್ಯ ದಾಖಲೆಗಳು',
  'Doctors & Public Hospitals': 'ವೈದ್ಯರು ಮತ್ತು ಸರ್ಕಾರಿ ಆಸ್ಪತ್ರೆಗಳು',
  'Government Health Schemes': 'ಸರ್ಕಾರಿ ಆರೋಗ್ಯ ಯೋಜನೆಗಳು',
  'Hospital Hygiene & Conduct Grievance Portal': 'ಆಸ್ಪತ್ರೆ ಸ್ವಚ್ಛತೆ ಮತ್ತು ವರ್ತನೆ ದೂರು ಪೋರ್ಟಲ್',
  'AyuCard Offline QR Health Passport': 'ಆಯುಕಾರ್ಡ್ ಆಫ್‌ಲೈನ್ QR ಆರೋಗ್ಯ ಪಾಸ್‌ಪೋರ್ಟ್',
  'Privacy, Security & Legal Terms': 'ಗೌಪ್ಯತೆ, ಭದ್ರತೆ ಮತ್ತು ಕಾನೂನು ನಿಯಮಗಳು',
  'Privacy, Security & Legal': 'ಗೌಪ್ಯತೆ, ಭದ್ರತೆ ಮತ್ತು ಕಾನೂನು',
  'Daily Checkups': 'ದೈನಂದಿನ ತಪಾಸಣೆ',
  'Health Scans & AI': 'ಆರೋಗ್ಯ ಸ್ಕ್ಯಾನ್ ಮತ್ತು AI',
  'Encrypted Vault': 'ಎನ್‌ಕ್ರಿಪ್ಟ್ ಮಾಡಿದ ವಾಲ್ಟ್',
  'Verified Public Directory': 'ಪರಿಶೀಲಿಸಿದ ಸರ್ಕಾರಿ ಪಟ್ಟಿ',
  'Citizen Redressal': 'ನಾಗರಿಕ ದೂರು ಪರಿಹಾರ',
  'Portable Emergency Identity': 'ತುರ್ತು ಆರೋಗ್ಯ ಗುರುತಿನ ಚೀಟಿ',
}

/** Marks content rendered from synthetic fixtures. */
export function DemoBadge({ className, label = 'Demo data' }: { className?: string; label?: string }) {
  return (
    <Badge tone="demo" className={className} title="Synthetic demonstration fixture — not real patient data or real system output">
      <FlaskConical aria-hidden />
      {label}
    </Badge>
  )
}

export function SourceBadge({ source, className }: { source?: 'api' | 'demo'; className?: string }) {
  if (source !== 'demo') return null
  return <DemoBadge className={className} />
}

/** Required safety wording from dossier §8. */
export function AIDisclaimer({ className, compact }: { className?: string; compact?: boolean }) {
  const locale = useUiStore((s) => s.locale)
  const lead =
    locale === 'hi'
      ? 'AI-सहायक शोध आउटपुट — योग्य डॉक्टर की समीक्षा आवश्यक है।'
      : locale === 'kn'
        ? 'AI-ಸಹಾಯದ ಸಂಶೋಧನಾ ವರದಿ — ಅರ್ಹ ವೈದ್ಯರ ಪರಿಶೀಲನೆ ಅಗತ್ಯವಿದೆ.'
        : 'AI-assisted research output — requires qualified professional review.'
  const rest =
    locale === 'hi'
      ? ' यह केवल संभावित संकेत हैं, अंतिम निदान या उपचार सलाह नहीं। आपात स्थिति में 108/112 पर कॉल करें।'
      : locale === 'kn'
        ? ' ಇವು ಸಂಭಾವ್ಯ ಸೂಚನೆಗಳು ಮಾತ್ರ; ಇದು ವೈದ್ಯಕೀಯ ರೋಗನಿರ್ಣಯ ಅಥವಾ ಚಿಕಿತ್ಸೆಯಲ್ಲ. ತುರ್ತು ಪರಿಸ್ಥಿತಿಯಲ್ಲಿ 108/112 ಗೆ ಕರೆ ಮಾಡಿ.'
        : ' Results are possible findings only. This is not a diagnosis, rule-out, triage decision or treatment recommendation.'
  return (
    <div role="note" className={cn('flex items-start gap-2.5 rounded-xl border border-warning/30 bg-warning/[0.07] text-warning', compact ? 'px-3 py-2 text-[11.5px]' : 'px-4 py-3 text-[13px]', className)}>
      <ShieldAlert className={cn('mt-0.5 shrink-0', compact ? 'size-3.5' : 'size-4')} aria-hidden />
      <p className="leading-relaxed">
        <strong className="font-semibold">{lead}</strong>
        {!compact && rest}
      </p>
    </div>
  )
}

export function ResearchPrototypeNotice({ className }: { className?: string }) {
  return <p className={cn('font-mono text-[10.5px] uppercase tracking-[0.18em] text-muted-foreground', className)}>Research prototype · Not for clinical use</p>
}

type StateProps = { title: string; description?: React.ReactNode; action?: React.ReactNode; className?: string; icon?: React.ReactNode }

function StateShell({ title, description, action, className, icon, tone }: StateProps & { tone: 'neutral' | 'warning' | 'danger' }) {
  const ring = { neutral: 'bg-muted text-muted-foreground', warning: 'bg-warning/10 text-warning', danger: 'bg-danger/10 text-danger' }[tone]
  return (
    <div className={cn('flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border-strong px-6 py-10 text-center', className)}>
      <div className={cn('grid size-12 place-items-center rounded-2xl [&_svg]:size-5', ring)}>{icon}</div>
      <div className="max-w-sm">
        <p className="font-semibold">{title}</p>
        {description && <div className="mt-1 text-sm text-muted-foreground">{description}</div>}
      </div>
      {action}
    </div>
  )
}

/** Service/model not connected — explicit, never faked. */
export function UnavailableState(props: StateProps) {
  return <StateShell icon={<PlugZap />} tone="warning" {...props} />
}

export function EmptyState(props: StateProps) {
  return <StateShell icon={props.icon ?? <Inbox />} tone="neutral" {...props} />
}

export function ErrorState({ error, onRetry, className, title = 'Could not load this information' }: { error: unknown; onRetry?: () => void; className?: string; title?: string }) {
  return (
    <StateShell
      icon={<AlertTriangle />}
      tone="danger"
      title={title}
      description={describeError(error)}
      className={className}
      action={
        onRetry && (
          <Button variant="outline" size="sm" onClick={onRetry}>
            <RefreshCw /> Try again
          </Button>
        )
      }
    />
  )
}

export function PageHeader({ eyebrow, title, description, actions, badge }: { eyebrow?: string; title: string; description?: React.ReactNode; actions?: React.ReactNode; badge?: React.ReactNode }) {
  const locale = useUiStore((s) => s.locale)
  const dict = locale === 'hi' ? HI_UI : locale === 'kn' ? KN_UI : null
  const localizedEyebrow = eyebrow && dict?.[eyebrow] ? dict[eyebrow] : eyebrow
  const localizedTitle = dict?.[title] ?? title
  return (
    <header className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        {localizedEyebrow && <p className="eyebrow mb-2">{localizedEyebrow}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-[1.65rem] font-semibold leading-tight tracking-tight md:text-3xl">{localizedTitle}</h1>
          {badge}
        </div>
        {description && <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}

/** Shown on live AI/DICOM pages when user is in Demo mode or lacks a backend JWT session. */
export function RequireLiveAuthNotice() {
  const accessToken = useSessionStore((s) => s.accessToken)
  const signOut = useSessionStore((s) => s.signOut)
  const navigate = useNavigate()

  if (accessToken) return null

  return (
    <div role="alert" className="flex flex-col gap-3 rounded-xl border border-danger/35 bg-danger/10 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-0.5">
        <p className="font-semibold text-danger">Sign in required to run live AI models</p>
        <p className="text-xs text-muted-foreground">
          You are currently in Demo mode or your session token expired. Sign in with your AYUSETHU account to run real PyTorch/ML inference and DICOM decoding.
        </p>
      </div>
      <Button
        size="sm"
        onClick={() => {
          signOut()
          navigate('/auth/login')
        }}
      >
        <LogIn /> Sign In to Run Live AI
      </Button>
    </div>
  )
}
