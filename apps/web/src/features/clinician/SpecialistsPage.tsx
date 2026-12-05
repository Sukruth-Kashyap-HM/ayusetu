import * as React from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ExternalLink, ShieldAlert, Stethoscope, UserCheck } from 'lucide-react'
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel'
import { Button } from '@/components/ui/button'
import { Input, Label, NativeSelect } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { EmptyState, PageHeader } from '@/components/feedback/states'
import { qk, useSpecialists } from '@/services/queries'
import { api } from '@/services/api/endpoints'
import { describeError } from '@/services/api/client'
import { useSessionStore } from '@/stores/session'
import { toast } from 'sonner'

export function SpecialistsPage() {
  const qc = useQueryClient()
  const isDemo = useSessionStore((s) => s.isDemo)
  const specialists = useSpecialists()

  const [regNo, setRegNo] = React.useState('')
  const [spec, setSpec] = React.useState('Radiology')
  const [langs, setLangs] = React.useState('English, Kannada, Hindi')
  const [ctype, setCtype] = React.useState('async_review')
  const [submitting, setSubmitting] = React.useState(false)

  const onOnboard = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isDemo) {
      toast.info('Sign in with a real account to submit opt-in specialist onboarding.')
      return
    }
    setSubmitting(true)
    try {
      const res = await api.specialists.onboard({
        registration_number: regNo,
        specialisation: spec,
        languages: langs,
        consultation_type: ctype,
      })
      await qc.invalidateQueries({ queryKey: qk.specialists })
      toast.success(`Onboarding submitted (${res.verificationStatus}).`)
      setRegNo('')
    } catch (err) {
      toast.error(describeError(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Opt-In Specialist Directory"
        title="Verified Healthcare Specialists"
        description="Only opt-in clinicians with verified professional registration appear here. AYUSETHU never fabricates doctor availability or online status."
      />

      <div role="note" className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/50 px-4 py-3 text-xs text-muted-foreground">
        <ShieldAlert className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
        <span>
          A registered doctor is not automatically an AYUSETHU specialist. Appointments remain in <strong>requested</strong> status until the receiving clinician explicitly accepts.
        </span>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <Panel>
          <PanelHeader icon={<Stethoscope />} title="Participatory Specialists" />
          <PanelBody>
            {(specialists.data?.data ?? []).length === 0 ? (
              <EmptyState
                title="No verified opt-in specialists onboarded yet"
                description={
                  <div className="space-y-2 text-xs">
                    <p>When clinicians complete registration verification, they appear here for CareLink handoffs and appointments.</p>
                    <div className="flex flex-wrap justify-center gap-3 pt-1">
                      <a href="https://esanjeevani.mohfw.gov.in" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">
                        eSanjeevani National Telemedicine <ExternalLink className="size-3" />
                      </a>
                      <a href="https://nhm.gov.in" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">
                        NHM Public Directory <ExternalLink className="size-3" />
                      </a>
                    </div>
                  </div>
                }
              />
            ) : (
              <div className="space-y-3">
                {(specialists.data?.data ?? []).map((sp) => (
                  <div key={sp.id} className="flex items-center justify-between rounded-xl border border-border p-4 text-xs">
                    <div>
                      <p className="text-sm font-semibold">{sp.displayName}</p>
                      <p className="text-muted-foreground">{sp.specialisation} · {sp.languages} · {sp.consultationType}</p>
                    </div>
                    <Badge tone="success">{sp.verificationStatus}</Badge>
                  </div>
                ))}
              </div>
            )}
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader icon={<UserCheck />} title="Specialist Opt-In Onboarding" description="Requires administrative registration verification before listing." />
          <PanelBody>
            <form onSubmit={onOnboard} className="space-y-3 text-xs">
              <div className="space-y-1">
                <Label htmlFor="sp-reg">NMC / State Medical Council Registration No.</Label>
                <Input id="sp-reg" required value={regNo} onChange={(e) => setRegNo(e.target.value)} placeholder="e.g. KMC-XXXXX" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sp-spec">Specialisation</Label>
                <Input id="sp-spec" required value={spec} onChange={(e) => setSpec(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sp-lang">Languages</Label>
                <Input id="sp-lang" value={langs} onChange={(e) => setLangs(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sp-type">Consultation workflow</Label>
                <NativeSelect id="sp-type" value={ctype} onChange={(e) => setCtype(e.target.value)}>
                  <option value="async_review">Asynchronous imaging & wound review</option>
                  <option value="scheduled_teleconsult">Scheduled teleconsultation</option>
                </NativeSelect>
              </div>
              <Button type="submit" className="w-full" loading={submitting}>Submit verification request</Button>
            </form>
          </PanelBody>
        </Panel>
      </div>
    </div>
  )
}
