import * as React from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { QRCodeSVG } from 'qrcode.react'
import { Bot, CheckCircle2, Copy, HeartPulse, Printer, QrCode, Save, ShieldCheck, Stethoscope } from 'lucide-react'
import { Panel, PanelBody, PanelHeader, Mono } from '@/components/ui/panel'
import { Button } from '@/components/ui/button'
import { Input, Label } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { PageHeader, AIDisclaimer } from '@/components/feedback/states'
import { qk, useGoals, useHealthFacts, useMedications, useRecords } from '@/services/queries'
import { useSessionStore } from '@/stores/session'
import { useUiStore } from '@/stores/ui'
import { api } from '@/services/api/endpoints'
import { describeError } from '@/services/api/client'
import { toast } from 'sonner'

export function AyuCardPage() {
  const qc = useQueryClient()
  const user = useSessionStore((s) => s.user)
  const accessToken = useSessionStore((s) => s.accessToken)
  const locale = useUiStore((s) => s.locale)
  const facts = useHealthFacts()
  const meds = useMedications()
  const goals = useGoals()
  const records = useRecords()

  const [bloodGroup, setBloodGroup] = React.useState('O+')
  const [allergies, setAllergies] = React.useState('None known (update if allergic)')
  const [emergencyContact, setEmergencyContact] = React.useState('')
  const [primaryComplaint, setPrimaryComplaint] = React.useState('')
  const [brief, setBrief] = React.useState('')
  const [generatingBrief, setGeneratingBrief] = React.useState(false)
  const [savingCard, setSavingCard] = React.useState(false)
  const hydratedRef = React.useRef(false)

  React.useEffect(() => {
    const list = facts.data?.data ?? []
    if (!list.length || hydratedRef.current) return
    const bg = list.find((f) => f.label === 'AyuCard Blood Group')
    const al = list.find((f) => f.label === 'AyuCard Known Allergies')
    const em = list.find((f) => f.label === 'AyuCard Emergency Contact')
    if (bg) setBloodGroup(bg.value)
    if (al) setAllergies(al.value)
    if (em) setEmergencyContact(em.value)
    if (bg || al || em) hydratedRef.current = true
  }, [facts.data?.data])

  const saveCardToDatabase = async () => {
    if (!accessToken) {
      toast.info('Sign in with your account to save AyuCard details permanently in the database.')
      return
    }
    setSavingCard(true)
    try {
      const existing = facts.data?.data ?? []
      const entries = [
        { label: 'AyuCard Blood Group', value: bloodGroup.trim() || 'O+', fact_type: 'history' },
        { label: 'AyuCard Known Allergies', value: allergies.trim() || 'None known', fact_type: 'allergy' },
        { label: 'AyuCard Emergency Contact', value: emergencyContact.trim() || '108', fact_type: 'history' },
      ]
      for (const e of entries) {
        for (const old of existing.filter((f) => f.label === e.label)) {
          await api.health.deleteFact(old.id).catch(() => undefined)
        }
        await api.health.createFact({ fact_type: e.fact_type, label: e.label, value: e.value, user_consented: true })
      }
      await qc.invalidateQueries({ queryKey: qk.healthFacts })
      toast.success('AyuCard profile saved securely to PostgreSQL. It will reload automatically next login.')
    } catch (err) {
      toast.error(describeError(err))
    } finally {
      setSavingCard(false)
    }
  }

  const medList = (meds.data?.data ?? []).slice(0, 5)
  const factList = (facts.data?.data ?? []).slice(0, 5)
  const recCount = (records.data?.data ?? []).length
  const goalCount = (goals.data?.data ?? []).length

  const qrPayload = React.useMemo(
    () =>
      JSON.stringify({
        card: 'AYUSETHU-AyuCard-v1',
        name: user?.displayName ?? 'Patient',
        bloodGroup,
        allergies,
        emergencyPhone: emergencyContact || '108 (India Emergency)',
        meds: medList.map((m) => `${m.name} (${m.schedule})`),
        vaultRecords: recCount,
        generated: new Date().toISOString().slice(0, 10),
      }),
    [user?.displayName, bloodGroup, allergies, emergencyContact, medList, recCount],
  )

  const generateDoctorBrief = async () => {
    setGeneratingBrief(true)
    try {
      const medsText = medList.map((m) => `${m.name} - ${m.schedule}`).join('; ') || 'None recorded'
      const factsText = factList.map((f) => `${f.label}: ${f.value}`).join('; ') || 'None recorded'
      const res = await api.assistant.chat({
        message: `Prepare a short, structured Pre-Visit Doctor Handover Note (in both English and simple ${
          locale === 'kn' ? 'Kannada' : locale === 'hi' ? 'Hindi' : 'Kannada/Hindi'
        }) for a village patient visiting a Karnataka Govt/PHC doctor. Include Blood Group: ${bloodGroup}, Allergies: ${allergies}, Medications: ${medsText}, Saved Facts: ${factsText}, Current Concern: ${
          primaryComplaint || 'General health checkup & scan/wound review'
        }. Remind to show original encrypted scans at OPD.`,
        document_ids: [],
        ai_consent_confirmed: true,
        prefer_provider: 'groq',
        language: locale,
      })
      setBrief(res.reply)
      toast.success('Bilingual Doctor Pre-Visit Brief generated via Groq AI.')
    } catch (err) {
      toast.error(describeError(err))
    } finally {
      setGeneratingBrief(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="AyuCard · Offline Emergency QR & Doctor Pre-Visit Brief"
        title="AyuCard Emergency QR Health Passport"
        description="A portable, offline-scannable QR emergency card plus an AI bilingual doctor handover brief so rural patients never miss critical history at PHC or district hospital OPDs."
        badge={<Badge tone="primary">Hackathon Unique Feature</Badge>}
      />

      <AIDisclaimer compact />

      <div className="grid gap-6 lg:grid-cols-[1.05fr_1fr]">
        {/* Printable QR Card */}
        <Panel>
          <PanelHeader icon={<QrCode />} title="1. Offline Emergency QR Card" description="Scan with any phone camera — works even without hospital internet." />
          <PanelBody className="space-y-4">
            <div className="flex flex-col items-center gap-5 rounded-2xl border-2 border-primary/30 bg-gradient-to-br from-[#0B1628] to-[#13294B] p-6 text-white sm:flex-row">
              <div className="shrink-0 rounded-2xl bg-white p-3 shadow-lg">
                <QRCodeSVG value={qrPayload} size={156} level="M" />
              </div>
              <div className="min-w-0 flex-1 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-[#37D8C5]">AYUSETHU AYUCARD</span>
                  <Badge tone="danger">BLOOD: {bloodGroup}</Badge>
                </div>
                <p className="text-lg font-bold">{user?.displayName ?? 'AYUSETHU Patient'}</p>
                <p className="text-[#D6E7F2]">
                  <strong>Allergies:</strong> {allergies}
                </p>
                <p className="text-[#D6E7F2]">
                  <strong>Medications:</strong> {medList.map((m) => m.name).join(', ') || 'None listed'}
                </p>
                <p className="text-[#D6E7F2]">
                  <strong>Emergency Contact:</strong> {emergencyContact || 'Call 108 / 112'}
                </p>
                <p className="font-mono text-[10px] text-[#9DB4C7]">
                  Vault Records: {recCount} · Active Goals: {goalCount} · Always consult a qualified doctor
                </p>
              </div>
            </div>

            <div className="grid gap-3 text-xs sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="ayu-bg">Blood Group</Label>
                <Input id="ayu-bg" value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)} placeholder="e.g. O+, B+, AB+" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ayu-em">Family Emergency Phone</Label>
                <Input id="ayu-em" value={emergencyContact} onChange={(e) => setEmergencyContact(e.target.value)} placeholder="+91 98XXXXXXXX" />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="ayu-all">Known Allergies</Label>
                <Input id="ayu-all" value={allergies} onChange={(e) => setAllergies(e.target.value)} />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" loading={savingCard} onClick={saveCardToDatabase}>
                <Save /> Save Passport to Database
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => window.print()}>
                <Printer /> Print / Save Health Card
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  navigator.clipboard?.writeText(qrPayload)
                  toast.success('AyuCard emergency summary copied.')
                }}
              >
                <Copy /> Copy Card JSON
              </Button>
            </div>
          </PanelBody>
        </Panel>

        {/* Bilingual Doctor Pre-Visit Brief */}
        <Panel>
          <PanelHeader
            icon={<Stethoscope />}
            title="2. Bilingual Doctor Pre-Visit Brief"
            description="Translates your symptoms, medications & saved health facts into a clear sheet to show at your next clinic visit."
          />
          <PanelBody className="space-y-4 text-xs">
            <div className="space-y-1.5">
              <Label htmlFor="ayu-complaint">Main reason for today's doctor visit</Label>
              <Input
                id="ayu-complaint"
                value={primaryComplaint}
                onChange={(e) => setPrimaryComplaint(e.target.value)}
                placeholder="e.g. Persistent cough since 5 days / foot ulcer follow-up"
              />
            </div>

            <div className="rounded-xl border border-border bg-muted/30 p-3 space-y-1">
              <p className="font-semibold flex items-center gap-1.5">
                <HeartPulse className="size-3.5 text-primary" /> Auto-Included Profile Context
              </p>
              <p className="text-muted-foreground">• Active medications: <Mono>{medList.length}</Mono></p>
              <p className="text-muted-foreground">• Saved health facts: <Mono>{factList.length}</Mono></p>
              <p className="text-muted-foreground">• AES-256 Vault records: <Mono>{recCount}</Mono></p>
            </div>

            <Button type="button" className="w-full" loading={generatingBrief} onClick={generateDoctorBrief}>
              <Bot /> Generate Doctor Handover Brief (Groq AI)
            </Button>

            {brief && (
              <div className="space-y-2 rounded-xl border border-primary/30 bg-primary/5 p-4 leading-relaxed whitespace-pre-wrap">
                <p className="flex items-center gap-1.5 font-semibold text-primary">
                  <CheckCircle2 className="size-4" /> Doctor OPD Brief Ready
                </p>
                {brief}
                <div className="pt-2 flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      navigator.clipboard?.writeText(brief)
                      toast.success('Copied doctor brief.')
                    }}
                  >
                    <Copy /> Copy Brief
                  </Button>
                </div>
              </div>
            )}

            <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <ShieldCheck className="size-3.5 text-primary shrink-0" />
              Always visit a qualified PHC/District/Specialist doctor for examination and official prescription.
            </p>
          </PanelBody>
        </Panel>
      </div>
    </div>
  )
}
