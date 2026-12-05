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
  FileText,
  HeartHandshake,
  Landmark,
  Menu,
  Radio,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react'
import { Logo } from '@/components/glass/logo'
import { GlassThemeSwitch, ThemeCycleButton } from '@/components/glass/theme-toggle'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ResearchPrototypeNotice } from '@/components/feedback/states'
import { AnatomicalFrameSequence } from '@/components/visuals/AnatomicalFrameSequence'
import { useApplyTheme, usePrefersReducedMotion } from '@/hooks/use-media'
import { useSessionStore } from '@/stores/session'

gsap.registerPlugin(ScrollTrigger, useGSAP)

const ECOSYSTEM = [
  { name: 'CareLink', role: 'P0 Core Relay', icon: Radio, summary: 'Resumable chunked transfer engine, QR pairing, SHA-256 verification, and specialist acknowledgement.' },
  { name: 'WoundLens', role: 'Visual Documentation', icon: Camera, summary: 'OpenCV quality checks, guided framing, U-Net documentation workflow, and dated comparison.' },
  { name: 'HealthBridge', role: 'Encrypted Vault', icon: FileText, summary: 'AES-256-GCM envelope-encrypted storage for reports, prescriptions, imaging references, and revocable shares.' },
  { name: 'SchemeBridge', role: 'Public Support', icon: Landmark, summary: 'Source-backed catalogue of government healthcare schemes with official portal links and checklists.' },
  { name: 'CommunityCare', role: 'Continuity', icon: HeartHandshake, summary: 'Follow-up reminders, caregiver permissions, and grievance drafts linked to official portals.' },
  { name: 'Radiology AI & Review', role: 'Assistive Routing', icon: BrainCircuit, summary: 'OHIF / Cornerstone3D viewer boundary paired with versioned, provenance-tagged assistive AI.' },
] as const

