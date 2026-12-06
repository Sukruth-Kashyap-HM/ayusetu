import * as React from 'react'
import { useSearchParams } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import {
  Calendar,
  Download,
  Eye,
  FileText,
  Folder,
  FolderHeart,
  Lock,
  Mail,
  PencilLine,
  Plus,
  Save,
  Search,
  Send,
  Share2,
  ShieldAlert,
  ShieldOff,
  Trash2,
  Upload,
} from 'lucide-react'
import { Panel, PanelBody, PanelHeader, Mono } from '@/components/ui/panel'
import { Button } from '@/components/ui/button'
import { Input, Label, NativeSelect } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Tabs } from '@/components/ui/primitives'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { EmptyState, PageHeader, RequireLiveAuthNotice, SourceBadge } from '@/components/feedback/states'
import { qk, useRecords, useShares } from '@/services/queries'
import { useSessionStore } from '@/stores/session'
import { api } from '@/services/api/endpoints'
import { describeError } from '@/services/api/client'
import { isApiConfigured } from '@/lib/env'
import { formatBytes, formatDate } from '@/lib/utils'
import type { MedicalRecord, RecordCategory, Role } from '@/types/domain'
import { toast } from 'sonner'

const FOLDERS = ['All', 'Hospital visits', 'Prescriptions', 'Imaging', 'Lab reports', 'WoundLens'] as const
type VaultFolder = Exclude<(typeof FOLDERS)[number], 'All'>

