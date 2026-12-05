import * as React from 'react'
import { Link } from 'react-router'
import { Bot, BrainCircuit, Cpu, FileDown, FileSpreadsheet, ScanLine, ShieldAlert, Sparkles, Upload } from 'lucide-react'
import { Panel, PanelBody, PanelHeader, Mono, Progress } from '@/components/ui/panel'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Label, NativeSelect } from '@/components/ui/input'
import { Switch } from '@/components/ui/primitives'
import { AIDisclaimer, PageHeader, RequireLiveAuthNotice, UnavailableState } from '@/components/feedback/states'
import { api } from '@/services/api/endpoints'
import { describeError } from '@/services/api/client'
import type { AIResult } from '@/types/domain'
import { toast } from 'sonner'

type ModalityKey = 'cxr' | 'ct' | 'mri' | 'ultrasound' | 'skin'

interface RadiologyResponse extends AIResult {
  modality?: string
  radiomicsConsensus?: {
    mlPrediction?: { modelId: string; label: string; probability: number }
    annPrediction?: { modelId: string; label: string; probability: number }
  } | null
}

interface ModelInventoryItem {
  modelId: string
  paradigm?: string
  version: string
  task: string
  status: string
  description: string
  metrics?: Record<string, unknown> | null
}

const MODALITIES: { id: ModalityKey; label: string; hint: string }[] = [
  { id: 'cxr', label: 'Chest X-Ray (DenseNet-121 CNN + ML + ANN)', hint: 'Normal vs Opacity · PneumoniaMNIST' },
  { id: 'ct', label: 'Abdominal CT (ResNet-18 CNN + ML + ANN)', hint: '11 Abdominal Organs · OrganAMNIST' },
  { id: 'mri', label: 'Brain MRI (ResNet-18 CNN)', hint: 'Glioma / Meningioma / Pituitary / No Tumor' },
  { id: 'ultrasound', label: 'Breast Ultrasound (ResNet-18 CNN)', hint: 'Mass Screening · BreastMNIST' },
  { id: 'skin', label: 'Skin / Lesion Photo (ResNet-18 CNN)', hint: '7 Dermoscopy Classes · DermaMNIST' },
]

