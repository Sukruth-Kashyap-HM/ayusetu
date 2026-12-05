import * as React from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Building2, ExternalLink, Heart, Search, ShieldAlert, Stethoscope, UserCheck } from 'lucide-react'
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel'
import { Button } from '@/components/ui/button'
import { Input, Label, NativeSelect } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Tabs } from '@/components/ui/primitives'
import { EmptyState, PageHeader } from '@/components/feedback/states'
import { qk, useFavoriteSpecialists, useHospitals, useSpecialists } from '@/services/queries'
import { api } from '@/services/api/endpoints'
import { describeError } from '@/services/api/client'
import { useSessionStore } from '@/stores/session'
import { toast } from 'sonner'

export function SpecialistsPage() {
  const qc = useQueryClient()
  const isDemo = useSessionStore((s) => s.isDemo)
  const [tab, setTab] = React.useState('hospitals')

  const [searchQ, setSearchQ] = React.useState('')
  const [specFilter, setSpecFilter] = React.useState('')
  const [langFilter, setLangFilter] = React.useState('')
  const [stateFilter, setStateFilter] = React.useState('')

  const specialists = useSpecialists({ q: searchQ, specialisation: specFilter, language: langFilter })
  const favorites = useFavoriteSpecialists()
  const hospitals = useHospitals({ q: searchQ, state: stateFilter })

  const [regNo, setRegNo] = React.useState('')
  const [spec, setSpec] = React.useState('Radiology')
  const [langs, setLangs] = React.useState('English, Kannada, Hindi')
  const [ctype, setCtype] = React.useState('async_review')
  const [submitting, setSubmitting] = React.useState(false)

  const favIds = new Set(favorites.data?.data ?? [])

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
      await qc.invalidateQueries({ queryKey: ['specialists'] })
      toast.success(`Onboarding submitted (${res.verificationStatus}). An administrator must verify your registration before listing.`)
      setRegNo('')
    } catch (err) {
      toast.error(describeError(err))
    } finally {
      setSubmitting(false)
    }
  }

  const toggleFav = async (spId: string) => {
    if (isDemo) return toast.info('Sign in to save favourite specialists.')
    try {
      if (favIds.has(spId)) {
        await api.specialists.unfavorite(spId)
      } else {
        await api.specialists.favorite(spId)
      }
      await qc.invalidateQueries({ queryKey: qk.favoriteSpecialists })
    } catch (err) {
      toast.error(describeError(err))
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Grounded Provider & Hospital Discovery"
        title="Verified Specialists & Public Healthcare Institutions"
        description="Official Indian public hospital portals with checked source timestamps, plus opt-in specialists verified through registration review. No fabricated doctors, phone numbers, or live bed counts."
      />

      <div role="note" className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/50 px-4 py-3 text-xs text-muted-foreground">
        <ShieldAlert className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
        <span>
          Hospital entries cite verified `.gov.in` / `.edu` / `.ac.in` portals for real booking schedules. User-submitted specialist profiles stay hidden until verified by a facility administrator.
        </span>
      </div>

      {/* Filters */}
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" />
          <Input className="pl-9" value={searchQ} onChange={(e) => setSearchQ(e.target.value)} placeholder="Search hospital, speciality, or clinician…" />
        </div>
        {tab === 'hospitals' ? (
          <NativeSelect value={stateFilter} onChange={(e) => setStateFilter(e.target.value)}>
            <option value="">All states & national</option>
            <option value="Karnataka">Karnataka</option>
            <option value="Delhi">Delhi</option>
            <option value="Chandigarh">Chandigarh</option>
            <option value="Puducherry">Puducherry</option>
          </NativeSelect>
        ) : (
          <>
            <Input value={specFilter} onChange={(e) => setSpecFilter(e.target.value)} placeholder="Filter speciality…" />
            <Input value={langFilter} onChange={(e) => setLangFilter(e.target.value)} placeholder="Filter language…" />
          </>
        )}
      </div>

      <Tabs
        value={tab}
        onValueChange={setTab}
        layoutId="specialists-tabs"
        items={[
          { value: 'hospitals', label: `Public Hospitals (${(hospitals.data?.data ?? []).length})`, icon: <Building2 /> },
          { value: 'specialists', label: `Opt-In Specialists (${(specialists.data?.data ?? []).length})`, icon: <Stethoscope /> },
          { value: 'onboard', label: 'Specialist Onboarding', icon: <UserCheck /> },
        ]}
      />

      {tab === 'hospitals' && (
        <div className="grid gap-4 md:grid-cols-2">
          {(hospitals.data?.data ?? []).length === 0 ? (
            <EmptyState title="No hospitals match your filter" description="Clear filters to see verified public medical institutions." />
          ) : (
            (hospitals.data?.data ?? []).map((h) => (
              <Panel key={h.id}>
                <PanelHeader
                  icon={<Building2 />}
                  title={h.name}
                  description={`${h.city}, ${h.state} · Source: ${h.sourceName}`}
                  action={<Badge tone="success">Checked {h.lastChecked}</Badge>}
                />
                <PanelBody className="space-y-3 text-xs">
                  <div className="flex flex-wrap gap-1.5">
                    {h.specialities.map((sp) => (
                      <Badge key={sp} tone="neutral">{sp}</Badge>
                    ))}
                  </div>
                  <p className="text-muted-foreground">{h.verifiedContactNote}</p>
                  <a
                    href={h.officialUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline"
                  >
                    Official Portal ({h.officialUrl}) <ExternalLink className="size-3.5" />
                  </a>
                </PanelBody>
              </Panel>
            ))
          )}
        </div>
      )}

      {tab === 'specialists' && (
        <Panel>
          <PanelHeader icon={<Stethoscope />} title="Verified Opt-In Specialists" />
          <PanelBody>
            {(specialists.data?.data ?? []).length === 0 ? (
              <EmptyState
                title="No verified opt-in specialists match"
                description="Clinicians onboarded via the Onboarding tab appear here once an administrator verifies their registration number."
                action={<Button size="sm" onClick={() => setTab('onboard')}>Open Specialist Onboarding</Button>}
              />
            ) : (
              <div className="space-y-3">
                {(specialists.data?.data ?? []).map((sp) => {
                  const isFav = favIds.has(sp.id)
                  return (
                    <div key={sp.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-4 text-xs">
                      <div>
                        <p className="text-sm font-semibold">{sp.displayName}</p>
                        <p className="text-muted-foreground">{sp.specialisation} · {sp.languages} · {sp.consultationType}</p>
                        {sp.registrationNumber && (
                          <p className="mt-1 font-mono text-[11px] text-muted-foreground">Reg: {sp.registrationNumber} · {sp.source}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge tone="success">{sp.verificationStatus}</Badge>
                        {sp.isPublicDesk && sp.officialUrl ? (
                          <Button size="sm" variant="outline" asChild>
                            <a href={sp.officialUrl} target="_blank" rel="noopener noreferrer">
                              Official Portal <ExternalLink className="size-3.5" />
                            </a>
                          </Button>
                        ) : (
                          <Button size="sm" variant={isFav ? 'secondary' : 'outline'} onClick={() => toggleFav(sp.id)}>
                            <Heart className={isFav ? 'fill-current' : ''} /> {isFav ? 'Saved' : 'Save'}
                          </Button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </PanelBody>
        </Panel>
      )}

      {tab === 'onboard' && (
        <Panel className="max-w-xl">
          <PanelHeader icon={<UserCheck />} title="Specialist Opt-In Onboarding" description="Requires administrative registration verification before appearing publicly." />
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
                  <option value="async_review">Async scan review</option>
                  <option value="video_scheduled">Scheduled telemedicine</option>
                  <option value="in_person">In-person facility outpatient</option>
                </NativeSelect>
              </div>
              <Button type="submit" className="w-full" loading={submitting}>Submit Opt-In Registration</Button>
            </form>
          </PanelBody>
        </Panel>
      )}
    </div>
  )
}
