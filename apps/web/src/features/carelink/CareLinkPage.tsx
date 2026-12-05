import * as React from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { useQueryClient } from '@tanstack/react-query'
import {
  CheckCircle2,
  FlaskConical,
  Link2,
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
import { DemoBadge, EmptyState, PageHeader } from '@/components/feedback/states'
import { qk, useAudit, useStudies, useTransfers } from '@/services/queries'
import { api } from '@/services/api/endpoints'
import { describeError } from '@/services/api/client'
import { WebRTCDataChannelClient, type WebRTCConnectionState } from '@/services/carelink/webrtc'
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
  const qc = useQueryClient()
  const isDemo = useSessionStore((s) => s.isDemo)
  const user = useSessionStore((s) => s.user)
  const accessToken = useSessionStore((s) => s.accessToken)
  const transfersQuery = useTransfers()
  const studiesQuery = useStudies()
  const auditQuery = useAudit()

  const [tab, setTab] = React.useState('transfers')
  const [queueItems, setQueueItems] = React.useState<QueuedTransfer[]>([])
  const [selectedId, setSelectedId] = React.useState<string>('')
  const [fileMap, setFileMap] = React.useState<Record<string, File>>({})
  const [uploadingTx, setUploadingTx] = React.useState(false)

  // Sender form state
  const [studyId, setStudyId] = React.useState('')
  const [recipient, setRecipient] = React.useState(isDemo ? 'Dr. Demo Specialist — Tertiary Radiology Centre' : '')
  const [localFile, setLocalFile] = React.useState<File | null>(null)
  const [localSha, setLocalSha] = React.useState<string | null>(null)
  const [consentChecked, setConsentChecked] = React.useState(false)

  // QR pairing + WebRTC state
  const [qrSeed, setQrSeed] = React.useState(1)
  const [qrRevoked, setQrRevoked] = React.useState(false)
  const [pairToken, setPairToken] = React.useState<string>('')
  const [confirmTokenInput, setConfirmTokenInput] = React.useState('')
  const qrCountdown = useCountdown(300, qrSeed)
  const [qrSessionId] = React.useState(() => crypto.randomUUID().slice(0, 12))
  const [rtcState, setRtcState] = React.useState<WebRTCConnectionState>('idle')
  const [rtcNote, setRtcNote] = React.useState<string>('')
  const rtcRef = React.useRef<WebRTCDataChannelClient | null>(null)

  React.useEffect(() => {
    return () => {
      rtcRef.current?.close()
    }
  }, [])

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
  }, [transfersQuery.data?.data, queueItems, isDemo])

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

  const uploadChunksForTransfer = async (txId: string, file: File, chunkIndices?: number[]) => {
    const chunkSize = 65536
    const totalChunks = Math.max(1, Math.ceil(file.size / chunkSize))
    const targetIndices = chunkIndices ?? Array.from({ length: totalChunks }, (_, i) => i)

    setUploadingTx(true)
    try {
      for (const idx of targetIndices) {
        const start = idx * chunkSize
        const end = Math.min(file.size, start + chunkSize)
        const blob = file.slice(start, end)
        const chunkSha = await sha256Hex(await blob.arrayBuffer())
        await api.transfers.putChunk(txId, 'primary-object', idx, blob, chunkSha, `${txId}:0:${idx}`)
      }
      const verified = await api.transfers.verify(txId)
      await qc.invalidateQueries({ queryKey: qk.transfers })
      await qc.invalidateQueries({ queryKey: qk.audit })
      if (verified.integrity === 'verified') {
        toast.success('All chunks uploaded and final SHA-256 verified.')
      } else {
        toast.error('Final SHA-256 mismatch detected.')
      }
    } catch (err) {
      toast.error(describeError(err))
    } finally {
      setUploadingTx(false)
    }
  }

  const createTransfer = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!consentChecked) {
      toast.error('Confirm share consent before creating a manifest.')
      return
    }
    if (!recipient.trim()) {
      toast.error('Specify an authorised recipient and destination.')
      return
    }

    if (!isDemo) {
      if (!localFile || !localSha) {
        toast.error('Select a local medical file or DICOM archive to hash and upload.')
        return
      }
      try {
        const chunkSize = 65536
        const manifest = await api.transfers.create({
          study_id: studyId || undefined,
          study_description: localFile.name,
          source_facility: user?.facilities[0]?.facilityName ?? 'Sending Client',
          destination: recipient.trim(),
          recipient_name: recipient.split('—')[0]?.trim() || recipient.trim(),
          total_bytes: localFile.size,
          chunk_size: chunkSize,
          expected_sha256: localSha,
          consent: true,
          path: 'relay',
        })
        setFileMap((p) => ({ ...p, [manifest.id]: localFile }))
        setSelectedId(manifest.id)
        setTab('transfers')
        toast.success('Manifest created — uploading verified SHA-256 chunks…')
        await uploadChunksForTransfer(manifest.id, localFile)
      } catch (err) {
        toast.error(describeError(err))
      }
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
      isDemoSimulation: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    await putQueuedTransfer(newTx)
    await refreshQueue()
    setSelectedId(newTx.id)
    setTab('transfers')
    toast.success('Demo transfer manifest created in IndexedDB.')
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

  const startWebRtcPeer = async (role: 'sender' | 'receiver') => {
    if (!accessToken || isDemo) {
      toast.info('Sign in with a backend account to establish WebRTC peer signalling.')
      return
    }
    const room = active?.id || qrSessionId
    rtcRef.current?.close()
    const client = new WebRTCDataChannelClient({
      onState: (s, d) => {
        setRtcState(s)
        if (d) setRtcNote(d)
      },
      onFileReceived: async (payload) => {
        const ab = new Uint8Array(payload.bytes).buffer
        const digest = await sha256Hex(ab)
        if (digest.toLowerCase() === payload.expectedSha256.toLowerCase()) {
          toast.success(`WebRTC DataChannel received '${payload.name}' — SHA-256 verified.`)
        } else {
          toast.error('WebRTC received file failed SHA-256 verification.')
        }
      },
    })
    rtcRef.current = client
    try {
      await client.connect(room, accessToken, role)
    } catch (err) {
      setRtcState('failed_fallback_relay')
      setRtcNote(describeError(err))
    }
  }

  const generateTransferPairQr = async () => {
    if (!active || isDemo) {
      setQrRevoked(false)
      setQrSeed((s) => s + 1)
      return
    }
    try {
      const res = await api.transfers.createPair(active.id, 300)
      setPairToken(res.token)
      setQrRevoked(false)
      setQrSeed((s) => s + 1)
      toast.success('Scoped receiver pairing QR created (5 min TTL).')
    } catch (err) {
      toast.error(describeError(err))
    }
  }

  const handleConfirmPairToken = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!confirmTokenInput.trim() || isDemo) return
    try {
      const res = await api.transfers.confirmPair(confirmTokenInput.trim())
      await qc.invalidateQueries({ queryKey: qk.transfers })
      toast.success(`Receiver confirmed for transfer ${res.transferId.slice(0, 8)}…`)
      setConfirmTokenInput('')
    } catch (err) {
      toast.error(describeError(err))
    }
  }

  const qrPayload = JSON.stringify({
    v: 1,
    sessionId: active?.id ?? qrSessionId,
    pairToken: pairToken || undefined,
    scope: 'single-study-handoff',
    expiresInSec: qrCountdown,
    revoked: qrRevoked,
  })

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="CareLink · Offline-First Transfer Engine"
        title="Resumable Medical Handoff & Integrity Verification"
        description="Canonical chunked FastAPI relay with SHA-256 integrity checks, optional WebRTC DataChannel signalling, and separate clinical review state."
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
          { value: 'receive', label: 'Receive, QR & WebRTC', icon: <QrCode /> },
        ]}
      />

      {tab === 'transfers' && (
        <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
          <Panel>
            <PanelHeader title="Queued & Active Handoffs" />
            <PanelBody className="space-y-2.5">
              {mergedTransfers.length === 0 ? (
                <EmptyState
                  title="No transfers yet"
                  description="Start a new SHA-256 verified transfer in the New Transfer tab."
                  action={<Button size="sm" onClick={() => setTab('send')}>New Transfer</Button>}
                />
              ) : (
                mergedTransfers.map((tx) => {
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
                })
              )}
            </PanelBody>
          </Panel>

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

                  {isDemo ? (
                    <div className="rounded-2xl border border-warning/30 bg-warning/[0.06] p-4">
                      <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-warning">
                        <FlaskConical className="size-4" aria-hidden />
                        <span>Demo transfer state simulation (persists to IndexedDB — refresh safe)</span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" size="sm" variant="outline" onClick={() => persistUpdate({ status: 'PAUSED', throughputBps: 0 })}>
                          <WifiOff /> Simulate network drop
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => persistUpdate({ status: 'VERIFYING', transferredBytes: active.totalBytes, verifiedBytes: active.totalBytes, missingChunks: 0 })}
                        >
                          <Play /> Resume missing chunks
                        </Button>
                        <Button type="button" size="sm" variant="secondary" onClick={() => persistUpdate({ status: 'RECEIVED', computedSha256: active.expectedSha256, integrity: 'verified', missingChunks: 0 })}>
                          <ShieldCheck /> Verify SHA-256
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() =>
                            persistUpdate({
                              status: 'ACKNOWLEDGED',
                              receiptAcknowledgedAt: new Date().toISOString(),
                              receiptAcknowledgedBy: user?.displayName ?? 'Dr. Demo Specialist',
                              reviewStatus: 'in_review',
                            })
                          }
                        >
                          <CheckCircle2 /> Record acknowledgement
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        loading={uploadingTx}
                        onClick={async () => {
                          try {
                            const r = await api.transfers.resume(active.id)
                            const attachedFile = fileMap[active.id]
                            if (r.missingChunks.length > 0 && attachedFile) {
                              await uploadChunksForTransfer(active.id, attachedFile, r.missingChunks)
                            } else {
                              await qc.invalidateQueries({ queryKey: qk.transfers })
                              toast.info(`${r.missingChunks.length} missing chunk(s) reported by backend.`)
                            }
                          } catch (err) {
                            toast.error(describeError(err))
                          }
                        }}
                      >
                        <RefreshCw /> Resume Missing Chunks
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={async () => {
                          try {
                            const res = await api.transfers.verify(active.id)
                            await qc.invalidateQueries({ queryKey: qk.transfers })
                            toast.success(`Verify result: ${res.integrity}`)
                          } catch (err) {
                            toast.error(describeError(err))
                          }
                        }}
                      >
                        <ShieldCheck /> Verify SHA-256
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={active.integrity !== 'verified' || active.status === 'ACKNOWLEDGED'}
                        onClick={async () => {
                          try {
                            await api.transfers.acknowledge(active.id, { note: 'Verified in CareLink', review_status: 'in_review' })
                            await qc.invalidateQueries({ queryKey: qk.transfers })
                            await qc.invalidateQueries({ queryKey: qk.audit })
                            toast.success('Receipt acknowledged cleanly.')
                          } catch (err) {
                            toast.error(describeError(err))
                          }
                        }}
                      >
                        <CheckCircle2 /> Acknowledge Receipt
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="danger"
                        disabled={active.status === 'ACKNOWLEDGED' || active.status === 'CANCELLED'}
                        onClick={async () => {
                          try {
                            await api.transfers.cancel(active.id, 'Cancelled from CareLink UI')
                            await qc.invalidateQueries({ queryKey: qk.transfers })
                            toast.info('Transfer cancelled.')
                          } catch (err) {
                            toast.error(describeError(err))
                          }
                        }}
                      >
                        <XCircle /> Cancel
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
            description="Computes real Web Crypto SHA-256 for your medical file and uploads verified 64 KB chunks to the durable FastAPI relay."
          />
          <PanelBody>
            <form onSubmit={createTransfer} className="space-y-4">
              {(studiesQuery.data?.data ?? []).length > 0 && (
                <div className="space-y-1.5">
                  <Label htmlFor="tx-study">Optional linked DICOM study</Label>
                  <NativeSelect id="tx-study" value={studyId} onChange={(e) => setStudyId(e.target.value)}>
                    <option value="">None — upload direct medical archive/file</option>
                    {(studiesQuery.data?.data ?? []).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.description} ({s.modalitySummary.join('/')} · {formatBytes(s.totalBytes)})
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="tx-file">Select file to hash (Web Crypto SHA-256) and send</Label>
                <Input id="tx-file" type="file" onChange={onLocalFilePick} />
                {localSha && (
                  <p className="text-xs text-success">
                    Computed SHA-256: <Mono>{localSha}</Mono>
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tx-recipient">Authorised recipient & facility</Label>
                <Input id="tx-recipient" value={recipient} onChange={(e) => setRecipient(e.target.value)} placeholder="e.g. Radiology Desk — Victoria Hospital" />
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border p-3 text-xs">
                <Checkbox checked={consentChecked} onCheckedChange={(v) => setConsentChecked(Boolean(v))} />
                <span>I confirm explicit share consent for the selected study and recipient scope.</span>
              </label>

              <Button type="submit" size="lg" loading={uploadingTx}>
                Create Manifest & Upload Verified Chunks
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
              title="Time-Limited Transfer Pairing"
              description="Binds receiver identity to one transfer session — never grants blanket record access."
            />
            <PanelBody className="flex flex-col items-center gap-4 text-center text-xs">
              <div className={`rounded-2xl bg-white p-4 transition ${qrRevoked ? 'opacity-25 grayscale' : ''}`}>
                <QRCodeSVG value={qrPayload} size={184} level="M" />
              </div>
              <div className="space-y-1">
                <p>
                  Session <Mono>{active?.id ?? qrSessionId}</Mono> {pairToken && <>· Token <Mono>{truncateMiddle(pairToken, 8, 6)}</Mono></>}
                </p>
                <p className="font-mono text-primary">
                  {qrRevoked ? 'Session revoked' : `Expires in ${Math.floor(qrCountdown / 60)}m ${qrCountdown % 60}s`}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="outline" onClick={generateTransferPairQr}>
                  <RefreshCw /> Issue / Rotate Pair Token
                </Button>
                <Button type="button" size="sm" variant="danger" onClick={() => setQrRevoked(true)}>
                  Revoke session
                </Button>
              </div>
              <form onSubmit={handleConfirmPairToken} className="mt-2 flex w-full gap-2 border-t border-border pt-3">
                <Input value={confirmTokenInput} onChange={(e) => setConfirmTokenInput(e.target.value)} placeholder="Paste receiver pair token to confirm…" />
                <Button type="submit" size="sm">Confirm</Button>
              </form>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader icon={<Link2 />} title="WebRTC DataChannel & Hybrid Relay" />
            <PanelBody className="space-y-3 text-xs leading-relaxed text-muted-foreground">
              <div className="rounded-xl border border-border p-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-foreground">Peer Connection State</span>
                  <Badge tone={rtcState === 'connected' ? 'success' : rtcState === 'failed_fallback_relay' ? 'warning' : 'neutral'}>
                    {rtcState}
                  </Badge>
                </div>
                {rtcNote && <p className="mt-1 text-[11px]">{rtcNote}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant="secondary" onClick={() => startWebRtcPeer('sender')}>
                    <Send /> Join as Sender Peer
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => startWebRtcPeer('receiver')}>
                    <Pause /> Join as Receiver Peer
                  </Button>
                </div>
              </div>
              <p>
                <strong className="text-foreground">1. Canonical Resumable Relay:</strong> Durable source of transfer state, chunk SHA-256 verification, and audit log.
              </p>
              <p>
                <strong className="text-foreground">2. WebRTC DataChannel Fast Path:</strong> Exchanges SDP & ICE candidates via <Mono>/ws/carelink</Mono> with STUN/TURN from <Mono>/ice-config</Mono>.
              </p>
              <p>
                <strong className="text-foreground">3. Honest TURN Note:</strong> When symmetric NAT requires TURN, traffic traverses TURN servers rather than bypassing them.
              </p>
            </PanelBody>
          </Panel>
        </div>
      )}
    </div>
  )
}
