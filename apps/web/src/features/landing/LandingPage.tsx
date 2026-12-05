import * as React from 'react'
import { Link } from 'react-router'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useGSAP } from '@gsap/react'
import {
  Activity,
  ArrowDown,
  ArrowRight,
  BrainCircuit,
  Camera,
  CheckCircle2,
  FileSearch,
  FileText,
  FolderLock,
  HeartHandshake,
  Landmark,
  Layers,
  Menu,
  Network,
  Radio,
  ScanLine,
  ShieldCheck,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react'
import { Logo } from '@/components/glass/logo'
import { GlassThemeSwitch } from '@/components/glass/theme-toggle'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ResearchPrototypeNotice } from '@/components/feedback/states'
import { CoreCanvasBoundary } from '@/scenes/CoreCanvasBoundary'
import { useApplyTheme, usePrefersReducedMotion } from '@/hooks/use-media'
import { useSessionStore } from '@/stores/session'

gsap.registerPlugin(ScrollTrigger, useGSAP)

const PROBLEMS = [
  {
    icon: Activity,
    title: 'Limited specialist access',
    body: 'Rural and taluk facilities frequently wait on distant radiologists and specialists to review complex imaging studies.',
  },
  {
    icon: WifiOff,
    title: 'Unreliable connectivity',
    body: 'Large CT, MRI, and radiograph studies stall or restart mid-upload when cellular or broadband links drop.',
  },
  {
    icon: FolderLock,
    title: 'Fragmented medical records',
    body: 'Discharge summaries, prescriptions, wound photos, and DICOM studies are scattered across paper files and phones.',
  },
  {
    icon: Landmark,
    title: 'Support discovery gaps',
    body: 'Patients and families struggle to find public healthcare programmes, checklists, and verified official portals.',
  },
] as const

const INTELLIGENCE_CARDS = [
  {
    tag: 'Chest X-ray',
    title: '2D radiograph routing & quality checks',
    detail: 'Identifies CR/DX inputs, runs quality checks, and routes to a task-specific classifier only when validated.',
    icon: ScanLine,
  },
  {
    tag: 'WoundLens',
    title: 'Visible wound segmentation',
    detail: 'OpenCV + U-Net documentation workflow with scale-reference guidance — visual tracking, never autonomous diagnosis.',
    icon: Camera,
  },
  {
    tag: 'CT / MRI',
    title: 'Multi-series volumetric context',
    detail: 'Preserves Study, Series, and SOP Instance UIDs via Orthanc & MONAI bundles when modality and anatomy align.',
    icon: Layers,
  },
  {
    tag: 'Medical OCR',
    title: 'Document understanding & grounding',
    detail: 'Extracts dates, facility names, and report text with user-editable fields and source-grounded MedGemma summaries.',
    icon: FileSearch,
  },
] as const

const CONNECTIVITY_STEPS = [
  { step: '01', title: 'Interrupted connectivity', note: 'Link drops mid-upload; no data is silently discarded.' },
  { step: '02', title: 'Local offline queue', note: 'Manifest and pending chunks persist in IndexedDB across browser refreshes.' },
  { step: '03', title: 'Resumable transfer', note: 'On reconnect, client reconciles manifest and sends only missing chunks.' },
  { step: '04', title: 'SHA-256 verification', note: 'Whole-object digest confirms byte integrity against expected manifest hash.' },
  { step: '05', title: 'Specialist acknowledgement', note: 'Authenticated recipient records receipt separately from clinical review.' },
] as const

const ECOSYSTEM = [
  {
    name: 'CareLink',
    role: 'P0 Core Relay',
    icon: Radio,
    summary: 'Resumable chunked transfer engine, QR time-limited pairing, SHA-256 verification, and auditable specialist acknowledgement.',
  },
  {
    name: 'WoundLens',
    role: 'Visual Documentation',
    icon: Camera,
    summary: 'Guided camera capture, scale-reference framing, quality feedback, segmentation overlay comparison, and dated timelines.',
  },
  {
    name: 'HealthBridge',
    role: 'Document Vault',
    icon: FileText,
    summary: 'Private vault for reports, prescriptions, and imaging links with OCR extraction, timeline history, and revocable consent grants.',
  },
  {
    name: 'SchemeBridge',
    role: 'Public Support',
    icon: Landmark,
    summary: 'Source-backed catalogue of government healthcare schemes with plain-language summaries, checklists, and official portal links.',
  },
  {
    name: 'CommunityCare',
    role: 'Continuity',
    icon: HeartHandshake,
    summary: 'Follow-up reminders, scoped caregiver and community health worker access, and structured hospital/hygiene grievance drafts.',
  },
  {
    name: 'Radiology AI & Review',
    role: 'Assistive Routing',
    icon: BrainCircuit,
    summary: 'Standards-aligned OHIF/Cornerstone3D viewer boundary paired with versioned, provenance-tagged assistive AI review.',
  },
] as const

