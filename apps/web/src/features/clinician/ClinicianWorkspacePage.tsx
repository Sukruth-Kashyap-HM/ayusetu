import * as React from 'react'
import { Link } from 'react-router'
import { CheckCircle2, ClipboardCheck, MonitorDot, Stethoscope } from 'lucide-react'
import { Panel, PanelBody, PanelHeader, Mono } from '@/components/ui/panel'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { NativeSelect, Textarea } from '@/components/ui/input'
import { AIDisclaimer, PageHeader, SourceBadge } from '@/components/feedback/states'
import { useStudies, useTransfers, useWounds } from '@/services/queries'
import { demoAIResult } from '@/mocks/fixtures'
import { formatBytes, formatDate, formatDateTime } from '@/lib/utils'
import type { ReviewStatus } from '@/types/domain'
import { toast } from 'sonner'

export function ClinicianWorkspacePage() {
  const transfers = useTransfers()
  const studies = useStudies()
  const wounds = useWounds()

  const [ackOverrides, setAckOverrides] = React.useState<Record<string, string>>({})
  const [reviewOverrides, setReviewOverrides] = React.useState<Record<string, ReviewStatus>>({})
  const [notes, setNotes] = React.useState<Record<string, string>>({})
  const [selectedTxId, setSelectedTxId] = React.useState('tx-demo-7764')

  const list = transfers.data?.data ?? []
  const selected = list.find((t) => t.id === selectedTxId) ?? list[0] ?? null

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Specialist Workstation"
        title="Clinician Review & Acknowledgement"
        description="Review incoming studies, inspect AI research provenance, record receipt acknowledgement separately from clinical review, and author handoff notes."
        badge={<SourceBadge source={transfers.data?.source} />}
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link to="/app/viewer">
              <MonitorDot /> Open OHIF / Cornerstone3D Boundary
            </Link>
          </Button>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        {/* Incoming studies queue */}
        <Panel>
          <PanelHeader icon={<Stethoscope />} title="Incoming Transfers & Studies" />
          <PanelBody className="overflow-x-auto p-0">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border text-[11px] uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Study</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Integrity</th>
                  <th className="px-4 py-3">Receipt</th>
                  <th className="px-4 py-3">Review</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {list.map((tx) => {
                  const acked = Boolean(ackOverrides[tx.id] ?? tx.receiptAcknowledgedAt)
                  const rev = reviewOverrides[tx.id] ?? tx.reviewStatus
                  return (
                    <tr
                      key={tx.id}
                      onClick={() => setSelectedTxId(tx.id)}
                      className={`cursor-pointer transition hover:bg-muted/40 ${selected?.id === tx.id ? 'bg-primary/8' : ''}`}
                    >
                      <td className="px-4 py-3">
                        <p className="font-semibold">{tx.studyDescription}</p>
                        <p className="text-muted-foreground">{formatBytes(tx.totalBytes)}</p>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{tx.sourceFacility}</td>
                      <td className="px-4 py-3">
                        <Badge tone={tx.integrity === 'verified' ? 'success' : tx.integrity === 'failed' ? 'danger' : 'warning'}>
                          {tx.integrity}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={acked ? 'success' : 'neutral'}>{acked ? 'Acknowledged' : 'Pending'}</Badge>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px]">{rev}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </PanelBody>
        </Panel>

        {/* Action & Handoff note panel */}
        <Panel>
          <PanelHeader icon={<ClipboardCheck />} title="Receipt & Clinical Review Controls" />
          <PanelBody className="space-y-4 text-xs">
            {selected ? (
              <>
                <div className="rounded-xl border border-border p-3 space-y-1">
                  <p className="font-semibold">{selected.studyDescription}</p>
                  <p className="text-muted-foreground">Transfer ID: <Mono>{selected.id}</Mono></p>
                  <p className="text-muted-foreground">
                    Receipt: {ackOverrides[selected.id] ?? (selected.receiptAcknowledgedAt ? formatDateTime(selected.receiptAcknowledgedAt) : 'Not recorded')}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={selected.integrity !== 'verified'}
                    onClick={() => {
                      setAckOverrides((p) => ({ ...p, [selected.id]: new Date().toISOString() }))
                      toast.success('Specialist receipt acknowledgement recorded (demo state).')
                    }}
                  >
                    <CheckCircle2 /> Acknowledge Receipt
                  </Button>
                  <Button variant="outline" size="sm" asChild>
                    <Link to="/app/viewer">Open in Viewer</Link>
                  </Button>
                </div>
                {selected.integrity !== 'verified' && (
                  <p className="text-[11px] text-warning">Receipt acknowledgement is enabled once whole-object SHA-256 verification completes.</p>
                )}

                <div className="space-y-1">
                  <label htmlFor="review-status" className="font-semibold">Clinical review status</label>
                  <NativeSelect
                    id="review-status"
                    value={reviewOverrides[selected.id] ?? selected.reviewStatus}
                    onChange={(e) => setReviewOverrides((p) => ({ ...p, [selected.id]: e.target.value as ReviewStatus }))}
                  >
                    <option value="not_started">Not started</option>
                    <option value="in_review">In review</option>
                    <option value="reviewed">Reviewed</option>
                    <option value="needs_more_info">Needs more information</option>
                  </NativeSelect>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="handoff-note" className="font-semibold">Specialist handoff note</label>
                  <Textarea
                    id="handoff-note"
                    value={notes[selected.id] ?? ''}
                    onChange={(e) => setNotes((p) => ({ ...p, [selected.id]: e.target.value }))}
                    placeholder="Record review summary or follow-up instructions for sending facility…"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => toast.success('Handoff note attached (requires FastAPI backend to persist).')}
                  >
                    Save handoff note
                  </Button>
                </div>
              </>
            ) : (
              <p className="text-muted-foreground">Select an incoming transfer.</p>
            )}
          </PanelBody>
        </Panel>

        {/* AI Finding Review & Wound Timeline Review */}
        <Panel>
          <PanelHeader title="AI Finding Review (Provenance)" />
          <PanelBody className="space-y-3 text-xs">
            <AIDisclaimer compact />
            <div className="rounded-xl border border-border p-3 space-y-1">
              <p className="font-semibold">{demoAIResult.findings[0]?.label}</p>
              <p className="text-muted-foreground">
                Model: <Mono>{demoAIResult.modelId} v{demoAIResult.modelVersion}</Mono>
              </p>
              <p className="text-muted-foreground">Task: <Mono>{demoAIResult.taskName}</Mono></p>
            </div>
            <p className="text-muted-foreground">Indexed studies ready for review: {studies.data?.data.length ?? 0}</p>
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader title="Wound Timeline Review" />
          <PanelBody className="space-y-2 text-xs">
            {wounds.data?.data.map((w) => (
              <div key={w.id} className="flex items-center justify-between rounded-xl border border-border px-3 py-2">
                <span>{w.location} · {formatDate(w.capturedAt)}</span>
                <Badge tone={w.quality === 'good' ? 'success' : 'warning'}>{w.quality.replace('_', ' ')}</Badge>
              </div>
            ))}
          </PanelBody>
        </Panel>
      </div>
    </div>
  )
}