export function HealthBridgePage() {
  const [params] = useSearchParams()
  const qc = useQueryClient()
  const isDemo = useSessionStore((s) => s.isDemo)
  const accessToken = useSessionStore((s) => s.accessToken)
  const recordsQuery = useRecords()
  const sharesQuery = useShares()

  const [tab, setTab] = React.useState('documents')
  const [folder, setFolder] = React.useState<string>('All')
  const [categoryFilter, setCategoryFilter] = React.useState<string>('all')
  const [search, setSearch] = React.useState('')
  const [localFallbackRecords, setLocalFallbackRecords] = React.useState<MedicalRecord[]>([])
  const [correctedFields, setCorrectedFields] = React.useState<Record<string, { key: string; value: string; corrected?: boolean }[]>>({})
  const [selectedId, setSelectedId] = React.useState<string>('')
  const [uploadOpen, setUploadOpen] = React.useState(params.get('action') === 'upload' || params.get('action') === 'scan')
  const [dragActive, setDragActive] = React.useState(false)

  // Persistent upload metadata form
  const [uploadTitle, setUploadTitle] = React.useState('')
  const [uploadCategory, setUploadCategory] = React.useState<RecordCategory>('report')
  const [uploadFolder, setUploadFolder] = React.useState<VaultFolder>('Hospital visits')
  const [uploadFacility, setUploadFacility] = React.useState('')
  const [uploading, setUploading] = React.useState(false)
  const [uploadError, setUploadError] = React.useState<string | null>(null)
  const [savingFields, setSavingFields] = React.useState(false)
  const [deletingId, setDeletingId] = React.useState<string | null>(null)
  const [downloadingId, setDownloadingId] = React.useState<string | null>(null)
  const [previewDoc, setPreviewDoc] = React.useState<{ title: string; mimeType: string; url?: string; text?: string } | null>(null)
  const [previewLoading, setPreviewLoading] = React.useState(false)
  const [transferEmail, setTransferEmail] = React.useState('')
  const [transferNote, setTransferNote] = React.useState('')
  const [sendingEmail, setSendingEmail] = React.useState(false)
  const [emailStatus, setEmailStatus] = React.useState<{ ok: boolean; message: string } | null>(null)

  // Real sharing form state
  const [shareEmail, setShareEmail] = React.useState('')
  const [shareRole, setShareRole] = React.useState<Role>('clinician')
  const [sharePurpose, setSharePurpose] = React.useState('Doctor consultation')
  const [shareHours, setShareHours] = React.useState('48')
  const [sharing, setSharing] = React.useState(false)

  const backendRecords = recordsQuery.data?.data ?? []
  const allRecords = React.useMemo(
    () => (isDemo && !accessToken ? [...localFallbackRecords, ...backendRecords] : backendRecords),
    [isDemo, accessToken, localFallbackRecords, backendRecords],
  )
  const allShares = sharesQuery.data?.data ?? []

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    return allRecords.filter((r) => {
      if (folder !== 'All' && r.folder !== folder) return false
      if (categoryFilter !== 'all' && r.category !== categoryFilter) return false
      if (q && !r.title.toLowerCase().includes(q) && !(r.facility ?? '').toLowerCase().includes(q)) return false
      return true
    })
  }, [allRecords, folder, categoryFilter, search])

  const selected = allRecords.find((r) => r.id === selectedId) ?? filtered[0] ?? allRecords[0] ?? null
  const activeFields = selected ? (correctedFields[selected.id] ?? selected.extractedFields ?? []) : []

  const inferCategoryAndFolder = (f: File): { cat: RecordCategory; fld: VaultFolder } => {
    if (f.type.includes('image')) return { cat: 'image', fld: 'WoundLens' }
    if (f.name.toLowerCase().endsWith('.dcm')) return { cat: 'imaging', fld: 'Imaging' }
    return { cat: uploadCategory, fld: uploadFolder }
  }

  const handleUploadFiles = async (files: FileList | null) => {
    const pickedFiles = files ? Array.from(files) : []
    if (!pickedFiles.length) return
    setUploadError(null)
    setUploading(true)
    try {
      if (isApiConfigured && accessToken) {
        let lastCreated: MedicalRecord | null = null
        for (const f of pickedFiles) {
          const auto = inferCategoryAndFolder(f)
          const form = new FormData()
          form.append('file', f)
          form.append('title', uploadTitle.trim() || f.name)
          form.append('category', uploadTitle.trim() ? uploadCategory : auto.cat)
          form.append('folder', uploadTitle.trim() ? uploadFolder : auto.fld)
          if (uploadFacility.trim()) form.append('facility_name', uploadFacility.trim())
          lastCreated = await api.records.upload(form)
        }
        await qc.invalidateQueries({ queryKey: qk.records })
        if (lastCreated) {
          setSelectedId(lastCreated.id)
          setFolder('All')
          setCategoryFilter('all')
        }
        setUploadTitle('')
        setUploadFacility('')
        setUploadOpen(false)
        toast.success(`Stored ${pickedFiles.length} document(s) permanently in your encrypted AES-256-GCM Vault.`)
        return
      }

      if (!isApiConfigured || isDemo) {
        const next: MedicalRecord[] = pickedFiles.map((f, idx) => ({
          id: `rec-local-${Date.now()}-${idx}`,
          title: uploadTitle.trim() || f.name,
          category: uploadCategory,
          folder: uploadFolder,
          facility: uploadFacility.trim() || undefined,
          recordDate: new Date().toISOString(),
          uploadedAt: new Date().toISOString(),
          mimeType: f.type || 'application/octet-stream',
          byteSize: f.size,
          ocrStatus: 'pending',
          tags: ['local-only'],
        }))
        setLocalFallbackRecords((p) => [...next, ...p])
        if (next[0]) setSelectedId(next[0].id)
        setUploadOpen(false)
        toast.info('Stored in local session only — sign in with your AYUSETHU account to save to the encrypted database.')
        return
      }

      setUploadError('Please sign in first to save documents into your encrypted vault.')
    } catch (err) {
      const msg = describeError(err)
      setUploadError(msg)
      toast.error(msg)
    } finally {
      setUploading(false)
    }
  }

  const updateFieldValue = (recordId: string, idx: number, value: string) => {
    const base = correctedFields[recordId] ?? allRecords.find((r) => r.id === recordId)?.extractedFields ?? []
    const copy = base.map((item, i) => (i === idx ? { ...item, value, corrected: true } : item))
    setCorrectedFields((p) => ({ ...p, [recordId]: copy }))
  }

  const saveCorrectedFields = async () => {
    if (!selected || !accessToken) return
    setSavingFields(true)
    try {
      await api.records.patch(selected.id, { extracted_fields: activeFields })
      await qc.invalidateQueries({ queryKey: qk.records })
      toast.success('Updated record fields saved to encrypted database.')
    } catch (err) {
      toast.error(describeError(err))
    } finally {
      setSavingFields(false)
    }
  }

  const downloadSelected = async () => {
    if (!selected) return
    if (!accessToken || selected.id.startsWith('rec-')) {
      toast.info('Sign in and upload to Neon database first to download AES-decrypted copies.')
      return
    }
    setDownloadingId(selected.id)
    try {
      const { blob, filename } = await api.records.downloadBlob(selected.id)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename || selected.title
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      toast.success(`Decrypted & downloaded ${filename}.`)
    } catch (err) {
      toast.error(describeError(err))
    } finally {
      setDownloadingId(null)
    }
  }

  const openDecryptedPreview = async () => {
    if (!selected) return
    if (!accessToken || selected.id.startsWith('rec-')) {
      toast.info('Sign in and upload to the encrypted vault to open decrypted previews.')
      return
    }
    setPreviewLoading(true)
    try {
      const { blob, filename } = await api.records.downloadBlob(selected.id)
      const mime = (blob.type || selected.mimeType || '').toLowerCase()
      if (mime.includes('text') || mime.includes('csv') || filename.toLowerCase().endsWith('.txt') || filename.toLowerCase().endsWith('.csv')) {
        const text = await blob.text()
        setPreviewDoc({ title: selected.title, mimeType: mime || 'text/plain', text })
      } else {
        const url = URL.createObjectURL(blob)
        setPreviewDoc({ title: selected.title, mimeType: mime, url })
      }
    } catch (err) {
      toast.error(describeError(err))
    } finally {
      setPreviewLoading(false)
    }
  }

  const sendEmailTransfer = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selected || !transferEmail.trim()) return
    setSendingEmail(true)
    setEmailStatus(null)
    try {
      const res = await api.records.emailTransfer(selected.id, {
        recipient_email: transferEmail.trim(),
        note: transferNote.trim() || undefined,
      })
      if (res.sent) {
        const msg = `Decrypted file "${res.filename}" emailed via SMTP to ${res.recipient}.`
        setEmailStatus({ ok: true, message: msg })
        toast.success(msg)
        setTransferEmail('')
        setTransferNote('')
      } else {
        setEmailStatus({ ok: false, message: res.reason })
        toast.warning(`SMTP error: ${res.reason}`)
      }
    } catch (err) {
      const msg = describeError(err)
      setEmailStatus({ ok: false, message: msg })
      toast.error(msg)
    } finally {
      setSendingEmail(false)
    }
  }

  const composeInGmailFallback = async () => {
    if (!selected) return
    await downloadSelected()
    const to = encodeURIComponent(transferEmail.trim())
    const su = encodeURIComponent(`AYUSETHU Health Record: ${selected.title}`)
    const body = encodeURIComponent(
      `Hello,\n\nSharing my decrypted health record "${selected.title}" from AYUSETHU.\n` +
        (transferNote.trim() ? `Note: ${transferNote.trim()}\n` : '') +
        `\n(The decrypted file "${selected.title}" was just downloaded to your device — please attach it before sending.)`,
    )
    window.open(`https://mail.google.com/mail/?view=cm&fs=1&to=${to}&su=${su}&body=${body}`, '_blank', 'noopener,noreferrer')
  }

  const deleteSelected = async () => {
    if (!selected) return
    if (selected.id.startsWith('rec-local-')) {
      setLocalFallbackRecords((p) => p.filter((x) => x.id !== selected.id))
      return
    }
    if (!accessToken) return
    setDeletingId(selected.id)
    try {
      await api.records.delete(selected.id)
      await qc.invalidateQueries({ queryKey: qk.records })
      setSelectedId('')
      toast.success('Record removed from encrypted vault.')
    } catch (err) {
      toast.error(describeError(err))
    } finally {
      setDeletingId(null)
    }
  }

  const createShare = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!shareEmail.trim() || !selected) return
    if (!accessToken) {
      toast.error('Please sign in with an AYUSETHU account to share encrypted records.')
      return
    }
    setSharing(true)
    try {
      await api.shares.create({
        document_id: selected.id,
        recipient_email: shareEmail.trim(),
        recipient_role: shareRole,
        purpose: sharePurpose,
        expires_hours: Math.max(1, Number(shareHours) || 48),
      })
      await qc.invalidateQueries({ queryKey: qk.shares })
      setShareEmail('')
      toast.success('Consent-scoped share grant saved.')
    } catch (err) {
      toast.error(describeError(err))
    } finally {
      setSharing(false)
    }
  }

  const revokeShareGrant = async (sid: string) => {
    try {
      await api.shares.revoke(sid)
      await qc.invalidateQueries({ queryKey: qk.shares })
      toast.success('Share grant revoked.')
    } catch (err) {
      toast.error(describeError(err))
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="My Health Records · AES-256-GCM Encrypted Vault"
        title="Medical Records & Encrypted Document Vault"
        description="Upload discharge summaries, prescriptions, lab reports, wound photos, or X-ray files. Files are encrypted with AES-256-GCM and stored persistently in your AYUSETHU Vault."
        badge={<SourceBadge source={recordsQuery.data?.source} />}
        actions={
          <Button size="sm" onClick={() => setUploadOpen(true)}>
            <Plus /> Upload Document
          </Button>
        }
      />

      <RequireLiveAuthNotice />

      <Tabs
        value={tab}
        onValueChange={setTab}
        layoutId="healthbridge-tabs"
        items={[
          { value: 'documents', label: `Document Vault (${allRecords.length})`, icon: <FolderHeart /> },
          { value: 'timeline', label: 'Medical History Timeline', icon: <Calendar /> },
          { value: 'sharing', label: `Consent & Sharing (${allShares.length})`, icon: <Share2 /> },
        ]}
      />

      {tab === 'documents' && (
        <div className="space-y-5">
          {/* Quick Persistent Upload Bar right inside Vault */}
          <Panel>
            <PanelHeader
              icon={<Lock />}
              title="Store a New Medical Document"
              description="Fill optional details and choose your file — stored immediately in your encrypted database vault."
            />
            <PanelBody className="space-y-3 text-xs">
              {uploadError && (
                <div role="alert" className="flex items-start gap-2 rounded-xl border border-danger/40 bg-danger/10 p-3 text-danger">
                  <ShieldAlert className="mt-0.5 size-4 shrink-0" />
                  <span>{uploadError}</span>
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1">
                  <Label htmlFor="vault-title">Document Title (optional)</Label>
                  <Input
                    id="vault-title"
                    value={uploadTitle}
                    onChange={(e) => setUploadTitle(e.target.value)}
                    placeholder="e.g. Blood Sugar Report"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="vault-cat">Category</Label>
                  <NativeSelect
                    id="vault-cat"
                    value={uploadCategory}
                    onChange={(e) => setUploadCategory(e.target.value as RecordCategory)}
                  >
                    <option value="report">Medical Report</option>
                    <option value="prescription">Prescription</option>
                    <option value="lab">Lab Report</option>
                    <option value="discharge_summary">Discharge Summary</option>
                    <option value="imaging">X-Ray / Scan</option>
                    <option value="image">Wound / Photo</option>
                  </NativeSelect>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="vault-folder">Folder</Label>
                  <NativeSelect
                    id="vault-folder"
                    value={uploadFolder}
                    onChange={(e) => setUploadFolder(e.target.value as VaultFolder)}
                  >
                    {FOLDERS.filter((x) => x !== 'All').map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="vault-facility">Hospital / Clinic (optional)</Label>
                  <Input
                    id="vault-facility"
                    value={uploadFacility}
                    onChange={(e) => setUploadFacility(e.target.value)}
                    placeholder="e.g. Victoria Hospital Bengaluru"
                  />
                </div>
              </div>

              <label
                onDragOver={(e) => {
                  e.preventDefault()
                  setDragActive(true)
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setDragActive(false)
                  void handleUploadFiles(e.dataTransfer.files)
                }}
                className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-5 text-center transition ${
                  dragActive ? 'border-primary bg-primary/10' : 'border-border-strong bg-muted/20 hover:border-primary/60'
                }`}
              >
                <Upload className="size-6 text-primary" aria-hidden />
                <div>
                  <p className="text-sm font-semibold">
                    {uploading ? 'Encrypting & saving to Vault…' : 'Drop files here or click to upload & store'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    Supports PDF, JPG, PNG, WEBP, DICOM (.dcm), TXT, CSV, DOCX (max 50 MB)
                  </p>
                </div>
                <input
                  type="file"
                  multiple
                  disabled={uploading}
                  className="sr-only"
                  onChange={(e) => {
                    void handleUploadFiles(e.target.files)
                    e.target.value = ''
                  }}
                />
              </label>
            </PanelBody>
          </Panel>

          <div className="grid gap-5 lg:grid-cols-[200px_1fr_340px]">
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
                    <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search title or hospital…" className="pl-9" />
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
                    <EmptyState
                      title="No stored documents yet"
                      description="Upload a report, prescription, or scan above to store it encrypted in your vault."
                    />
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
                        <Badge tone="success">AES-256</Badge>
                      </button>
                    ))
                  )}
                </div>
              </PanelBody>
            </Panel>

            {/* Document details, download, delete & editable OCR view */}
            <Panel>
              <PanelHeader icon={<PencilLine />} title="Record Details & Actions" />
              <PanelBody className="space-y-4 text-xs">
                {selected ? (
                  <>
                    <div className="space-y-1.5 rounded-xl border border-border p-3">
                      <p className="font-semibold text-sm">{selected.title}</p>
                      <p className="text-muted-foreground">Folder: {selected.folder} · Category: {selected.category}</p>
                      <p className="text-muted-foreground">MIME: {selected.mimeType} · {formatBytes(selected.byteSize)}</p>
                      <p className="text-muted-foreground">Recorded: {formatDate(selected.recordDate)}</p>
                      {selected.sha256 && (
                        <p className="truncate text-muted-foreground">
                          SHA-256: <Mono>{selected.sha256.slice(0, 20)}…</Mono>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button type="button" size="sm" loading={previewLoading} onClick={openDecryptedPreview}>
                        <Eye /> Open / Preview
                      </Button>
                      <Button type="button" size="sm" variant="secondary" loading={downloadingId === selected.id} onClick={downloadSelected}>
                        <Download /> Download (Decrypt)
                      </Button>
                      <Button type="button" size="sm" variant="outline" onClick={() => setTab('sharing')}>
                        <Share2 /> Share Link
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-danger hover:bg-danger/10"
                        loading={deletingId === selected.id}
                        onClick={deleteSelected}
                      >
                        <Trash2 /> Delete
                      </Button>
                    </div>

                    {accessToken && !selected.id.startsWith('rec-') && (
                      <form onSubmit={sendEmailTransfer} className="space-y-2 rounded-xl border border-border bg-muted/25 p-3">
                        <p className="font-semibold flex items-center gap-1.5">
                          <Mail className="size-3.5 text-primary" /> Email Decrypted Copy (SMTP)
                        </p>
                        <Input
                          type="email"
                          required
                          value={transferEmail}
                          onChange={(e) => setTransferEmail(e.target.value)}
                          placeholder="doctor-or-family@email.com"
                          className="h-8 text-xs"
                        />
                        <Input
                          value={transferNote}
                          onChange={(e) => setTransferNote(e.target.value)}
                          placeholder="Optional note for recipient…"
                          className="h-8 text-xs"
                        />
                        <div className="flex flex-wrap gap-2">
                          <Button type="submit" size="sm" variant="outline" className="flex-1" loading={sendingEmail}>
                            <Send /> Send via SMTP
                          </Button>
                          <Button type="button" size="sm" variant="secondary" className="flex-1" onClick={composeInGmailFallback}>
                            <Mail /> Download & Compose Gmail
                          </Button>
                        </div>
                        {emailStatus && (
                          <div
                            role="status"
                            className={`rounded-lg border px-2.5 py-2 text-[11px] leading-relaxed ${
                              emailStatus.ok
                                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                : 'border-danger/40 bg-danger/10 text-danger'
                            }`}
                          >
                            {emailStatus.message}
                          </div>
                        )}
                      </form>
                    )}

                    <div className="space-y-2.5 border-t border-border pt-3">
                      <p className="font-semibold">Extracted fields</p>
                      {activeFields.length === 0 ? (
                        <p className="text-muted-foreground">Encrypted binary stored safely. Use AI Health Assistant or Prescription OCR to attach structured fields.</p>
                      ) : (
                        <>
                          {activeFields.map((f, idx) => (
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
                          ))}
                          <Button type="button" size="sm" variant="secondary" loading={savingFields} onClick={saveCorrectedFields}>
                            <Save /> Save Edited Fields
                          </Button>
                        </>
                      )}
                    </div>
                  </>
                ) : (
                  <p className="text-muted-foreground">Select a stored document to inspect metadata, decrypt/download, share, or delete.</p>
                )}
              </PanelBody>
            </Panel>
          </div>
        </div>
      )}

      {tab === 'timeline' && (
        <Panel>
          <PanelHeader icon={<Calendar />} title="Chronological Medical History Timeline" />
          <PanelBody className="space-y-3">
            {allRecords.length === 0 ? (
              <EmptyState title="No history items yet" description="Uploaded reports and generated AI PDFs appear here automatically." />
            ) : (
              [...allRecords]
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
                ))
            )}
          </PanelBody>
        </Panel>
      )}

      {tab === 'sharing' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Panel>
            <PanelHeader icon={<Mail />} title="Create Consent-Scoped Share Grant" description="Share only the selected document with an explicit expiry window." />
            <PanelBody>
              <form onSubmit={createShare} className="space-y-3.5 text-xs">
                <div className="space-y-1">
                  <Label>Selected document</Label>
                  <p className="rounded-xl border border-border bg-muted/40 px-3 py-2 font-medium">{selected?.title ?? 'None selected'}</p>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="share-email">Recipient email (doctor or family member)</Label>
                  <Input id="share-email" type="email" required value={shareEmail} onChange={(e) => setShareEmail(e.target.value)} placeholder="specialist@hospital.org" />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="share-role">Recipient role</Label>
                    <NativeSelect id="share-role" value={shareRole} onChange={(e) => setShareRole(e.target.value as Role)}>
                      <option value="clinician">Doctor / Clinician</option>
                      <option value="caregiver">Family / Caregiver</option>
                      <option value="chw">ASHA / Community Health Worker</option>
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
                <Button type="submit" size="md" loading={sharing} disabled={!selected}>
                  <Share2 /> Grant Scoped Access
                </Button>
              </form>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader title="Active & Revoked Share Grants" action={<SourceBadge source={sharesQuery.data?.source} />} />
            <PanelBody className="space-y-2.5 text-xs">
              {allShares.length === 0 ? (
                <EmptyState title="No active share grants" description="Select any document and grant temporary read access on the left." />
              ) : (
                allShares.map((s) => {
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
                        <Button type="button" size="sm" variant="outline" onClick={() => revokeShareGrant(s.id)}>
                          <ShieldOff /> Revoke
                        </Button>
                      )}
                    </div>
                  )
                })
              )}
            </PanelBody>
          </Panel>
        </div>
      )}

      <Dialog
        open={Boolean(previewDoc)}
        onOpenChange={(open) => {
          if (!open) {
            if (previewDoc?.url) URL.revokeObjectURL(previewDoc.url)
            setPreviewDoc(null)
          }
        }}
      >
        <DialogContent title={previewDoc?.title ?? 'Decrypted Preview'} description={`Decrypted strictly in memory · ${previewDoc?.mimeType ?? ''}`}>
          {previewDoc?.text ? (
            <pre className="max-h-[60vh] overflow-auto rounded-xl border border-border bg-muted/30 p-3 text-xs whitespace-pre-wrap">
              {previewDoc.text}
            </pre>
          ) : previewDoc?.url && previewDoc.mimeType.startsWith('image/') ? (
            <img src={previewDoc.url} alt={previewDoc.title} className="mx-auto max-h-[65vh] rounded-xl object-contain" />
          ) : previewDoc?.url && previewDoc.mimeType.includes('pdf') ? (
            <iframe src={previewDoc.url} title={previewDoc.title} className="h-[65vh] w-full rounded-xl border border-border" />
          ) : (
            <p className="text-xs text-muted-foreground">
              Binary format ({previewDoc?.mimeType || 'unknown'}). Use &ldquo;Download (Decrypt)&rdquo; to save and open in its native application.
            </p>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
        <DialogContent title="Upload to Document Vault" description="Drop medical reports, prescriptions, wound photos, or DICOM files.">
          <label
            onDragOver={(e) => {
              e.preventDefault()
              setDragActive(true)
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragActive(false)
              void handleUploadFiles(e.dataTransfer.files)
            }}
            className={`flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-8 text-center transition ${
              dragActive ? 'border-primary bg-primary/10' : 'border-border-strong hover:border-primary/50'
            }`}
          >
            <Upload className="size-8 text-primary" aria-hidden />
            <div>
              <p className="text-sm font-semibold">{uploading ? 'Encrypting & storing…' : 'Drop files here or click to browse'}</p>
              <p className="mt-1 text-xs text-muted-foreground">Stored encrypted with AES-256-GCM in your AYUSETHU Vault.</p>
            </div>
            <input
              type="file"
              multiple
              disabled={uploading}
              className="sr-only"
              onChange={(e) => {
                void handleUploadFiles(e.target.files)
                e.target.value = ''
              }}
            />
          </label>
        </DialogContent>
      </Dialog>
    </div>
  )
}
