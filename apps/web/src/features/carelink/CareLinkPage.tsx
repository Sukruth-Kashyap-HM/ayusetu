import * as React from 'react'
import { QRCodeSVG } from 'qrcode.react'
import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  Pause,
  Play,
  QrCode,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  WifiOff,
  XCircle,
} from 'lucide-react'
import { Panel, PanelBody, PanelHeader, Progress, Mono } from '@/components/ui/panel'
import { Button } from '@/components/ui/button'
import { Input, Label, NativeSelect } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Checkbox, Tabs } from '@/components/ui/primitives'
import { DemoBadge, PageHeader } from '@/components/feedback/states'
import { useAudit, useStudies, useTransfers } from '@/services/queries'
import {
  clearOfflineQueue,
  listQueuedTransfers,
  putQueuedTransfer,
  updateQueuedTransfer,
  type QueuedTransfer,
} from '@/services/offline/queue'
import { useSessionStore } from '@/stores/session'
import { useCountdown } from '@/hooks/use-media'
import { formatBytes, formatDateTime, sha256Hex, truncateMiddle } from '@/lib/utils'
import { TRANSFER_STATES, type TransferState } from '@/types/domain'
import { toast } from 'sonner'

const STATE_COLOR: Record<TransferState, 'neutral' | 'info' | 'warning' | 'success' | 'danger'> = {
  CREATED: 'neutral',
  MANIFEST: 'info',
  QUEUED_OFFLINE: 'warning',
  TRANSFERRING: 'info',
  PAUSED: 'warning',
  RESUMING: 'info',
  VERIFYING: 'info',
  RECEIVED: 'success',
  ACKNOWLEDGED: 'success',
  RETRYABLE_ERROR: 'warning',
  INTEGRITY_FAILED: 'danger',
  CANCELLED: 'danger',
}

