import * as React from 'react'
import { useSearchParams } from 'react-router'
import {
  Calendar,
  Download,
  FileText,
  Folder,
  FolderHeart,
  Mail,
  PencilLine,
  Plus,
  Search,
  Share2,
  ShieldOff,
  Upload,
} from 'lucide-react'
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel'
import { Button } from '@/components/ui/button'
import { Input, Label, NativeSelect } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Tabs } from '@/components/ui/primitives'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { EmptyState, PageHeader, SourceBadge } from '@/components/feedback/states'
import { useRecords, useShares } from '@/services/queries'
import { useSessionStore } from '@/stores/session'
import { api } from '@/services/api/endpoints'
import { isApiConfigured } from '@/lib/env'
import { useQueryClient } from '@tanstack/react-query'
import { qk } from '@/services/queries'
import { formatBytes, formatDate } from '@/lib/utils'
import type { MedicalRecord, RecordCategory, Role, ShareGrant } from '@/types/domain'
import { toast } from 'sonner'

const FOLDERS = ['All', 'Hospital visits', 'Prescriptions', 'Imaging', 'Lab reports', 'WoundLens'] as const

export function HealthBridgePage() {
  const [params] = useSearchParams()
  const qc = useQueryClient()
  const isDemo = useSessionStore((s) => s.isDemo)
  const recordsQuery = useRecords()
  const sharesQuery = useShares()

  const [tab, setTab] = React.useState('documents')
  const [folder, setFolder] = React.useState<string>('All')
  const [categoryFilter, setCategoryFilter] = React.useState<string>('all')
  const [search, setSearch] = React.useState('')
  const [addedRecords, setAddedRecords] = React.useState<MedicalRecord[]>([])
  const [correctedFields, setCorrectedFields] = React.useState<Record<string, { key: string; value: string; corrected?: boolean }[]>>({})
  const [selectedId, setSelectedId] = React.useState<string>('rec-1')
  const [uploadOpen, setUploadOpen] = React.useState(params.get('action') === 'upload' || params.get('action') === 'scan')
  const [dragActive, setDragActive] = React.useState(false)

  // Sharing state
  const [addedShares, setAddedShares] = React.useState<ShareGrant[]>([])
  const [revokedIds, setRevokedIds] = React.useState<Record<string, string>>({})
  const [shareEmail, setShareEmail] = React.useState('')
  const [shareRole, setShareRole] = React.useState<Role>('clinician')
  const [sharePurpose, setSharePurpose] = React.useState('Specialist consultation')
  const [shareHours, setShareHours] = React.useState('48')

  const allRecords = React.useMemo(() => [...addedRecords, ...(recordsQuery.data?.data ?? [])], [addedRecords, recordsQuery.data?.data])
  const allShares = React.useMemo(
    () =>
      [...addedShares, ...(sharesQuery.data?.data ?? [])].map((s) =>
        revokedIds[s.id] ? { ...s, revokedAt: revokedIds[s.id] } : s,
      ),
    [addedShares, sharesQuery.data?.data, revokedIds],
  )

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    return allRecords.filter((r) => {
      if (folder !== 'All' && r.folder !== folder) return false
      if (categoryFilter !== 'all' && r.category !== categoryFilter) return false
      if (q && !r.title.toLowerCase().includes(q) && !(r.facility ?? '').toLowerCase().includes(q)) return false
      return true
    })
  }, [allRecords, folder, categoryFilter, search])

  const selected = allRecords.find((r) => r.id === selectedId) ?? filtered[0] ?? null
  const activeFields = selected ? (correctedFields[selected.id] ?? selected.extractedFields ?? []) : []

  const addLocalFiles = async (files: FileList | null) => {
    if (!files?.length) return
    if (isApiConfigured && !isDemo) {
      for (const f of Array.from(files)) {
        const form = new FormData()
        form.append('file', f)
        form.append('title', f.name)
        form.append('category', f.type.includes('image') ? 'image' : 'report')
        form.append('folder', f.type.includes('image') ? 'WoundLens' : 'Hospital visits')
        await api.records.upload(form)
      }
      await qc.invalidateQueries({ queryKey: qk.records })
      setUploadOpen(false)
      toast.success('Document(s) encrypted with AES-256-GCM and stored in HealthBridge.')
      return
    }
    const next: MedicalRecord[] = Array.from(files).map((f, idx) => ({
      id: `rec-local-${Date.now()}-${idx}`,
      title: f.name,
      category: (f.type.includes('image') ? 'image' : 'report') as RecordCategory,
      folder: f.type.includes('image') ? 'WoundLens' : 'Hospital visits',
      recordDate: new Date().toISOString(),
      uploadedAt: new Date().toISOString(),
      mimeType: f.type || 'application/octet-stream',
      byteSize: f.size,
      ocrStatus: 'pending',
      tags: ['uploaded'],
    }))
    setAddedRecords((p) => [...next, ...p])
    if (next[0]) setSelectedId(next[0].id)
    setUploadOpen(false)
    toast.success(`${next.length} document(s) staged in HealthBridge${isDemo ? ' (session only)' : ''}.`)
  }

  const updateFieldValue = (recordId: string, idx: number, value: string) => {
    const base = correctedFields[recordId] ?? allRecords.find((r) => r.id === recordId)?.extractedFields ?? []
    const copy = base.map((item, i) => (i === idx ? { ...item, value, corrected: true } : item))
    setCorrectedFields((p) => ({ ...p, [recordId]: copy }))
  }

  const createShare = (e: React.FormEvent) => {
    e.preventDefault()
    if (!shareEmail.trim() || !selected) return
    const hours = Math.max(1, Number(shareHours) || 48)
    const grant: ShareGrant = {
      id: `share-${Date.now()}`,
      recordIds: [selected.id],
      recipient: shareEmail.trim(),
      recipientRole: shareRole,
      purpose: sharePurpose,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + hours * 3600_000).toISOString(),
    }
    setAddedShares((p) => [grant, ...p])
    setShareEmail('')
    toast.success('Consent-scoped share grant staged (SMTP invitation requires backend mailer).')
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="HealthBridge · Private Document Vault"
        title="Medical Records, OCR Extraction & Consent Sharing"
        description="Organise discharge summaries, prescriptions, lab reports, and imaging references with user-editable OCR fields and revocable sharing."
        badge={<SourceBadge source={recordsQuery.data?.source} />}
        actions={
          <Button size="sm" onClick={() => setUploadOpen(true)}>
            <Plus /> Add document
          </Button>
        }
      />

      <Tabs
        value={tab}
        onValueChange={setTab}
        layoutId="healthbridge-tabs"
        items={[
          { value: 'documents', label: 'Document Vault', icon: <FolderHeart /> },
          { value: 'timeline', label: 'Medical History Timeline', icon: <Calendar /> },
          { value: 'sharing', label: 'Consent & Sharing', icon: <Share2 /> },
        ]}
      />

      {tab === 'documents' && (
        <div className="grid gap-5 lg:grid-cols-[220px_1fr_340px]">
          {/* Folder rail */}
          <Panel>
            <PanelHeader title="Folders" />
            <PanelBody className="space-y-1 p-3">
              {FOLDERS.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFolder(f)}
                  className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium transition ${
                    folder === f ? 'bg-primary/12 text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  }`}
                >
                  <Folder className="size-3.5 shrink-0" aria-hidden />
                  <span>{f}</span>
                </button>
              ))}
            </PanelBody>
          </Panel>

          {/* Search & document list */}
          <Panel>
            <PanelBody className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-3.5 size-4 text-muted-foreground" aria-hidden />
                  <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search title or facility…" className="pl-9" />
                </div>
                <NativeSelect aria-label="Filter by category" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="w-auto">
                  <option value="all">All types</option>
                  <option value="report">Reports</option>
                  <option value="prescription">Prescriptions</option>
                  <option value="discharge_summary">Discharge summaries</option>
                  <option value="imaging">Imaging</option>
                  <option value="lab">Lab reports</option>
                  <option value="image">Images</option>
                </NativeSelect>
              </div>

              <div className="space-y-2">
                {filtered.length === 0 ? (
                  <EmptyState title="No documents match your filter" />
                ) : (
                  filtered.map((rec) => (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => setSelectedId(rec.id)}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left text-xs transition ${
                        selected?.id === rec.id ? 'border-primary bg-primary/10' : 'border-border hover:border-border-strong'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-muted text-primary">
                          <FileText className="size-4" aria-hidden />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-semibold">{rec.title}</p>
                          <p className="text-muted-foreground">
                            {rec.facility ?? rec.folder} · {formatDate(rec.recordDate)} · {formatBytes(rec.byteSize)}
                          </p>
                        </div>
                      </div>
                      <Badge tone={rec.ocrStatus === 'extracted' ? 'success' : rec.ocrStatus === 'pending' ? 'warning' : 'neutral'}>
                        OCR: {rec.ocrStatus}
                      </Badge>
                    </button>
                  ))
                )}
              </div>
            </PanelBody>
          </Panel>

          {/* Document metadata & editable OCR view */}
          <Panel>
            <PanelHeader icon={<PencilLine />} title="Details & Editable OCR" />
            <PanelBody className="space-y-4 text-xs">
              {selected ? (
                <>
                  <div className="space-y-1 rounded-xl border border-border p-3">
                    <p className="font-semibold">{selected.title}</p>
                    <p className="text-muted-foreground">MIME: {selected.mimeType}</p>
                    <p className="text-muted-foreground">Recorded: {formatDate(selected.recordDate)}</p>
                  </div>

                  <div className="space-y-2.5">
                    <p className="font-semibold">Extracted fields (correct if OCR misread)</p>
                    {activeFields.length === 0 ? (
                      <p className="text-muted-foreground">No OCR fields extracted for this item yet.</p>
                    ) : (
                      activeFields.map((f, idx) => (
                        <div key={f.key} className="space-y-1">
                          <div className="flex items-center justify-between">
                            <Label className="text-[11px]">{f.key}</Label>
                            {f.corrected && <Badge tone="primary">User corrected</Badge>}
                          </div>
                          <Input
                            value={f.value}
                            onChange={(e) => updateFieldValue(selected.id, idx, e.target.value)}
                            className="h-9 text-xs"
                          />
                        </div>
                      ))
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2">
                    <Button type="button" size="sm" variant="outline" onClick={() => setTab('sharing')}>
                      <Share2 /> Share record
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => toast.info('Signed download/export request staged (requires MinIO/FastAPI backend).')}
                    >
                      <Download /> Request export
                    </Button>
                  </div>
                </>
              ) : (
                <p className="text-muted-foreground">Select a document to inspect metadata and OCR fields.</p>
              )}
            </PanelBody>
          </Panel>
        </div>
      )}

      {tab === 'timeline' && (
        <Panel>
          <PanelHeader icon={<Calendar />} title="Chronological Medical History Timeline" />
          <PanelBody className="space-y-3">
            {[...allRecords]
              .sort((a, b) => new Date(b.recordDate).getTime() - new Date(a.recordDate).getTime())
              .map((rec) => (
                <div key={rec.id} className="flex items-start gap-4 rounded-xl border border-border p-4 text-xs">
                  <div className="w-24 shrink-0 font-mono text-muted-foreground">{formatDate(rec.recordDate)}</div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{rec.title}</p>
                    <p className="text-muted-foreground">
                      {rec.facility ?? 'Patient upload'} · Category: {rec.category.replace('_', ' ')}
                    </p>
                  </div>
                  <Badge tone="neutral">{rec.folder}</Badge>
                </div>
              ))}
          </PanelBody>
        </Panel>
      )}

      {tab === 'sharing' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Panel>
            <PanelHeader icon={<Mail />} title="Create Consent-Scoped Share & SMTP Invite" description="Share only selected records with explicit expiry and instant revocation." />
            <PanelBody>
              <form onSubmit={createShare} className="space-y-3.5 text-xs">
                <div className="space-y-1">
                  <Label>Selected document</Label>
                  <p className="rounded-xl border border-border bg-muted/40 px-3 py-2 font-medium">{selected?.title ?? 'None selected'}</p>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="share-email">Recipient email (clinician or caregiver)</Label>
                  <Input id="share-email" type="email" required value={shareEmail} onChange={(e) => setShareEmail(e.target.value)} placeholder="specialist@facility.org" />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="share-role">Recipient role</Label>
                    <NativeSelect id="share-role" value={shareRole} onChange={(e) => setShareRole(e.target.value as Role)}>
                      <option value="clinician">Clinician</option>
                      <option value="caregiver">Family / Caregiver</option>
                      <option value="chw">Community Health Worker</option>
                    </NativeSelect>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="share-expiry">Expires in (hours)</Label>
                    <Input id="share-expiry" type="number" min={1} max={720} value={shareHours} onChange={(e) => setShareHours(e.target.value)} />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="share-purpose">Purpose</Label>
                  <Input id="share-purpose" value={sharePurpose} onChange={(e) => setSharePurpose(e.target.value)} />
                </div>
                <Button type="submit" size="md">
                  <Share2 /> Grant scoped access
                </Button>
              </form>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader title="Active & Revoked Share Grants" action={<SourceBadge source={sharesQuery.data?.source} />} />
            <PanelBody className="space-y-2.5 text-xs">
              {allShares.map((s) => {
                const revoked = Boolean(s.revokedAt)
                return (
                  <div key={s.id} className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{s.recipient}</p>
                      <p className="text-muted-foreground">
                        {s.recipientRole} · {s.purpose} · Expires {formatDate(s.expiresAt)}
                      </p>
                    </div>
                    {revoked ? (
                      <Badge tone="danger">Revoked</Badge>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setRevokedIds((p) => ({ ...p, [s.id]: new Date().toISOString() }))
                          toast.info('Share grant revoked.')
                        }}
                      >
                        <ShieldOff /> Revoke
                      </Button>
                    )}
                  </div>
                )
              })}
            </PanelBody>
          </Panel>
        </div>
      )}

      <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
        <DialogContent title="Upload to HealthBridge" description="Drag and drop medical reports, prescriptions, or scan images.">
          <label
            onDragOver={(e) => { e.preventDefault(); setDragActive(true) }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragActive(false)
              addLocalFiles(e.dataTransfer.files)
            }}
            className={`flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-8 text-center transition ${
              dragActive ? 'border-primary bg-primary/10' : 'border-border-strong hover:border-primary/50'
            }`}
          >
            <Upload className="size-8 text-primary" aria-hidden />
            <div>
              <p className="text-sm font-semibold">Drop files here or click to browse</p>
              <p className="mt-1 text-xs text-muted-foreground">Supports PDF, JPEG, PNG, and DICOM references.</p>
            </div>
            <input type="file" multiple className="sr-only" onChange={(e) => addLocalFiles(e.target.files)} />
          </label>
        </DialogContent>
      </Dialog>
    </div>
  )
}
