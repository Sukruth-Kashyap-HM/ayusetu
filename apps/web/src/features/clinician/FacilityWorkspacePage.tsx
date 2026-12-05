import * as React from 'react'
import { Building2, FileSearch, Network, ShieldAlert, Users } from 'lucide-react'
import { Panel, PanelBody, PanelHeader, Mono } from '@/components/ui/panel'
import { Badge } from '@/components/ui/badge'
import { NativeSelect } from '@/components/ui/input'
import { PageHeader, SourceBadge } from '@/components/feedback/states'
import { useAudit, useStudies, useTransfers } from '@/services/queries'
import { formatBytes, formatDate, formatDateTime } from '@/lib/utils'

const DESTINATIONS = [
  { id: 'dest-1', name: 'Demo Tertiary Radiology Centre', role: 'Receiving specialist hub', status: 'Active' },
  { id: 'dest-2', name: 'Demo Neuro Imaging Unit', role: 'CT/MRI subspecialty review', status: 'Active' },
]

export function FacilityWorkspacePage() {
  const studies = useStudies()
  const transfers = useTransfers()
  const audit = useAudit()
  const [outcomeFilter, setOutcomeFilter] = React.useState<'all' | 'success' | 'denied' | 'failure'>('all')

  const filteredAudit = (audit.data?.data ?? []).filter((e) => outcomeFilter === 'all' || e.outcome === outcomeFilter)

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Sending Facility & Administration"
        title="Facility Operations & Audit Trail"
        description="Manage imported DICOM studies, facility transfer history, destination endpoints, and append-only security audit events."
        badge={<SourceBadge source={studies.data?.source} />}
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel>
          <PanelHeader icon={<Building2 />} title="Facility Study Registry" />
          <PanelBody className="space-y-2.5 text-xs">
            {studies.data?.data.map((st) => (
              <div key={st.id} className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{st.description}</p>
                  <p className="text-muted-foreground">
                    Ref: <Mono>{st.patientRef}</Mono> · {st.seriesCount} series / {st.instanceCount} inst · {formatBytes(st.totalBytes)} · {formatDate(st.studyDate)}
                  </p>
                </div>
                <Badge tone={st.status === 'complete' ? 'success' : 'warning'}>{st.status}</Badge>
              </div>
            ))}
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader icon={<Network />} title="Facility Transfer History" />
          <PanelBody className="space-y-2.5 text-xs">
            {transfers.data?.data.map((tx) => (
              <div key={tx.id} className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{tx.studyDescription}</p>
                  <p className="text-muted-foreground">→ {tx.destination} · retries: {tx.retryCount}</p>
                </div>
                <Badge tone={tx.status === 'ACKNOWLEDGED' || tx.status === 'RECEIVED' ? 'success' : 'warning'}>{tx.status}</Badge>
              </div>
            ))}
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader icon={<Users />} title="Authorised Destinations & Facility Scope" />
          <PanelBody className="space-y-3 text-xs">
            <div className="flex items-start gap-2 rounded-xl border border-border bg-muted/40 p-3 text-muted-foreground">
              <ShieldAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
              <span>Facility membership and cross-facility isolation are enforced server-side via Firebase token verification + PostgreSQL RLS.</span>
            </div>
            {DESTINATIONS.map((d) => (
              <div key={d.id} className="flex items-center justify-between rounded-xl border border-border p-3">
                <div>
                  <p className="font-semibold">{d.name}</p>
                  <p className="text-muted-foreground">{d.role}</p>
                </div>
                <Badge tone="success">{d.status}</Badge>
              </div>
            ))}
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader
            icon={<FileSearch />}
            title="Append-Only Audit Events"
            action={
              <NativeSelect
                aria-label="Filter audit events"
                value={outcomeFilter}
                onChange={(e) => setOutcomeFilter(e.target.value as typeof outcomeFilter)}
                className="h-8 w-auto rounded-full px-3 pr-7 text-xs"
              >
                <option value="all">All outcomes</option>
                <option value="success">Success</option>
                <option value="denied">Denied (IDOR/RBAC)</option>
                <option value="failure">Failure</option>
              </NativeSelect>
            }
          />
          <PanelBody className="space-y-2 text-xs">
            {filteredAudit.map((ev) => (
              <div key={ev.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border px-3 py-2">
                <div>
                  <Mono className="text-primary">{ev.action}</Mono>
                  <p className="text-muted-foreground">
                    {ev.actor} · {ev.resourceType}:{ev.resourceId}
                  </p>
                </div>
                <div className="text-right">
                  <Badge tone={ev.outcome === 'success' ? 'success' : ev.outcome === 'denied' ? 'danger' : 'warning'}>{ev.outcome}</Badge>
                  <p className="mt-0.5 text-[10px] text-muted-foreground">{formatDateTime(ev.eventTime)}</p>
                </div>
              </div>
            ))}
          </PanelBody>
        </Panel>
      </div>
    </div>
  )
}