export function CareLinkPage() {
  const isDemo = useSessionStore((s) => s.isDemo)
  const user = useSessionStore((s) => s.user)
  const transfersQuery = useTransfers()
  const studiesQuery = useStudies()
  const auditQuery = useAudit()

  const [tab, setTab] = React.useState('transfers')
  const [queueItems, setQueueItems] = React.useState<QueuedTransfer[]>([])
  const [selectedId, setSelectedId] = React.useState<string>('')

  // Sender form state
  const [studyId, setStudyId] = React.useState('')
  const [recipient, setRecipient] = React.useState(isDemo ? 'Dr. Demo Specialist — Tertiary Radiology Centre' : '')
  const [localFile, setLocalFile] = React.useState<File | null>(null)
  const [localSha, setLocalSha] = React.useState<string | null>(null)
  const [consentChecked, setConsentChecked] = React.useState(false)

  // QR pairing state
  const [qrSeed, setQrSeed] = React.useState(1)
  const [qrRevoked, setQrRevoked] = React.useState(false)
  const qrCountdown = useCountdown(300, qrSeed)
  const [qrSessionId] = React.useState(() => crypto.randomUUID().slice(0, 12))

  // Load persisted IndexedDB queue on mount (survives browser refresh)
  const refreshQueue = React.useCallback(async () => {
    try {
      const items = await listQueuedTransfers()
      setQueueItems(items)
    } catch {
      /* ignore if IDB blocked */
    }
  }, [])

  React.useEffect(() => {
    refreshQueue()
  }, [refreshQueue])

  // Merge IndexedDB persisted transfers with query fixtures (IDB takes precedence for same ID)
  const mergedTransfers = React.useMemo(() => {
    const map = new Map<string, QueuedTransfer>()
    for (const tx of transfersQuery.data?.data ?? []) {
      map.set(tx.id, { ...tx, acceptedChunkIndices: [] })
    }
    for (const q of queueItems) {
      if (!isDemo && q.isDemoSimulation) continue
      map.set(q.id, q)
    }
    return Array.from(map.values())
  }, [transfersQuery.data?.data, queueItems])

  React.useEffect(() => {
    if (!selectedId && mergedTransfers[0]) {
      setSelectedId(mergedTransfers[0].id)
    }
  }, [mergedTransfers, selectedId])

  const active = mergedTransfers.find((t) => t.id === selectedId) ?? null

  const onLocalFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (!f) return
    setLocalFile(f)
    const buf = await f.arrayBuffer()
    const digest = await sha256Hex(buf)
    setLocalSha(digest)
  }

  const createTransfer = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!consentChecked) {
      toast.error('Confirm share consent before creating a manifest.')
      return
    }
    const st = studiesQuery.data?.data.find((s) => s.id === studyId)
    const totalBytes = localFile?.size ?? st?.totalBytes ?? 67_108_864
    const chunkSize = 1024 * 1024
    const totalChunks = Math.max(1, Math.ceil(totalBytes / chunkSize))
    const newTx: QueuedTransfer = {
      id: `tx-local-${Date.now()}`,
      studyId: st?.id ?? studyId,
      studyDescription: localFile ? `${localFile.name} (local file)` : st?.description ?? 'Staged Study',
      sourceFacility: user?.facilities[0]?.facilityName ?? 'Local Browser Queue',
      destination: recipient,
      recipientName: recipient.split('—')[0]?.trim() ?? recipient,
      status: navigator.onLine ? 'TRANSFERRING' : 'QUEUED_OFFLINE',
      totalBytes,
      transferredBytes: Math.round(totalBytes * 0.25),
      verifiedBytes: Math.round(totalBytes * 0.25),
      missingChunks: Math.ceil(totalChunks * 0.75),
      totalChunks,
      retryCount: 0,
      expectedSha256: localSha ?? 'demo-expected-sha256-digest-placeholder',
      integrity: 'pending',
      reviewStatus: 'not_started',
      path: 'relay',
      acceptedChunkIndices: Array.from({ length: Math.floor(totalChunks * 0.25) }, (_, i) => i),
      localObjectName: localFile?.name,
      isDemoSimulation: isDemo,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    await putQueuedTransfer(newTx)
    await refreshQueue()
    setSelectedId(newTx.id)
    setTab('transfers')
    toast.success('Transfer manifest created and persisted to IndexedDB.')
  }

  const persistUpdate = async (patch: Partial<QueuedTransfer>) => {
    if (!active) return
    const existing = queueItems.find((q) => q.id === active.id)
    if (!existing) {
      await putQueuedTransfer({ ...active, ...patch, isDemoSimulation: true, updatedAt: new Date().toISOString() })
    } else {
      await updateQueuedTransfer(active.id, patch)
    }
    await refreshQueue()
  }

  // Demo state-machine controls (explicitly marked as simulation)
  const simulateDrop = () =>
    persistUpdate({ status: 'PAUSED', throughputBps: 0 })

  const simulateResume = async () => {
    if (!active) return
    await persistUpdate({ status: 'RESUMING' })
    setTimeout(async () => {
      await persistUpdate({
        status: 'VERIFYING',
        transferredBytes: active.totalBytes,
        verifiedBytes: active.totalBytes,
        missingChunks: 0,
        throughputBps: 2_450_000,
      })
    }, 550)
  }

  const simulateCorruptChunk = () =>
    persistUpdate({
      status: 'RETRYABLE_ERROR',
      retryCount: (active?.retryCount ?? 0) + 1,
      integrity: 'failed',
    })

  const simulateVerify = () =>
    persistUpdate({
      status: 'RECEIVED',
      computedSha256: active?.expectedSha256,
      integrity: 'verified',
      missingChunks: 0,
      transferredBytes: active?.totalBytes,
      verifiedBytes: active?.totalBytes,
    })

  const simulateAcknowledge = () =>
    persistUpdate({
      status: 'ACKNOWLEDGED',
      receiptAcknowledgedAt: new Date().toISOString(),
      receiptAcknowledgedBy: user?.displayName ?? 'Dr. Demo Specialist',
      reviewStatus: 'in_review',
    })

  const qrPayload = JSON.stringify({
    v: 1,
    sessionId: qrSessionId,
    studyId,
    scope: 'single-study-handoff',
    expiresInSec: qrCountdown,
    revoked: qrRevoked,
  })

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="CareLink · Offline-First Transfer Engine"
        title="Resumable Medical Handoff & Integrity Verification"
        description="Chunked transfer manifests persist in IndexedDB across browser refreshes and dropped networks. Receipt acknowledgement and clinical review remain separate states."
        badge={isDemo ? <DemoBadge label="Demo simulation ready" /> : undefined}
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              await clearOfflineQueue()
              await refreshQueue()
              toast.info('Local IndexedDB transfer queue cleared.')
            }}
          >
            <Trash2 /> Clear local queue
          </Button>
        }
      />

      {/* State machine reference ribbon */}
      <Panel glass>
        <PanelBody className="flex flex-wrap items-center gap-1.5 py-3 text-[11px]">
          <span className="mr-2 font-mono uppercase tracking-wider text-muted-foreground">State machine:</span>
          {TRANSFER_STATES.map((st, idx) => (
            <React.Fragment key={st}>
              <span
                className={`rounded-full px-2.5 py-0.5 font-mono ${
                  active?.status === st ? 'bg-primary text-primary-foreground font-semibold' : 'bg-muted/70 text-muted-foreground'
                }`}
              >
                {st}
              </span>
              {idx < TRANSFER_STATES.length - 1 && <span className="text-muted-foreground">→</span>}
            </React.Fragment>
          ))}
        </PanelBody>
      </Panel>

      <Tabs
        value={tab}
        onValueChange={setTab}
        layoutId="carelink-tabs"
        items={[
          { value: 'transfers', label: `Active Transfers (${mergedTransfers.length})`, icon: <Radio /> },
          { value: 'send', label: 'New Transfer (Sender)', icon: <Send /> },
          { value: 'receive', label: 'Receive & QR Pairing', icon: <QrCode /> },
        ]}
      />

      {tab === 'transfers' && (
        <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
          {/* Transfer list */}
          <Panel>
            <PanelHeader title="Queued & Active Handoffs" />
            <PanelBody className="space-y-2.5">
              {mergedTransfers.map((tx) => {
                const pct = tx.totalBytes > 0 ? Math.round((tx.transferredBytes / tx.totalBytes) * 100) : 0
                return (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => setSelectedId(tx.id)}
                    className={`w-full rounded-xl border p-3 text-left text-xs transition ${
                      selectedId === tx.id ? 'border-primary bg-primary/10' : 'border-border hover:border-border-strong'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-semibold">{tx.studyDescription}</span>
                      <Badge tone={STATE_COLOR[tx.status]}>{tx.status}</Badge>
                    </div>
                    <p className="mt-1 truncate text-muted-foreground">→ {tx.destination}</p>
                    <div className="mt-2">
                      <Progress value={pct} tone={tx.status === 'PAUSED' ? 'warning' : tx.integrity === 'failed' ? 'danger' : 'primary'} />
                    </div>
                  </button>
                )
              })}
            </PanelBody>
          </Panel>

          {/* Transfer detail */}
          {active && (
            <div className="space-y-5">
              <Panel>
                <PanelHeader
                  icon={<Radio />}
                  title={active.studyDescription}
                  description={`${active.sourceFacility} → ${active.destination}`}
                  action={<Badge tone={STATE_COLOR[active.status]}>{active.status}</Badge>}
                />
                <PanelBody className="space-y-5">
                  <div className="space-y-2">
                    <div className="flex flex-wrap justify-between text-xs">
                      <span>
                        {formatBytes(active.transferredBytes)} / {formatBytes(active.totalBytes)}
                      </span>
                      <span className="font-mono text-muted-foreground">
                        {active.totalChunks - active.missingChunks}/{active.totalChunks} chunks · {active.missingChunks} missing · retries: {active.retryCount}
                      </span>
                    </div>
                    <Progress
                      value={active.totalBytes > 0 ? (active.transferredBytes / active.totalBytes) * 100 : 0}
                      tone={active.integrity === 'failed' ? 'danger' : active.status === 'PAUSED' ? 'warning' : 'primary'}
                    />
                  </div>

                  {/* Integrity & Acknowledgement details */}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-border p-3.5 text-xs space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">SHA-256 Integrity</span>
                        <Badge tone={active.integrity === 'verified' ? 'success' : active.integrity === 'failed' ? 'danger' : 'warning'}>
                          {active.integrity}
                        </Badge>
                      </div>
                      <p className="text-muted-foreground">
                        Expected: <Mono>{truncateMiddle(active.expectedSha256 ?? '—', 14, 10)}</Mono>
                      </p>
                      <p className="text-muted-foreground">
                        Computed: <Mono>{active.computedSha256 ? truncateMiddle(active.computedSha256, 14, 10) : 'Awaiting assembly'}</Mono>
                      </p>
                      <p className="text-[11px] text-muted-foreground/80">
                        SHA-256 verifies byte integrity against the manifest, not clinical correctness.
                      </p>
                    </div>

                    <div className="rounded-xl border border-border p-3.5 text-xs space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">Receipt & Review</span>
                        <Badge tone="neutral">{active.reviewStatus.replace('_', ' ')}</Badge>
                      </div>
                      <p className="text-muted-foreground">
                        Receipt: {active.receiptAcknowledgedAt ? `${active.receiptAcknowledgedBy} · ${formatDateTime(active.receiptAcknowledgedAt)}` : 'Not acknowledged yet'}
                      </p>
                      <p className="text-muted-foreground">Transport path: {active.path.toUpperCase()} (relay durable source)</p>
                    </div>
                  </div>

                  {/* Interactive Demo Simulation Controls */}
                  {isDemo && (
                    <div className="rounded-2xl border border-warning/30 bg-warning/[0.06] p-4">
                      <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-warning">
                        <FlaskConical className="size-4" aria-hidden />
                        <span>Demo transfer state simulation (persists to IndexedDB — refresh safe)</span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" size="sm" variant="outline" onClick={simulateDrop}>
                          <WifiOff /> Simulate network drop
                        </Button>
                        <Button type="button" size="sm" variant="secondary" onClick={simulateResume}>
                          <Play /> Resume missing chunks
                        </Button>
                        <Button type="button" size="sm" variant="outline" onClick={simulateCorruptChunk}>
                          <XCircle /> Corrupt test chunk
                        </Button>
                        <Button type="button" size="sm" variant="secondary" onClick={simulateVerify}>
                          <ShieldCheck /> Verify SHA-256
                        </Button>
                        <Button type="button" size="sm" onClick={simulateAcknowledge}>
                          <CheckCircle2 /> Record acknowledgement
                        </Button>
                      </div>
                    </div>
                  )}

                  {!isDemo && (
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" size="sm" variant="outline" onClick={() => persistUpdate({ status: 'PAUSED' })}>
                        <Pause /> Pause
                      </Button>
                      <Button type="button" size="sm" variant="secondary" onClick={() => persistUpdate({ status: 'RESUMING' })}>
                        <RefreshCw /> Resume
                      </Button>
                    </div>
                  )}
                </PanelBody>
              </Panel>

              <Panel>
                <PanelHeader title="Audit Timeline" action={<Badge tone="neutral">Append-only</Badge>} />
                <PanelBody className="space-y-2 text-xs">
                  {auditQuery.data?.data.slice(0, 5).map((ev) => (
                    <div key={ev.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border px-3 py-2">
                      <div>
                        <Mono className="text-primary">{ev.action}</Mono>
                        <span className="ml-2 text-muted-foreground">by {ev.actor}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge tone={ev.outcome === 'success' ? 'success' : ev.outcome === 'denied' ? 'danger' : 'warning'}>{ev.outcome}</Badge>
                        <span className="text-muted-foreground">{formatDateTime(ev.eventTime)}</span>
                      </div>
                    </div>
                  ))}
                </PanelBody>
              </Panel>
            </div>
          )}
        </div>
      )}

      {tab === 'send' && (
        <Panel className="max-w-2xl">
          <PanelHeader
            icon={<Send />}
            title="Prepare Transfer Manifest"
            description="Computes real Web Crypto SHA-256 for any local file and stores the manifest in IndexedDB."
          />
          <PanelBody>
            <form onSubmit={createTransfer} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="tx-study">Select de-identified study</Label>
                <NativeSelect id="tx-study" value={studyId} onChange={(e) => setStudyId(e.target.value)}>
                  {(studiesQuery.data?.data ?? []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.description} ({s.modalitySummary.join('/')} · {formatBytes(s.totalBytes)})
                    </option>
                  ))}
                </NativeSelect>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tx-file">Or attach a local file to hash with Web Crypto SHA-256</Label>
                <Input id="tx-file" type="file" onChange={onLocalFilePick} />
                {localSha && (
                  <p className="text-xs text-success">
                    Computed SHA-256: <Mono>{localSha}</Mono>
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tx-recipient">Authorised recipient & facility</Label>
                <Input id="tx-recipient" value={recipient} onChange={(e) => setRecipient(e.target.value)} />
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border p-3 text-xs">
                <Checkbox checked={consentChecked} onCheckedChange={(v) => setConsentChecked(Boolean(v))} />
                <span>
                  I confirm explicit share consent for the selected study and recipient scope.
                </span>
              </label>

              <Button type="submit" size="lg">
                Create Manifest & Queue Transfer
              </Button>
            </form>
          </PanelBody>
        </Panel>
      )}

      {tab === 'receive' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Panel>
            <PanelHeader
              icon={<QrCode />}
              title="Time-Limited QR Pairing"
              description="Binds to a scoped, expiring session — never grants blanket access to all patient records."
            />
            <PanelBody className="flex flex-col items-center gap-4 text-center">
              <div className={`rounded-2xl bg-white p-4 transition ${qrRevoked ? 'opacity-25 grayscale' : ''}`}>
                <QRCodeSVG value={qrPayload} size={184} level="M" />
              </div>
              <div className="space-y-1 text-xs">
                <p>
                  Session <Mono>{qrSessionId}</Mono> · Scope: <Mono>{studyId}</Mono>
                </p>
                <p className="font-mono text-primary">
                  {qrRevoked ? 'Session revoked' : `Expires in ${Math.floor(qrCountdown / 60)}m ${qrCountdown % 60}s`}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setQrRevoked(false)
                    setQrSeed((s) => s + 1)
                  }}
                >
                  <RefreshCw /> Rotate session
                </Button>
                <Button type="button" size="sm" variant="danger" onClick={() => setQrRevoked(true)}>
                  Revoke session
                </Button>
              </div>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader icon={<AlertTriangle />} title="Hybrid Connection Strategy" />
            <PanelBody className="space-y-3 text-xs leading-relaxed text-muted-foreground">
              <p>
                <strong className="text-foreground">1. Resumable FastAPI Relay (canonical):</strong> Durable source of transfer state, chunk verification, and audit trail.
              </p>
              <p>
                <strong className="text-foreground">2. Optional WebRTC DataChannel:</strong> Used when both endpoints are online and paired via QR signalling for lower-latency direct transfer.
              </p>
              <p>
                <strong className="text-foreground">3. TURN Fallback:</strong> If peers cannot establish a direct route, traffic traverses TURN relay — AYUSETHU never falsely claims all traffic bypasses servers.
              </p>
            </PanelBody>
          </Panel>
        </div>
      )}
    </div>
  )
}