const INTENDED_IMPACT = [
  'Improved access to specialist review across rural and district care pathways.',
  'Consistent, dated wound documentation ready for clinician inspection.',
  'Verifiable medical-image handoffs that survive unstable networks without losing DICOM context.',
  'Clearer discovery of public healthcare support programmes with official source references.',
  'Better organisation of fragmented reports, prescriptions, and follow-up schedules.',
]

export function LandingPage() {
  const containerRef = React.useRef<HTMLDivElement>(null)
  const progressRef = React.useRef(0)
  const resolvedTheme = useApplyTheme()
  const reducedMotion = usePrefersReducedMotion()
  const sessionUser = useSessionStore((s) => s.user)
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false)

  useGSAP(
    () => {
      if (reducedMotion || !containerRef.current) return

      ScrollTrigger.create({
        trigger: containerRef.current,
        start: 'top top',
        end: 'bottom bottom',
        scrub: 0.45,
        onUpdate: (self) => {
          progressRef.current = self.progress
        },
      })

      gsap.utils.toArray<HTMLElement>('[data-reveal]').forEach((el) => {
        gsap.fromTo(
          el,
          { opacity: 0, y: 26 },
          {
            opacity: 1,
            y: 0,
            duration: 0.75,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: el,
              start: 'top 95%',
              once: true,
            },
          },
        )
      })
    },
    { scope: containerRef, dependencies: [reducedMotion] },
  )

  const exploreTo = sessionUser ? '/app' : '/auth/login'

  return (
    <div ref={containerRef} className="relative min-h-screen bg-background text-foreground selection:bg-aurora/30">
      {/* Subtle fixed background mesh + WebGL Medical Intelligence Core */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden>
        <div className="grid-fade absolute inset-0 opacity-60" />
        <div className="absolute -left-32 top-[-12%] size-[520px] rounded-full bg-[radial-gradient(circle,color-mix(in_oklab,var(--rr-aurora)_16%,transparent),transparent_68%)] blur-3xl" />
        <div className="absolute -right-24 bottom-[-10%] size-[480px] rounded-full bg-[radial-gradient(circle,color-mix(in_oklab,var(--rr-electric)_15%,transparent),transparent_68%)] blur-3xl" />
        <div className="absolute inset-0 md:left-[32%]">
          <CoreCanvasBoundary progressRef={progressRef} isDark={resolvedTheme === 'dark'} />
        </div>
        {/* Readability vignette so foreground typography stays razor-sharp */}
        <div className="absolute inset-0 bg-gradient-to-r from-background/95 via-background/82 to-background/60 md:via-background/50 md:to-transparent" />
      </div>

      {/* Transparent Liquid-Glass Top Navigation */}
      <header className="sticky top-0 z-40 px-4 pt-3 md:px-8">
        <nav
          aria-label="Primary landing navigation"
          className="glass-strong mx-auto flex max-w-7xl items-center justify-between gap-4 rounded-full bg-background/92 px-4 py-2.5 md:px-6"
        >
          <Link to="/" className="shrink-0 rounded-full focus-visible:outline-none">
            <Logo />
          </Link>

          <div className="hidden items-center gap-7 text-sm font-medium text-muted-foreground lg:flex">
            <a href="#platform" className="transition-colors hover:text-foreground">
              Platform
            </a>
            <a href="#technology" className="transition-colors hover:text-foreground">
              Technology
            </a>
            <a href="#impact" className="transition-colors hover:text-foreground">
              Impact
            </a>
            <a href="#about" className="transition-colors hover:text-foreground">
              About
            </a>
          </div>

          <div className="hidden items-center gap-3 md:flex">
            <GlassThemeSwitch />
            <Button variant="ghost" size="sm" asChild>
              <Link to="/auth/login">Sign In</Link>
            </Button>
            <Button size="sm" asChild>
              <Link to="/auth/signup">Get Started</Link>
            </Button>
          </div>

          <div className="flex items-center gap-2 md:hidden">
            <GlassThemeSwitch />
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((v) => !v)}
            >
              {mobileMenuOpen ? <X /> : <Menu />}
            </Button>
          </div>
        </nav>

        {mobileMenuOpen && (
          <div className="glass-strong mx-auto mt-2 flex max-w-7xl flex-col gap-2 rounded-2xl p-4 md:hidden">
            <a href="#platform" onClick={() => setMobileMenuOpen(false)} className="rounded-xl px-3 py-2 text-sm font-medium hover:bg-muted">
              Platform
            </a>
            <a href="#technology" onClick={() => setMobileMenuOpen(false)} className="rounded-xl px-3 py-2 text-sm font-medium hover:bg-muted">
              Technology
            </a>
            <a href="#impact" onClick={() => setMobileMenuOpen(false)} className="rounded-xl px-3 py-2 text-sm font-medium hover:bg-muted">
              Impact
            </a>
            <a href="#about" onClick={() => setMobileMenuOpen(false)} className="rounded-xl px-3 py-2 text-sm font-medium hover:bg-muted">
              About
            </a>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Button variant="outline" size="sm" asChild>
                <Link to="/auth/login">Sign In</Link>
              </Button>
              <Button size="sm" asChild>
                <Link to="/auth/signup">Get Started</Link>
              </Button>
            </div>
          </div>
        )}
      </header>

      <main className="relative z-10">
        {/* HERO SECTION */}
        <section className="mx-auto flex min-h-[calc(100dvh-5rem)] max-w-7xl flex-col justify-center px-5 py-16 md:px-10">
          <div className="max-w-2xl">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3.5 py-1 text-xs font-medium text-primary">
              <Sparkles className="size-3.5" aria-hidden />
              Reliable, Auditable, Distributed Radiology Relay
            </div>

            <h1 className="font-display text-5xl font-semibold tracking-tight sm:text-6xl lg:text-7xl">
              RAD<span className="text-primary">·</span>RELAY
            </h1>
            <p className="mt-3 font-display text-2xl font-medium tracking-tight text-gradient sm:text-4xl">
              Care Without Boundaries.
            </p>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              AI-powered medical imaging, secure connectivity and accessible healthcare support. Built so a medical-imaging handoff remains verifiable even when the network is not.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button size="lg" asChild>
                <Link to={exploreTo}>
                  Explore Platform <ArrowRight />
                </Link>
              </Button>
              <Button variant="secondary" size="lg" asChild>
                <a href="#problem">
                  Discover How It Works <ArrowDown />
                </a>
              </Button>
            </div>

            <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="size-4 text-primary" aria-hidden /> Resumable SHA-256 chunks
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Layers className="size-4 text-secondary" aria-hidden /> DICOM study/series preserved
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="size-4 text-success" aria-hidden /> Human-in-the-loop review
              </span>
            </div>
          </div>
        </section>

        {/* CHAPTER 1 — THE HUMAN PROBLEM */}
        <section id="problem" className="mx-auto max-w-7xl px-5 py-24 md:px-10">
          <div data-reveal className="max-w-2xl">
            <p className="eyebrow">Chapter 01 · The Human Problem</p>
            <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              When care stalls between facilities, patients wait in uncertainty.
            </h2>
            <p className="mt-3 text-muted-foreground">
              The operational gap in underserved regions is not simply needing a health chatbot — it is that critical imaging handoffs fail silently on weak links while patient records remain fragmented.
            </p>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:max-w-4xl">
            {PROBLEMS.map((item) => {
              const Icon = item.icon
              return (
                <div key={item.title} data-reveal className="glass rounded-2xl p-6">
                  <div className="mb-4 grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
                    <Icon className="size-5" aria-hidden />
                  </div>
                  <h3 className="font-display text-lg font-semibold">{item.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{item.body}</p>
                </div>
              )
            })}
          </div>
        </section>

        {/* CHAPTER 2 — MEDICAL INTELLIGENCE */}
        <section id="technology" className="mx-auto max-w-7xl px-5 py-24 md:px-10">
          <div data-reveal className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="eyebrow">Chapter 02 · Medical Intelligence</p>
              <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
                Modular, task-specific AI routed safely for human review.
              </h2>
              <p className="mt-3 text-muted-foreground">
                AI is strictly optional and assistive: core imaging transfer completes even when every model is offline.
              </p>
            </div>
            <Badge tone="warning">Conceptual illustration · Not a diagnosis</Badge>
          </div>

          {/* Workflow strip */}
          <div data-reveal className="glass mt-8 flex flex-wrap items-center gap-2 rounded-2xl p-4 text-xs font-medium sm:text-sm">
            {['Medical input', 'Modality identification', 'Specialised AI model', 'Explainable findings', 'Professional review'].map(
              (stage, i, arr) => (
                <React.Fragment key={stage}>
                  <span className="rounded-full border border-border-strong bg-background/60 px-3 py-1">{stage}</span>
                  {i < arr.length - 1 && <ArrowRight className="size-3.5 shrink-0 text-primary" aria-hidden />}
                </React.Fragment>
              ),
            )}
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {INTELLIGENCE_CARDS.map((card) => {
              const Icon = card.icon
              return (
                <div key={card.tag} data-reveal className="surface-solid rounded-2xl p-5">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="grid size-9 place-items-center rounded-xl bg-secondary/10 text-secondary">
                      <Icon className="size-4" aria-hidden />
                    </span>
                    <Badge tone="neutral">{card.tag}</Badge>
                  </div>
                  <h3 className="font-display text-base font-semibold">{card.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{card.detail}</p>
                </div>
              )
            })}
          </div>
        </section>

        {/* CHAPTER 3 — CONNECTIVITY */}
        <section className="mx-auto max-w-7xl px-5 py-24 md:px-10">
          <div data-reveal className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="eyebrow">Chapter 03 · Offline-First Connectivity</p>
              <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
                Built to survive dropped connections and browser refreshes.
              </h2>
              <p className="mt-3 text-muted-foreground">
                Every study receives a persisted transfer manifest and per-chunk SHA-256 verification before receipt is acknowledged.
              </p>
            </div>
            <Badge tone="info">Explanatory visualisation</Badge>
          </div>

          <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {CONNECTIVITY_STEPS.map((item) => (
              <div key={item.step} data-reveal className="glass rounded-2xl p-5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-primary">{item.step}</span>
                  <Network className="size-4 text-muted-foreground" aria-hidden />
                </div>
                <h3 className="mt-3 font-display text-base font-semibold">{item.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{item.note}</p>
              </div>
            ))}
          </div>
        </section>

        {/* CHAPTER 4 — HEALTHCARE ECOSYSTEM */}
        <section id="platform" className="mx-auto max-w-7xl px-5 py-24 md:px-10">
          <div data-reveal className="max-w-2xl">
            <p className="eyebrow">Chapter 04 · Connected Healthcare Ecosystem</p>
            <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              Six coordinated modules on one consent and audit layer.
            </h2>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {ECOSYSTEM.map((mod) => {
              const Icon = mod.icon
              return (
                <div key={mod.name} data-reveal className="glass rounded-2xl p-6 transition-transform duration-300 hover:-translate-y-1">
                  <div className="mb-4 flex items-center justify-between">
                    <div className="grid size-10 place-items-center rounded-xl bg-primary/12 text-primary">
                      <Icon className="size-5" aria-hidden />
                    </div>
                    <Badge tone="primary">{mod.role}</Badge>
                  </div>
                  <h3 className="font-display text-lg font-semibold">{mod.name}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{mod.summary}</p>
                </div>
              )
            })}
          </div>
        </section>

        {/* CHAPTER 5 — SOCIAL & MEDICAL IMPACT */}
        <section id="impact" className="mx-auto max-w-7xl px-5 py-24 md:px-10">
          <div data-reveal className="glass-strong glow-border rounded-3xl p-8 md:p-12">
            <p className="eyebrow">Chapter 05 · Intended Social & Medical Impact</p>
            <h2 className="mt-2 max-w-3xl font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              Designed around measurable operational reliability — without unproven clinical claims.
            </h2>

            <ul className="mt-8 grid gap-3 sm:grid-cols-2">
              {INTENDED_IMPACT.map((line) => (
                <li key={line} className="flex items-start gap-2.5 text-sm text-foreground/90">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                  <span>{line}</span>
                </li>
              ))}
            </ul>

            <div className="mt-10 border-t border-border pt-8">
              <p className="font-display text-xl font-medium tracking-tight sm:text-2xl">
                “Healthcare should not depend on where you live or how much money you have.”
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Button size="lg" asChild>
                  <Link to="/auth/signup">
                    Begin Your Healthcare Journey <ArrowRight />
                  </Link>
                </Button>
                <Button variant="outline" size="lg" asChild>
                  <Link to="/auth/login">Open Demo Workspace</Link>
                </Button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer id="about" className="relative z-10 border-t border-border bg-background/80 px-5 py-10 backdrop-blur-md md:px-10">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-6 md:flex-row md:items-center">
          <div>
            <Logo />
            <p className="mt-2 max-w-md text-xs text-muted-foreground">
              RAD-RELAY — Reliable, Auditable, Distributed Radiology Relay. Frontend architecture built to integrate with FastAPI, Firebase Auth, Neon PostgreSQL, Orthanc, and OHIF / Cornerstone3D.
            </p>
            <ResearchPrototypeNotice className="mt-3" />
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
            <Link to="/auth/login" className="hover:text-foreground">
              Sign In
            </Link>
            <Link to="/auth/signup" className="hover:text-foreground">
              Create Account
            </Link>
            <Link to="/app" className="hover:text-foreground">
              Dashboard
            </Link>
            <GlassThemeSwitch />
          </div>
        </div>
      </footer>
    </div>
  )
}
