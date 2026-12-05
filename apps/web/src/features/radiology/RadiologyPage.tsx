import * as React from 'react'
import { Link, useSearchParams } from 'react-router'
import { BrainCircuit, FileSpreadsheet, Layers, Radio, ScanLine, ShieldAlert, Sparkles, Upload } from 'lucide-react'
import { Panel, PanelBody, PanelHeader, Mono } from '@/components/ui/panel'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { NativeSelect, Label } from '@/components/ui/input'
import { Switch } from '@/components/ui/primitives'
import { AIDisclaimer, DemoBadge, PageHeader, SourceBadge, UnavailableState } from '@/components/feedback/states'
import { useStudies } from '@/services/queries'
import { api } from '@/services/api/endpoints'
import { describeError } from '@/services/api/client'
import { useSessionStore } from '@/stores/session'
import { formatBytes, formatDate } from '@/lib/utils'
import type { AIResult, Modality, Study } from '@/types/domain'

const MODEL_ROUTES = [
  { id: 'auto', label: 'Automatic routing by modality' },
  { id: 'cxr-pneumonia-v1', label: 'Task-specific Chest X-ray classifier (CR/DX)' },
  { id: 'monai-ct-mr', label: 'MONAI bundle (CT / MR — matching sequence)' },
  { id: 'medsiglip-embed', label: 'MedSigLIP 2D image-text similarity retrieval' },
  { id: 'medgemma-2-e4b', label: 'MedGemma 2 E4B grounded metadata summary' },
] as const