export function LandingPage() {
  useApplyTheme()
  const reducedMotion = usePrefersReducedMotion()
  const sessionUser = useSessionStore((s) => s.user)
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false)

  const containerRef = React.useRef<HTMLDivElement>(null)
  const heroTriggerRef = React.useRef<HTMLElement>(null)
  const heartBloodRef = React.useRef<HTMLElement>(null)
  const lungsRef = React.useRef<HTMLElement>(null)
  const treeRef = React.useRef<HTMLElement>(null)

  useGSAP(
    () => {
      if (reducedMotion || !containerRef.current) return
      gsap.utils.toArray<HTMLElement>('[data-reveal]').forEach((el) => {
        gsap.fromTo(
          el,
          { opacity: 0, y: 24 },
          {
            opacity: 1,
            y: 0,
            duration: 0.7,
            ease: 'power3.out',
            scrollTrigger: { trigger: el, start: 'top 92%', once: true },
          },
        )
      })
    },
    { scope: containerRef, dependencies: [reducedMotion] },
  )

  const exploreTo = sessionUser ? '/app' : '/auth/login'

  return (
    <div ref={containerRef} className="relative min-h-screen bg-background text-foreground">
      {/* Floating Pill Glass Navigation */}
      <header className="sticky top-0 z-40 px-4 pt-3 md:px-8">
        <nav
          aria-label="Primary AYUSETHU navigation"
          className="glass-strong mx-auto flex max-w-7xl items-center justify-between gap-4 rounded-full bg-background/90 px-4 py-2.5 md:px-6"
        >
          <Link to="/" className="shrink-0 rounded-full focus-visible:outline-none">
            <Logo tagline />
          </Link>

          <div className="hidden items-center gap-7 text-sm font-medium text-muted-foreground lg:flex">
            <a href="#intelligence" className="transition-colors hover:text-foreground">Medical Intelligence</a>
            <a href="#respiratory" className="transition-colors hover:text-foreground">Imaging AI</a>
            <a href="#connectivity" className="transition-colors hover:text-foreground">Connectivity</a>
            <a href="#platform" className="transition-colors hover:text-foreground">Ecosystem</a>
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

          <div className="flex items-center gap-1.5 md:hidden">
            <ThemeCycleButton />
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              onClick={() => setMobileMenuOpen((v) => !v)}
            >
              {mobileMenuOpen ? <X /> : <Menu />}
            </Button>
          </div>
        </nav>

        {mobileMenuOpen && (
          <div className="glass-strong mx-auto mt-2 flex max-w-7xl flex-col gap-2 rounded-2xl p-4 md:hidden">
            <a href="#intelligence" onClick={() => setMobileMenuOpen(false)} className="rounded-xl px-3 py-2 text-sm font-medium hover:bg-muted">Medical Intelligence</a>
            <a href="#respiratory" onClick={() => setMobileMenuOpen(false)} className="rounded-xl px-3 py-2 text-sm font-medium hover:bg-muted">Imaging AI</a>
            <a href="#connectivity" onClick={() => setMobileMenuOpen(false)} className="rounded-xl px-3 py-2 text-sm font-medium hover:bg-muted">Connectivity</a>
            <a href="#platform" onClick={() => setMobileMenuOpen(false)} className="rounded-xl px-3 py-2 text-sm font-medium hover:bg-muted">Ecosystem</a>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Button variant="outline" size="sm" asChild><Link to="/auth/login">Sign In</Link></Button>
              <Button size="sm" asChild><Link to="/auth/signup">Get Started</Link></Button>
            </div>
          </div>
        )}
      </header>

      <main>
        {/* HERO — SEQUENCE 4 (Hyper-Realistic Living Heart + Glacier Atmosphere + Editorial Typography) */}
        <section ref={heroTriggerRef} className="glacier-atmosphere relative overflow-hidden px-5 pb-16 pt-10 md:px-10 md:pt-14">
          <div className="mx-auto max-w-7xl">
            {/* Editorial metadata strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
              <span>AYUSETHU ECOSYSTEM</span>
              <span>BRIDGING LIVES · CONNECTING CARE</span>
              <span>RESEARCH PROTOTYPE</span>
            </div>

            {/* Layered Typography + Overlapping Photorealistic Heart */}
            <div className="relative mt-8 flex min-h-[540px] flex-col items-center justify-center py-12 md:min-h-[660px] md:py-16">
              {/* Floating glass context pills in negative space (never fake vitals) */}
              <div className="glass mb-6 self-start rounded-full px-4 py-1.5 text-xs font-medium md:absolute md:left-2 md:top-0 md:mb-0">
                <span className="mr-2 inline-block size-2 rounded-full bg-primary" aria-hidden />
                Offline-first DICOM & SHA-256 relay
              </div>
              <div className="glass hidden rounded-full px-4 py-1.5 text-xs font-medium md:absolute md:bottom-0 md:right-2 md:flex md:items-center md:gap-2">
                <ShieldCheck className="size-3.5 text-primary" aria-hidden />
                AES-256-GCM Encrypted Health Vault
              </div>

              {/* Background Oversized Typography */}
              <h1 className="pointer-events-none relative z-10 text-center font-display text-[clamp(2.85rem,10vw,8.2rem)] font-semibold leading-[0.98] tracking-tight text-foreground/90">
                Healthcare.
                <br />
                <span className="text-foreground/75">Reconnected.</span>
              </h1>

              {/* Overlapping Anatomical Heart Sequence (Sequence 4) — stacked cleanly on mobile, layered on md+ */}
              <div className="relative z-20 mt-6 w-[min(92vw,520px)] md:-mt-16 md:w-[540px]">
                <AnatomicalFrameSequence
                  slug="living-heart"
                  triggerRef={heroTriggerRef}
                  className="aspect-[16/10] w-full rounded-3xl shadow-[0_32px_90px_-28px_rgba(11,23,42,0.38)] ring-1 ring-white/40"
                  caption="Illustrative living heart sequence · Not live patient data"
                />
              </div>

              {/* Hero CTAs below the composition */}
              <div className="relative z-20 mt-8 flex flex-col items-center text-center">
                <p className="max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                  Reliable medical-imaging handoffs over unreliable rural networks, paired with encrypted health records, source-backed schemes, and assistive AI.
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <Button size="lg" asChild>
                    <Link to={exploreTo}>
                      Explore Platform <ArrowRight />
                    </Link>
                  </Button>
                  <Button variant="secondary" size="lg" asChild>
                    <a href="#intelligence">
                      Discover How It Works <ArrowDown />
                    </a>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* CHAPTER 1 — SEQUENCE 1 (Heart & Blood · Dark Cardiovascular Intelligence) */}
        <section id="intelligence" ref={heartBloodRef} className="bg-[#060D1A] px-5 py-24 text-white md:px-10">
          <div className="mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-2">
            <div data-reveal className="space-y-5">
              <Badge tone="primary">Chapter 01 · Medical Intelligence</Badge>
              <h2 className="font-display text-3xl font-semibold tracking-tight sm:text-5xl">
                Modular AI routed safely for human clinical review.
              </h2>
              <p className="text-sm leading-relaxed text-[#9DB4C7] sm:text-base">
                Every model output carries version provenance, preprocessing metadata, uncertainty warnings, and mandatory review disclaimers. Core CareLink transfers continue even if AI services are offline.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-2 text-xs">
                {['Input validation', 'Modality routing', 'Task-specific model', 'Explainable findings', 'Specialist review'].map((step, idx, arr) => (
                  <React.Fragment key={step}>
                    <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1">{step}</span>
                    {idx < arr.length - 1 && <ArrowRight className="size-3 text-[#E4002B]" aria-hidden />}
                  </React.Fragment>
                ))}
              </div>
            </div>

            <div data-reveal>
              <AnatomicalFrameSequence
                slug="heart-blood"
                triggerRef={heartBloodRef}
                className="aspect-video w-full rounded-3xl border border-white/15 shadow-2xl"
                caption="Sequence 1 · Illustrative cardiovascular visualisation"
              />
            </div>
          </div>
        </section>

        {/* CHAPTER 2 — SEQUENCE 2 (Lungs & Oxygen Airflow · Respiratory & CXR AI) */}
        <section id="respiratory" ref={lungsRef} className="bg-background px-5 py-24 md:px-10">
          <div className="mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-2">
            <div data-reveal className="order-2 lg:order-1">
              <AnatomicalFrameSequence
                slug="lungs-airflow"
                triggerRef={lungsRef}
                className="aspect-video w-full rounded-3xl border border-border shadow-xl"
                caption="Sequence 2 · Illustrative respiratory airflow visualisation"
              />
            </div>

            <div data-reveal className="order-1 space-y-5 lg:order-2">
              <Badge tone="info">Chapter 02 · Respiratory & Imaging AI</Badge>
              <h2 className="font-display text-3xl font-semibold tracking-tight sm:text-5xl">
                Chest X-ray, CT/MRI & WoundLens without diagnostic overreach.
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                Radiographs are checked for quality before DenseNet-121 + Grad-CAM research routing. DICOM CT/MRI studies preserve Study, Series, and SOP Instance UIDs for standards-based OHIF / Cornerstone3D viewing.
              </p>
              <ul className="space-y-2 text-sm text-foreground/85">
                <li className="flex items-center gap-2"><CheckCircle2 className="size-4 text-primary" aria-hidden /> OpenCV blur, exposure & scale-marker pre-checks</li>
                <li className="flex items-center gap-2"><CheckCircle2 className="size-4 text-primary" aria-hidden /> U-Net wound documentation with explicit scale assumptions</li>
                <li className="flex items-center gap-2"><CheckCircle2 className="size-4 text-primary" aria-hidden /> Never fabricates diagnoses when weights or models are absent</li>
              </ul>
            </div>
          </div>
        </section>

        {/* CHAPTER 3 — SEQUENCE 3 (Anatomical Tree · CareLink & Connected Care) */}
        <section id="connectivity" ref={treeRef} className="bg-[#0B172A] px-5 py-24 text-white md:px-10">
          <div className="mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-2">
            <div data-reveal className="space-y-5">
              <Badge tone="warning">Chapter 03 · CareLink Offline-First Relay</Badge>
              <h2 className="font-display text-3xl font-semibold tracking-tight sm:text-5xl">
                Resumable handoffs built for weak rural networks.
              </h2>
              <p className="text-sm leading-relaxed text-[#9DB4C7] sm:text-base">
                Like interconnected neural and vascular pathways, CareLink bridges patients, rural clinics, and specialists via persisted IndexedDB manifests, idempotent chunks, WebRTC DataChannel fast paths, and whole-object SHA-256 verification.
              </p>
              <div className="grid grid-cols-2 gap-3 pt-2 text-xs">
                <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                  <p className="font-semibold text-white">Missing-chunk resume</p>
                  <p className="mt-1 text-[#9DB4C7]">Reconciles with server manifest after dropped links or browser refreshes.</p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                  <p className="font-semibold text-white">Verifiable receipt</p>
                  <p className="mt-1 text-[#9DB4C7]">Records SHA-256 match separately from specialist clinical review.</p>
                </div>
              </div>
            </div>

            <div data-reveal>
              <AnatomicalFrameSequence
                slug="anatomical-tree"
                triggerRef={treeRef}
                className="aspect-video w-full rounded-3xl border border-white/15 shadow-2xl"
                caption="Sequence 3 · Illustrative connected-care pathway visualisation"
              />
            </div>
          </div>
        </section>

        {/* CHAPTER 4 & 5 — ECOSYSTEM & IMPACT */}
        <section id="platform" className="mx-auto max-w-7xl px-5 py-24 md:px-10">
          <div data-reveal className="max-w-2xl">
            <p className="eyebrow">Connected Healthcare Ecosystem</p>
            <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              Six coordinated modules on one consent and audit layer.
            </h2>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {ECOSYSTEM.map((mod) => {
              const Icon = mod.icon
              return (
                <div key={mod.name} data-reveal className="surface-solid rounded-2xl p-6 transition-transform duration-300 hover:-translate-y-1">
                  <div className="mb-4 flex items-center justify-between">
                    <div className="grid size-10 place-items-center rounded-xl bg-accent text-secondary">
                      <Icon className="size-5" aria-hidden />
                    </div>
                    <Badge tone="neutral">{mod.role}</Badge>
                  </div>
                  <h3 className="font-display text-lg font-semibold">{mod.name}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{mod.summary}</p>
                </div>
              )
            })}
          </div>

          <div data-reveal className="glacier-atmosphere mt-16 rounded-3xl border border-border p-8 md:p-12">
            <div className="flex items-center gap-2 text-xs font-semibold text-primary">
              <Sparkles className="size-4" aria-hidden /> AYUSETHU — Bridging Lives. Connecting Care.
            </div>
            <p className="mt-4 max-w-3xl font-display text-2xl font-semibold tracking-tight sm:text-4xl">
              “Healthcare should not depend on where you live or how much money you have.”
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button size="lg" asChild>
                <Link to="/auth/signup">
                  Begin Your Healthcare Journey <ArrowRight />
                </Link>
              </Button>
              <Button variant="outline" size="lg" asChild>
                <Link to="/auth/login">Sign In / Explore Workspace</Link>
              </Button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-background px-5 py-10 md:px-10">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-6 md:flex-row md:items-center">
          <div>
            <Logo tagline />
            <p className="mt-2 max-w-md text-xs text-muted-foreground">
              AYUSETHU — Reliable, Auditable, Distributed Healthcare & Medical-Imaging Relay. Preserving the baseline RAD-RELAY engineering architecture.
            </p>
            <ResearchPrototypeNotice className="mt-3" />
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs text-muted-foreground">
            <Link to="/legal/terms" className="hover:text-foreground">Terms</Link>
            <Link to="/legal/privacy" className="hover:text-foreground">Privacy Policy</Link>
            <Link to="/legal/ai-limitations" className="hover:text-foreground">AI Limitations</Link>
            <Link to="/auth/login" className="hover:text-foreground">Sign In</Link>
            <Activity className="size-3.5 text-primary" aria-hidden />
          </div>
        </div>
      </footer>
    </div>
  )
}