export function RadiologyPage() {
  const [modality, setModality] = React.useState<ModalityKey>('cxr')
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null)
  const [dicomNote, setDicomNote] = React.useState<string>('')
  const [showGradCam, setShowGradCam] = React.useState(true)
  const [heatmapOpacity, setHeatmapOpacity] = React.useState(55)
  const [jobState, setJobState] = React.useState<'idle' | 'running' | 'error'>('idle')
  const [jobError, setJobError] = React.useState<string | null>(null)
  const [result, setResult] = React.useState<RadiologyResponse | null>(null)
  const [aiExplain, setAiExplain] = React.useState<string>('')
  const [explaining, setExplaining] = React.useState(false)
  const [savingPdf, setSavingPdf] = React.useState(false)
  const [models, setModels] = React.useState<ModelInventoryItem[]>([])

  React.useEffect(() => {
    api.ai
      .listModels()
      .then((res) => setModels(res))
      .catch(() => setModels([]))
  }, [])

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setResult(null)
    setAiExplain('')
    setJobError(null)
    setDicomNote('')

    if (file.name.toLowerCase().endsWith('.dcm') || file.type === 'application/dicom') {
      try {
        toast.info('Converting DICOM slice pixels cleanly…')
        const decoded = await api.studies.previewDicom(file)
        const dataUrl = `data:image/png;base64,${decoded.pngBase64}`
        const res = await fetch(dataUrl)
        const blob = await res.blob()
        const pngFile = new File([blob], `${file.name}.png`, { type: 'image/png' })
        setSelectedFile(pngFile)
        setPreviewUrl(dataUrl)
        setDicomNote(`DICOM ${decoded.modality} (${decoded.width}x${decoded.height}) · ${decoded.studyDescription}`)
      } catch (err) {
        toast.error(describeError(err))
      }
      return
    }

    setSelectedFile(file)
    setPreviewUrl(URL.createObjectURL(file))
  }

  const runAnalysis = async () => {
    if (!selectedFile) {
      toast.error('Please upload a medical scan image (.png, .jpg, or .dcm).')
      return
    }
    setJobState('running')
    setJobError(null)
    try {
      const res = await api.radiology.analyse(selectedFile, modality, selectedFile.name)
      setResult(res)
      setJobState('idle')
      toast.success(res.status === 'succeeded' ? `${modality.toUpperCase()} CNN + Grad-CAM complete.` : 'Model checkpoint missing.')
    } catch (err) {
      setJobState('error')
      setJobError(describeError(err))
      toast.error(describeError(err))
    }
  }

  const askSimpleExplanation = async () => {
    if (!result) return
    setExplaining(true)
    try {
      const summary = result.findings
        .map((f) => `${f.label}: ${Math.round(((f.probability ?? f.confidence ?? 0) as number) * 100)}%`)
        .join(', ')
      const modLabel = MODALITIES.find((m) => m.id === modality)?.label ?? modality.toUpperCase()
      const chat = await api.assistant.chat({
        message: `In simple, everyday village-friendly words, explain what these ${modLabel} screening numbers mean (${summary}), remind clearly that only a real doctor can diagnose, and list 3 questions the patient can ask their doctor.`,
        document_ids: [],
        ai_consent_confirmed: true,
        prefer_provider: 'groq',
      })
      setAiExplain(chat.reply)
    } catch (err) {
      toast.error(describeError(err))
    } finally {
      setExplaining(false)
    }
  }

  const savePdf = async () => {
    if (!result) return
    setSavingPdf(true)
    try {
      const res = await api.ai.generatePdf({
        title: `AYUSETHU ${modality.toUpperCase()} Screening Report`,
        input_ref: result.inputRef,
        model_id: result.modelId,
        model_version: result.modelVersion,
        task_name: result.taskName,
        findings: result.findings.map((f) => `${f.label}: ${Math.round(((f.probability ?? f.confidence ?? 0) as number) * 100)}%`),
        quality_warnings: result.qualityWarnings,
      })
      toast.success(`PDF saved (${res.byteSize} bytes) to My Health Records.`)
    } catch (err) {
      toast.error(describeError(err))
    } finally {
      setSavingPdf(false)
    }
  }

  const camArt = result?.outputArtifacts?.find((a) => a.kind === 'gradcam_heatmap_png')
  const camUrl = camArt?.dataBase64 ? `data:${camArt.mimeType};base64,${camArt.dataBase64}` : null

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Multi-Modality Scan AI · CNN + ML + ANN + Grad-CAM"
        title="Scan & X-Ray AI Check"
        description="Upload a Chest X-Ray, Abdominal CT, Brain MRI, Breast Ultrasound, Skin photo, or DICOM (.dcm) file to run trained PyTorch CNNs with Grad-CAM focus maps and classical ML/ANN radiomics."
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link to="/app/viewer">Open Scan Viewer</Link>
          </Button>
        }
      />

      <AIDisclaimer />
      <RequireLiveAuthNotice />

      <div className="grid gap-5 lg:grid-cols-[1.05fr_1.35fr]">
        {/* Left: Modality & Upload */}
        <Panel>
          <PanelHeader icon={<Upload />} title="1. Choose Scan Type & Upload" description="Supports PNG, JPG, or DICOM (.dcm) medical images." />
          <PanelBody className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="scan-modality">Scan Type / Model</Label>
              <NativeSelect
                id="scan-modality"
                value={modality}
                onChange={(e) => {
                  setModality(e.target.value as ModalityKey)
                  setResult(null)
                  setAiExplain('')
                }}
              >
                {MODALITIES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </NativeSelect>
              <p className="text-[11px] text-muted-foreground">{MODALITIES.find((m) => m.id === modality)?.hint}</p>
            </div>

            <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border-strong bg-muted/30 p-6 text-center text-xs font-medium hover:border-primary/60">
              <ScanLine className="size-8 text-primary" aria-hidden />
              <span className="text-sm font-semibold">{selectedFile ? selectedFile.name : 'Choose Scan Image (.png, .jpg, .dcm)'}</span>
              <span className="text-muted-foreground">Tap to select file from computer or phone</span>
              <input type="file" accept="image/*,.dcm,application/dicom" className="sr-only" onChange={handleFilePick} />
            </label>

            {dicomNote && <p className="rounded-xl border border-primary/30 bg-primary/5 px-3 py-2 text-xs text-primary">{dicomNote}</p>}

            {previewUrl && (
              <div className="relative overflow-hidden rounded-2xl border border-border bg-black">
                <img src={previewUrl} alt="Uploaded medical scan" className="mx-auto max-h-72 w-full object-contain" />
                {showGradCam && camUrl && (
                  <img
                    src={camUrl}
                    alt="CNN Grad-CAM attention map"
                    style={{ opacity: heatmapOpacity / 100 }}
                    className="pointer-events-none absolute inset-0 mx-auto max-h-72 h-full w-full object-contain"
                  />
                )}
              </div>
            )}

            {camUrl && (
              <div className="space-y-2 rounded-xl border border-border p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Show AI Focus Map (Grad-CAM)</span>
                  <Switch checked={showGradCam} onCheckedChange={setShowGradCam} aria-label="Toggle Grad-CAM heatmap" />
                </div>
                {showGradCam && (
                  <div className="space-y-1">
                    <Label htmlFor="cxr-op">Heatmap strength ({heatmapOpacity}%)</Label>
                    <input
                      id="cxr-op"
                      type="range"
                      min={0}
                      max={90}
                      value={heatmapOpacity}
                      onChange={(e) => setHeatmapOpacity(Number(e.target.value))}
                      className="w-full accent-primary"
                    />
                  </div>
                )}
              </div>
            )}

            <Button type="button" className="w-full" size="lg" disabled={!selectedFile} loading={jobState === 'running'} onClick={runAnalysis}>
              <Sparkles /> Run Real {modality.toUpperCase()} AI Analysis
            </Button>
          </PanelBody>
        </Panel>

        {/* Right: Results, ML/ANN Consensus & PDF */}
        <Panel>
          <PanelHeader
            icon={<FileSpreadsheet />}
            title="2. Model Scores, Heatmap & Simple Explanation"
            description="Generated live by trained PyTorch CNNs + Grad-CAM + Radiomics ML/ANN."
          />
          <PanelBody className="space-y-4 text-xs">
            {jobState === 'error' && jobError && (
              <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-danger/40 bg-danger/10 p-4 text-danger">
                <ShieldAlert className="mt-0.5 size-4 shrink-0" />
                <span>{jobError}</span>
              </div>
            )}

            {!result && jobState !== 'error' && (
              <UnavailableState
                title="Upload a medical scan to start"
                description="Choose the scan type, pick an image or .dcm file on the left, and click Run Real AI Analysis."
              />
            )}

            {result && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm">CNN Research Output</span>
                  <Badge tone={result.status === 'succeeded' ? 'success' : 'warning'}>{result.status}</Badge>
                </div>

                <div className="space-y-3 rounded-xl border border-border p-4">
                  {result.findings.map((f) => {
                    const score = Math.round((((f.probability ?? f.confidence ?? 0) as number) * 100))
                    return (
                      <div key={f.label} className="space-y-1">
                        <div className="flex justify-between font-medium">
                          <span>{f.label}</span>
                          <span className="font-mono text-primary">{score}%</span>
                        </div>
                        <Progress value={score} tone={score >= 50 ? 'primary' : 'info'} />
                      </div>
                    )
                  })}
                </div>

                {result.radiomicsConsensus && (
                  <div className="grid gap-2 rounded-xl border border-border bg-muted/30 p-3 sm:grid-cols-2">
                    {result.radiomicsConsensus.mlPrediction && (
                      <div>
                        <p className="font-mono text-[10px] uppercase text-muted-foreground">ML (RandomForest + HGB)</p>
                        <p className="font-semibold">
                          {result.radiomicsConsensus.mlPrediction.label} ({Math.round(result.radiomicsConsensus.mlPrediction.probability * 100)}%)
                        </p>
                      </div>
                    )}
                    {result.radiomicsConsensus.annPrediction && (
                      <div>
                        <p className="font-mono text-[10px] uppercase text-muted-foreground">ANN (PyTorch 3-Layer MLP)</p>
                        <p className="font-semibold">
                          {result.radiomicsConsensus.annPrediction.label} ({Math.round(result.radiomicsConsensus.annPrediction.probability * 100)}%)
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {result.qualityWarnings.map((w) => (
                  <p key={w} className="rounded-xl border border-warning/30 bg-warning/10 p-3 text-warning">
                    {w}
                  </p>
                ))}

                <div className="space-y-1 rounded-xl border border-border p-3 text-muted-foreground">
                  <p>
                    <strong className="text-foreground">Model:</strong> <Mono>{result.modelId} ({result.modelVersion})</Mono>
                  </p>
                  <p>
                    <strong className="text-foreground">Input:</strong> <Mono>{result.inputRef}</Mono>
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="secondary" loading={explaining} onClick={askSimpleExplanation}>
                    <Bot /> Explain Simply (Groq AI)
                  </Button>
                  <Button type="button" variant="outline" loading={savingPdf} onClick={savePdf}>
                    <FileDown /> Save Encrypted PDF Report
                  </Button>
                </div>

                {aiExplain && (
                  <div className="whitespace-pre-wrap rounded-xl border border-primary/30 bg-primary/5 p-4 text-xs leading-relaxed">
                    <p className="mb-1 flex items-center gap-1.5 font-semibold text-primary">
                      <BrainCircuit className="size-4" /> Simple Explanation for You
                    </p>
                    {aiExplain}
                  </div>
                )}
              </div>
            )}
          </PanelBody>
        </Panel>
      </div>

      {/* Live Trained Model Registry */}
      {models.length > 0 && (
        <Panel>
          <PanelHeader
            icon={<Cpu />}
            title="Trained AI Models (ML · DL · CNN · ANN · CV)"
            description="Live status and held-out dataset evaluation metrics loaded directly from backend checkpoints."
          />
          <PanelBody className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
            {models
              .filter((m) => m.paradigm && m.paradigm !== 'LLM')
              .map((m) => {
                const met = m.metrics as Record<string, unknown> | undefined
                return (
                  <div key={m.modelId} className="rounded-xl border border-border p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <Badge tone={m.status === 'ready' ? 'success' : 'warning'}>{m.paradigm}</Badge>
                      <Mono className="text-[11px] text-muted-foreground">{m.status}</Mono>
                    </div>
                    <p className="font-semibold text-foreground">{m.modelId}</p>
                    <p className="text-[11px] text-muted-foreground">{m.description}</p>
                    {met && (
                      <div className="pt-1 font-mono text-[10.5px] text-primary">
                        {'accuracy' in met && `Acc: ${met.accuracy} `}
                        {'auroc' in met && met.auroc != null && `· AUROC: ${met.auroc} `}
                        {'dice' in met && `Dice: ${met.dice} · IoU: ${met.iou}`}
                        {'classical_cv_dice' in met && `CV Dice: ${met.classical_cv_dice} · Pass: ${met.quality_pass_rate}`}
                      </div>
                    )}
                  </div>
                )
              })}
          </PanelBody>
        </Panel>
      )}
    </div>
  )
}