export function RadiologyPage() {
  const [params] = useSearchParams()
  const isDemo = useSessionStore((s) => s.isDemo)
  const studiesQuery = useStudies()

  const [localStudies, setLocalStudies] = React.useState<Study[]>([])
  const [selectedStudyId, setSelectedStudyId] = React.useState<string>('')
  const [selectedModel, setSelectedModel] = React.useState<string>('auto')
  const [cxrFileName, setCxrFileName] = React.useState<string | null>(null)
  const [showGradCam, setShowGradCam] = React.useState(false)
  const [jobState, setJobState] = React.useState<'idle' | 'running' | 'unavailable' | 'unsupported'>('idle')
  const [jobError, setJobError] = React.useState<string | null>(null)
  const [result, setResult] = React.useState<AIResult | null>(null)

  const allStudies = React.useMemo(
    () => [...localStudies, ...(studiesQuery.data?.data ?? [])],
    [localStudies, studiesQuery.data?.data],
  )

  React.useEffect(() => {
    if (!selectedStudyId && allStudies[0]) {
      setSelectedStudyId(allStudies[0].id)
    }
  }, [allStudies, selectedStudyId])

  const activeStudy = allStudies.find((s) => s.id === selectedStudyId) ?? null

  const onDicomImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    if (!files.length) return
    const totalBytes = files.reduce((acc, f) => acc + f.size, 0)
    const form = new FormData()
    files.forEach((f) => form.append('files', f))

    try {
      const imported = await api.studies.import(form)
      setLocalStudies((p) => [imported, ...p])
      setSelectedStudyId(imported.id)
    } catch {
      // If API is not configured and we are in demo mode, add a local synthetic staging entry.
      const staged: Study = {
        id: `local-study-${Date.now()}`,
        facilityId: 'fac-local',
        patientRef: 'LOCAL-DEID',
        studyInstanceUid: `1.2.826.0.1.3680043.8.498.${Math.floor(10000 + Math.random() * 89999)}`,
        modalitySummary: ['OT' as Modality],
        studyDate: new Date().toISOString(),
        description: `Staged local DICOM upload (${files[0]?.name ?? 'study'})`,
        seriesCount: 1,
        instanceCount: files.length,
        totalBytes,
        status: 'warnings',
        validationWarnings: ['Staged in browser only — backend Orthanc/FastAPI ingest not connected.'],
      }
      setLocalStudies((p) => [staged, ...p])
      setSelectedStudyId(staged.id)
    }
  }

  const onCxrUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setCxrFileName(file.name)
    setResult(null)
    setJobState('idle')
    setJobError(null)
  }

  const runInference = async () => {
    setJobError(null)
    // Check explicit modality compatibility first (per dossier §8)
    const activeMod = activeStudy?.modalitySummary[0]
    if (selectedModel === 'cxr-pneumonia-v1' && !cxrFileName && activeMod !== 'DX' && activeMod !== 'CR') {
      setJobState('unsupported')
      setJobError(`Chest X-ray classifier cannot run on modality "${activeMod ?? 'unknown'}". Select a CR/DX radiograph.`)
      return
    }

    setJobState('running')
    try {
      const { jobId } = await api.ai.createJob({
        task: selectedModel === 'cxr-pneumonia-v1' ? 'cxr_classification' : 'modality_routing',
        inputRef: cxrFileName ?? activeStudy?.id ?? 'unknown',
        modelId: selectedModel === 'auto' ? undefined : selectedModel,
      })
      const res = await api.ai.getJob(jobId)
      setResult(res)
      setJobState('idle')
    } catch (err) {
      setJobState('unavailable')
      setJobError(describeError(err))
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Radiology AI · Assistive Routing"
        title="Medical-Image Analysis Workspace"
        description="Modality identification, technical quality status, and versioned task-specific model routing. Core CareLink transfers never depend on AI availability."
        badge={isDemo ? <DemoBadge /> : undefined}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link to="/app/viewer">Open Imaging Viewer</Link>
            </Button>
            <Button size="sm" asChild>
              <Link to="/app/carelink">
                <Radio /> Send for Specialist Review
              </Link>
            </Button>
          </div>
        }
      />

      <AIDisclaimer />

      <div className="grid gap-5 lg:grid-cols-[1.1fr_1.3fr]">
        {/* Input & Routing column */}
        <div className="space-y-5">
          <Panel>
            <PanelHeader
              icon={<Upload />}
              title="1. Study or Radiograph Input"
              description={params.get('mode') === 'cxr' ? 'Upload a de-identified 2D chest radiograph (CR/DX).' : 'Import de-identified DICOM or pick an indexed CT/MRI/DX study.'}
            />
            <PanelBody className="space-y-4">
              <div className="grid gap-2.5 sm:grid-cols-2">
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-border-strong bg-muted/30 px-4 py-3 text-xs font-medium hover:border-primary/60">
                  <ScanLine className="size-4 text-primary" aria-hidden />
                  <span>Upload Chest X-ray</span>
                  <input type="file" accept="image/*,.dcm" className="sr-only" onChange={onCxrUpload} />
                </label>

                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-border-strong bg-muted/30 px-4 py-3 text-xs font-medium hover:border-primary/60">
                  <Layers className="size-4 text-secondary" aria-hidden />
                  <span>Import DICOM files</span>
                  <input type="file" multiple accept=".dcm,application/dicom" className="sr-only" onChange={onDicomImport} />
                </label>
              </div>

              {cxrFileName && (
                <div className="flex items-center justify-between rounded-xl border border-primary/30 bg-primary/5 px-3 py-2 text-xs">
                  <span>Selected radiograph: <strong>{cxrFileName}</strong></span>
                  <button type="button" onClick={() => setCxrFileName(null)} className="text-muted-foreground hover:text-foreground">Clear</button>
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Indexed studies (CT / MRI / DX)</Label>
                  <SourceBadge source={studiesQuery.data?.source} />
                </div>
                <div className="space-y-2">
                  {allStudies.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => { setSelectedStudyId(st.id); setJobState('idle'); setJobError(null) }}
                      className={`w-full rounded-xl border p-3 text-left text-xs transition ${
                        selectedStudyId === st.id ? 'border-primary bg-primary/8' : 'border-border hover:border-border-strong'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">{st.description}</span>
                        <Badge tone="neutral">{st.modalitySummary.join(', ')}</Badge>
                      </div>
                      <p className="mt-1 text-muted-foreground">
                        {st.seriesCount} series · {st.instanceCount} instances · {formatBytes(st.totalBytes)} · {formatDate(st.studyDate)}
                      </p>
                      <Mono className="mt-1 block text-[10px] text-muted-foreground/80">UID: {st.studyInstanceUid}</Mono>
                    </button>
                  ))}
                </div>
              </div>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader icon={<BrainCircuit />} title="2. Model Routing & Provenance" />
            <PanelBody className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="rad-model">Task-specific model</Label>
                <NativeSelect id="rad-model" value={selectedModel} onChange={(e) => setSelectedModel(e.target.value)}>
                  {MODEL_ROUTES.map((m) => (
                    <option key={m.id} value={m.id}>{m.label}</option>
                  ))}
                </NativeSelect>
              </div>

              <div className="rounded-xl border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
                Possible pneumonia-related or CT/MRI findings are surfaced only when returned by a validated task-specific model. General language models and MedSigLIP similarity scores are never presented as diagnostic classifiers.
              </div>

              <Button type="button" className="w-full" loading={jobState === 'running'} onClick={runInference}>
                <Sparkles /> Request Assistive Analysis
              </Button>
            </PanelBody>
          </Panel>
        </div>

        {/* Output & Explainability column */}
        <Panel>
          <PanelHeader
            icon={<FileSpreadsheet />}
            title="3. Findings, Uncertainty & Explainability"
            description="No positive or negative clinical diagnosis is ever fabricated when inference is offline."
          />
          <PanelBody className="space-y-4">
            {jobState === 'unsupported' && (
              <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-danger/40 bg-danger/10 p-4 text-xs text-danger">
                <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                <div>
                  <p className="font-semibold">Unsupported modality for selected model</p>
                  <p className="mt-1">{jobError}</p>
                </div>
              </div>
            )}

            {jobState === 'unavailable' && (
              <UnavailableState
                title="Inference worker unavailable"
                description={jobError ?? 'Connect the FastAPI AI job service to run PyTorch/MONAI or chest X-ray inference. Core DICOM transfer remains unaffected.'}
              />
            )}

            {jobState === 'idle' && !result && (
              <UnavailableState
                title="Awaiting model execution"
                description="Select a study or chest X-ray and request analysis. Results will appear here only if returned by a verified inference service."
              />
            )}

            {result && (
              <div className="space-y-4 text-xs">
                <div className="rounded-xl border border-border p-4">
                  <p className="font-semibold">Possible findings</p>
                  <ul className="mt-2 space-y-1.5">
                    {result.findings.map((f) => (
                      <li key={f.label} className="flex items-center justify-between">
                        <span>{f.label}</span>
                        {f.confidence !== undefined && <Badge tone="info">{Math.round(f.confidence * 100)}% (model score)</Badge>}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-border p-3">
                  <div>
                    <p className="font-semibold">Grad-CAM activation map</p>
                    <p className="text-muted-foreground">Visualises model activations only — not proof of clinical explanation.</p>
                  </div>
                  <Switch checked={showGradCam} onCheckedChange={setShowGradCam} aria-label="Toggle Grad-CAM visualisation" />
                </div>

                <div className="rounded-xl border border-border p-3 space-y-1">
                  <p className="font-semibold">Provenance</p>
                  <p>Model: <Mono>{result.modelId} ({result.modelVersion})</Mono></p>
                  <p>Preprocessing: <Mono>{result.preprocessingVersion}</Mono></p>
                  <p>Input ref: <Mono>{result.inputRef}</Mono></p>
                </div>
              </div>
            )}
          </PanelBody>
        </Panel>
      </div>
    </div>
  )
}
