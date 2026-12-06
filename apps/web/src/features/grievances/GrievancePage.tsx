import * as React from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CheckCircle2, Copy, ExternalLink, FileWarning, PhoneCall, Send, ShieldAlert } from 'lucide-react'
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel'
import { Button } from '@/components/ui/button'
import { Input, Label, NativeSelect } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { EmptyState, PageHeader, RequireLiveAuthNotice } from '@/components/feedback/states'
import { qk, useGrievances } from '@/services/queries'
import { api } from '@/services/api/endpoints'
import { describeError } from '@/services/api/client'
import { formatDateTime } from '@/lib/utils'
import { toast } from 'sonner'

const OFFICIAL_PORTALS = [
  {
    name: 'Karnataka Janaspandana (Integrated Public Grievance Portal)',
    scope: 'State Government Hospitals, PHCs, Taluk & District Facilities, Cleanliness & Staff Conduct',
    url: 'https://ipgrs.karnataka.gov.in',
  },
  {
    name: 'CPGRAMS — Centralised Public Grievance Redress (Govt. of India)',
    scope: 'Central Ministry of Health (AIIMS / NIMHANS / Central Schemes)',
    url: 'https://pgportal.gov.in',
  },
  {
    name: 'AB-PMJAY & Arogya Karnataka CGRMS Grievance Portal',
    scope: 'Cashless treatment denial, hospital overcharging, or Ayushman card issues',
    url: 'https://cgrms.pmjay.gov.in',
  },
  {
    name: 'National Medical Commission (NMC) Professional Ethics Portal',
    scope: 'Serious medical practitioner misconduct or ethics complaint',
    url: 'https://www.nmc.org.in',
  },
] as const

