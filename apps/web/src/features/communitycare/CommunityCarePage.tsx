import * as React from 'react'
import { CalendarPlus, ExternalLink, FileWarning, HeartHandshake, MapPin, Plus, Users } from 'lucide-react'
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel'
import { Button } from '@/components/ui/button'
import { Input, Label, NativeSelect, Textarea } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Tabs } from '@/components/ui/primitives'
import { PageHeader, SourceBadge } from '@/components/feedback/states'
import { useFollowUps, useGrievances } from '@/services/queries'
import { formatDateTime } from '@/lib/utils'
import type { FollowUp, GrievanceDraft } from '@/types/domain'
import { toast } from 'sonner'

export function CommunityCarePage() {
  const followupsQuery = useFollowUps()
  const grievancesQuery = useGrievances()

  const [tab, setTab] = React.useState('care')
  const [addedFollowUps, setAddedFollowUps] = React.useState<FollowUp[]>([])
  const [fuTitle, setFuTitle] = React.useState('')
  const [fuDate, setFuDate] = React.useState('')
  const [fuKind, setFuKind] = React.useState<FollowUp['kind']>('reminder')

  // Grievance draft state
  const [addedDrafts, setAddedDrafts] = React.useState<GrievanceDraft[]>([])
  const [gType, setGType] = React.useState<'hospital' | 'hygiene'>('hospital')
  const [gCategory, setGCategory] = React.useState('Waiting area / service delay')
  const [gDesc, setGDesc] = React.useState('')
  const [gLoc, setGLoc] = React.useState('')
  const [gRef, setGRef] = React.useState('')

  const allFollowUps = [...addedFollowUps, ...(followupsQuery.data?.data ?? [])]
  const allDrafts = [...addedDrafts, ...(grievancesQuery.data?.data ?? [])]

  const addFollowUp = (e: React.FormEvent) => {
    e.preventDefault()
    if (!fuTitle.trim()) return
    const item: FollowUp = {
      id: `fu-local-${Date.now()}`,
      title: fuTitle.trim(),
      dueAt: fuDate ? new Date(fuDate).toISOString() : new Date(Date.now() + 86400_000).toISOString(),
      kind: fuKind,
      status: 'upcoming',
    }
    setAddedFollowUps((p) => [item, ...p])
    setFuTitle('')
    toast.success('Follow-up reminder added.')
  }

  const saveDraft = (e: React.FormEvent) => {
    e.preventDefault()
    if (!gDesc.trim()) return
    const draft: GrievanceDraft = {
      id: `gr-local-${Date.now()}`,
      type: gType,
      category: gCategory,
      description: gDesc.trim(),
      location: gLoc.trim() || undefined,
      officialReference: gRef.trim() || undefined,
      status: gRef.trim() ? 'filed_externally' : 'draft',
      createdAt: new Date().toISOString(),
    }
    setAddedDrafts((p) => [draft, ...p])
    setGDesc('')
    setGRef('')
    toast.success('Draft saved locally. Submit via an official portal and enter your reference number below.')
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="CommunityCare · Continuity & Support"
        title="Follow-ups, Caregivers & Grievance Drafts"
        description="Coordinate community health worker and caregiver access with minimum necessary permissions, and prepare complaints for official public grievance portals."
        badge={<SourceBadge source={followupsQuery.data?.source} />}
      />

      <Tabs
        value={tab}
        onValueChange={setTab}
        layoutId="community-tabs"
        items={[
          { value: 'care', label: 'Follow-ups & Care Team', icon: <HeartHandshake /> },
          { value: 'grievance', label: 'Hospital & Hygiene Drafts', icon: <FileWarning /> },
        ]}
      />

      {tab === 'care' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Panel>
            <PanelHeader icon={<CalendarPlus />} title="Follow-up Reminders & Appointments" />
            <PanelBody className="space-y-4">
              <form onSubmit={addFollowUp} className="grid gap-2.5 sm:grid-cols-[1fr_auto_auto]">
                <Input value={fuTitle} onChange={(e) => setFuTitle(e.target.value)} placeholder="New follow-up or dressing check…" />
                <NativeSelect value={fuKind} onChange={(e) => setFuKind(e.target.value as FollowUp['kind'])} className="w-auto">
                  <option value="reminder">Reminder</option>
                  <option value="appointment">Appointment</option>
                  <option value="referral">Referral</option>
                </NativeSelect>
                <Button type="submit" size="md">
                  <Plus /> Add
                </Button>
              </form>
              <Input type="datetime-local" aria-label="Reminder date and time" value={fuDate} onChange={(e) => setFuDate(e.target.value)} />

              <div className="space-y-2 pt-2">
                {allFollowUps.map((f) => (
                  <div key={f.id} className="flex items-center justify-between gap-3 rounded-xl border border-border p-3 text-xs">
                    <div>
                      <p className="font-semibold">{f.title}</p>
                      <p className="text-muted-foreground">
                        {f.kind} · {formatDateTime(f.dueAt)} {f.facility ? `· ${f.facility}` : ''}
                      </p>
                    </div>
                    <Badge tone={f.status === 'done' ? 'success' : 'primary'}>{f.status}</Badge>
                  </div>
                ))}
              </div>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader icon={<Users />} title="Community Health Worker & Caregiver Scope" />
            <PanelBody className="space-y-3 text-xs">
              <p className="text-muted-foreground">
                Caregivers and community health workers only view data explicitly scoped by patient consent (minimum necessary fields).
              </p>
              <div className="rounded-xl border border-border p-3.5 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">ASHA / CHW Follow-up Role</span>
                  <Badge tone="neutral">Scoped read</Badge>
                </div>
                <p className="text-muted-foreground">Allowed: Upcoming follow-up dates, wound capture assistance. Hidden: full diagnostic vault unless granted.</p>
              </div>
              <div className="rounded-xl border border-border p-3.5 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Family Caregiver</span>
                  <Badge tone="neutral">Consent required</Badge>
                </div>
                <p className="text-muted-foreground">Allowed: Medication schedule & appointment reminders via HealthBridge Share Grants.</p>
              </div>
            </PanelBody>
          </Panel>
        </div>
      )}

      {tab === 'grievance' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Panel>
            <PanelHeader
              icon={<FileWarning />}
              title="Prepare Hospital / Hygiene Grievance Draft"
              description="RAD-RELAY prepares your text and tracks your reference number. It never claims to submit directly to government portals."
            />
            <PanelBody>
              <form onSubmit={saveDraft} className="space-y-3.5 text-xs">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="gr-type">Complaint type</Label>
                    <NativeSelect id="gr-type" value={gType} onChange={(e) => setGType(e.target.value as 'hospital' | 'hygiene')}>
                      <option value="hospital">Hospital service</option>
                      <option value="hygiene">Facility hygiene / sanitation</option>
                    </NativeSelect>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="gr-cat">Category</Label>
                    <Input id="gr-cat" value={gCategory} onChange={(e) => setGCategory(e.target.value)} />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="gr-desc">Description</Label>
                  <Textarea id="gr-desc" value={gDesc} onChange={(e) => setGDesc(e.target.value)} placeholder="Describe the issue clearly without sensitive third-party details…" />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="gr-loc">Location (optional)</Label>
                    <div className="relative">
                      <MapPin className="pointer-events-none absolute left-3 top-3.5 size-4 text-muted-foreground" aria-hidden />
                      <Input id="gr-loc" value={gLoc} onChange={(e) => setGLoc(e.target.value)} placeholder="Facility / ward" className="pl-9" />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="gr-ref">Official portal reference (optional)</Label>
                    <Input id="gr-ref" value={gRef} onChange={(e) => setGRef(e.target.value)} placeholder="Enter after filing on official portal" />
                  </div>
                </div>
                <Button type="submit" size="md">
                  Save draft locally
                </Button>
              </form>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader title="Official Portals & Tracked Drafts" action={<SourceBadge source={grievancesQuery.data?.source} />} />
            <PanelBody className="space-y-4 text-xs">
              <div className="rounded-xl border border-border bg-muted/40 p-3.5 space-y-2">
                <p className="font-semibold">File directly on an official government portal:</p>
                <div className="flex flex-wrap gap-3">
                  <a href="https://pgportal.gov.in" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                    CPGRAMS Portal <ExternalLink className="size-3" />
                  </a>
                  <a href="https://nhm.gov.in" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                    NHM / State Health <ExternalLink className="size-3" />
                  </a>
                </div>
              </div>

              <div className="space-y-2">
                {allDrafts.map((d) => (
                  <div key={d.id} className="rounded-xl border border-border p-3 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">{d.category} ({d.type})</span>
                      <Badge tone={d.status === 'draft' ? 'neutral' : 'info'}>{d.status.replace('_', ' ')}</Badge>
                    </div>
                    <p className="text-muted-foreground">{d.description}</p>
                    {d.officialReference && <p className="font-mono text-[11px] text-primary">Ref: {d.officialReference}</p>}
                  </div>
                ))}
              </div>
            </PanelBody>
          </Panel>
        </div>
      )}
    </div>
  )
}