export function GrievancePage() {
  const qc = useQueryClient()
  const grievancesQuery = useGrievances()
  const [grievanceType, setGrievanceType] = React.useState<'hygiene' | 'misbehaviour' | 'hospital' | 'billing'>('hygiene')
  const [category, setCategory] = React.useState('Lack of Hygiene / Unclean Ward or Washroom')
  const [location, setLocation] = React.useState('')
  const [description, setDescription] = React.useState('')
  const [officialRef, setOfficialRef] = React.useState('')
  const [submitting, setSubmitting] = React.useState(false)

  const submitDraft = async (e: React.FormEvent) => {
    e.preventDefault()
    if (description.trim().length < 8) {
      toast.error('Please describe clearly what happened (facility, ward/date, and issue).')
      return
    }
    setSubmitting(true)
    try {
      await api.grievances.create({
        grievance_type: grievanceType,
        category,
        description: description.trim(),
        location: location.trim() || undefined,
        official_reference: officialRef.trim() || undefined,
      })
      await qc.invalidateQueries({ queryKey: qk.grievances })
      await qc.invalidateQueries({ queryKey: qk.notifications })
      toast.success('Complaint saved cleanly. Copy it below to submit on an official government portal.')
      setDescription('')
      setOfficialRef('')
    } catch (err) {
      toast.error(describeError(err))
    } finally {
      setSubmitting(false)
    }
  }

  const copyComplaint = (text: string) => {
    navigator.clipboard?.writeText(text)
    toast.success('Formatted complaint text copied — paste it into the official portal.')
  }

  const items = grievancesQuery.data?.data ?? []

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Citizen Accountability · Public Hospital Safety"
        title="Report Lack of Hygiene or Staff Misbehaviour"
        description="Draft and save complaints about hospital cleanliness, doctor/nurse/official misbehaviour, or scheme refusal, then transfer directly to official Karnataka and Government of India portals."
      />

      <RequireLiveAuthNotice />

      <div role="note" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/35 bg-warning/10 p-4 text-xs text-warning">
        <div className="flex items-start gap-2.5">
          <PhoneCall className="mt-0.5 size-4 shrink-0" />
          <span>
            <strong>Immediate Karnataka Health Helpline (24×7):</strong> Call <strong>104</strong> (Arogya Sahayavani) for urgent public hospital complaints or <strong>108</strong> for ambulance emergencies.
          </span>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.05fr_1fr]">
        {/* Form */}
        <Panel>
          <PanelHeader icon={<FileWarning />} title="1. Record Your Complaint" description="Stored in your encrypted account history for official portal filing." />
          <PanelBody>
            <form onSubmit={submitDraft} className="space-y-3.5 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="gr-type">Issue Type</Label>
                  <NativeSelect
                    id="gr-type"
                    value={grievanceType}
                    onChange={(e) => {
                      const val = e.target.value as typeof grievanceType
                      setGrievanceType(val)
                      if (val === 'hygiene') setCategory('Lack of Hygiene / Unclean Ward or Washroom')
                      if (val === 'misbehaviour') setCategory('Doctor / Nurse / Official Misbehaviour or Negligence')
                      if (val === 'billing') setCategory('Overcharging / PM-JAY or Arogya Karnataka Denial')
                      if (val === 'hospital') setCategory('Missing Medicines / Doctor Absent / Facility Failure')
                    }}
                  >
                    <option value="hygiene">Lack of Hygiene / Cleanliness</option>
                    <option value="misbehaviour">Doctor / Nurse / Staff Misbehaviour</option>
                    <option value="billing">Scheme Refusal / Overcharging</option>
                    <option value="hospital">Facility / Medicine Shortage</option>
                  </NativeSelect>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="gr-loc">Hospital / PHC Name & District</Label>
                  <Input
                    id="gr-loc"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g. Taluk Hospital, Mandya"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="gr-cat">Summary Subject</Label>
                <Input id="gr-cat" value={category} onChange={(e) => setCategory(e.target.value)} required />
              </div>

              <div className="space-y-1">
                <Label htmlFor="gr-desc">Detailed Description (date, ward, staff role/name if known, what happened)</Label>
                <textarea
                  id="gr-desc"
                  rows={4}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Write clearly what happened so government grievance officers can inspect and act…"
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="gr-ref">Official Docket / Tracking No. (if already submitted on govt portal)</Label>
                <Input id="gr-ref" value={officialRef} onChange={(e) => setOfficialRef(e.target.value)} placeholder="Optional CPGRAMS / iPGRS number" />
              </div>

              <Button type="submit" className="w-full" loading={submitting}>
                <Send /> Save Complaint & Prepare Portal Transfer
              </Button>
            </form>
          </PanelBody>
        </Panel>

        {/* Official Portals + Saved Grievances */}
        <div className="space-y-5">
          <Panel>
            <PanelHeader icon={<ShieldAlert />} title="2. Transfer to Official Authority Portals" description="AYUSETHU never fakes filing — click to open the official government portal with one tap." />
            <PanelBody className="space-y-2.5 text-xs">
              {OFFICIAL_PORTALS.map((p) => (
                <div key={p.url} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-foreground">{p.name}</p>
                    <p className="text-[11px] text-muted-foreground">{p.scope}</p>
                  </div>
                  <Button size="sm" variant="outline" asChild>
                    <a href={p.url} target="_blank" rel="noopener noreferrer">
                      Open Portal <ExternalLink className="size-3.5" />
                    </a>
                  </Button>
                </div>
              ))}
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader icon={<AlertTriangle />} title={`Saved Complaints (${items.length})`} />
            <PanelBody className="space-y-2.5 text-xs">
              {items.length === 0 ? (
                <EmptyState title="No complaints saved yet" description="Complaints you save appear here with 1-click Copy to paste into iPGRS or CPGRAMS." />
              ) : (
                items.map((g) => {
                  const formatted = `[AYUSETHU Complaint]\nType: ${g.type}\nSubject: ${g.category}\nHospital: ${g.location || 'Not specified'}\nDetails: ${g.description}`
                  return (
                    <div key={g.id} className="space-y-2 rounded-xl border border-border p-3">
                      <div className="flex items-center justify-between gap-2">
                        <Badge tone={g.status === 'filed_externally' ? 'success' : 'warning'}>{g.type} · {g.status}</Badge>
                        <span className="text-[11px] text-muted-foreground">{formatDateTime(g.createdAt)}</span>
                      </div>
                      <p className="font-semibold">{g.category}</p>
                      {g.location && <p className="text-muted-foreground">Facility: {g.location}</p>}
                      <p className="text-muted-foreground">{g.description}</p>
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" size="sm" variant="outline" onClick={() => copyComplaint(formatted)}>
                          <Copy /> Copy Text for Govt Portal
                        </Button>
                        <Button size="sm" variant="secondary" asChild>
                          <a href="https://ipgrs.karnataka.gov.in" target="_blank" rel="noopener noreferrer">
                            <CheckCircle2 /> Go to Karnataka iPGRS
                          </a>
                        </Button>
                      </div>
                    </div>
                  )
                })
              )}
            </PanelBody>
          </Panel>
        </div>
      </div>
    </div>
  )
}
