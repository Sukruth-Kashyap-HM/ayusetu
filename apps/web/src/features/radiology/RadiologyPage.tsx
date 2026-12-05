import * as React from 'react'
import { Link } from 'react-router'
import { Bot, BrainCircuit, FileDown, FileSpreadsheet, ScanLine, ShieldAlert, Sparkles, Upload } from 'lucide-react'
import { Panel, PanelBody, PanelHeader, Mono, Progress } from '@/components/ui/panel'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/input'
import { Switch } from '@/components/ui/primitives'
import { AIDisclaimer, PageHeader, UnavailableState } from '@/components/feedback/states'
import { api } from '@/services/api/endpoints'
import { describeError } from '@/services/api/client'
import type { AIResult } from '@/types/domain'
import { toast } from 'sonner'

export function RadiologyPage() {
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null)
  const [dicomNote, setDicomNote] = React.useState<string>('')
  const [showGradCam, setShowGradCam] = React.useState(true)
  const [heatmapOpacity, setHeatmapOpacity] = React.useState(55)
  const [jobState, setJobState] = React.useState<'idle' | 'running' | 'error'>('idle')
  const [jobError, setJobError] = React.useState<string | null>(null)
  const [result, setResult] = React.useState<AIResult | null>(null)
  const [aiExplain, setAiExplain] = React.useState<string>('')
  const [explaining, setExplaining] = React.useState(false)
  const [savingPdf, setSavingPdf] = React.useState(false)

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
      toast.error('Please upload a chest X-ray image (.png, .jpg, or .dcm).')
      return
    }
    setJobState('running')
    setJobError(null)
    try {
      const res = await api.cxr.analyse(selectedFile, selectedFile.name)
      setResult(res)
      setJobState('idle')
      toast.success(res.status === 'succeeded' ? 'Chest X-ray DenseNet-121 + Grad-CAM complete.' : 'Model checkpoint missing.')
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
      const chat = await api.assistant.chat({
        message: `In simple, everyday village-friendly words, explain what these chest X-ray research screening numbers mean (${summary}), remind clearly that only a real doctor can diagnose, and list 3 questions the patient can ask their doctor.`,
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
        title: 'AYUSETHU Chest X-Ray Screening Report',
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
        eyebrow="Chest X-Ray AI · DenseNet-121 + Real Grad-CAM"
        title="Chest X-Ray Check"
        description="Upload a chest X-ray photo or DICOM file to run real DenseNet-121 analysis, inspect the Grad-CAM focus map, and get simple-language guidance for your doctor visit."
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link to="/app/viewer">Open Scan Viewer</Link>
          </Button>
        }
      />

      <AIDisclaimer />

      <div className="grid gap-5 lg:grid-cols-[1.05fr_1.35fr]">
        {/* Left: Upload & Run */}
        <Panel>
          <PanelHeader icon={<Upload />} title="1. Upload Chest X-Ray" description="Supports PNG, JPG, or DICOM (.dcm) chest radiographs." />
          <PanelBody className="space-y-4">
            <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border-strong bg-muted/30 p-6 text-center text-xs font-medium hover:border-primary/60">
              <ScanLine className="size-8 text-primary" aria-hidden />
              <span className="text-sm font-semibold">{selectedFile ? selectedFile.name : 'Choose Chest X-Ray (.png, .jpg, .dcm)'}</span>
              <span className="text-muted-foreground">Tap to select file from computer or phone</span>
              <input type="file" accept="image/*,.dcm,application/dicom" className="sr-only" onChange={handleFilePick} />
            </label>

            {dicomNote && <p className="rounded-xl border border-primary/30 bg-primary/5 px-3 py-2 text-xs text-primary">{dicomNote}</p>}

            {previewUrl && (
              <div className="relative overflow-hidden rounded-2xl border border-border bg-black">
                <img src={previewUrl} alt="Uploaded chest radiograph" className="mx-auto max-h-72 w-full object-contain" />
                {showGradCam && camUrl && (
                  <img
                    src={camUrl}
                    alt="DenseNet Grad-CAM attention map"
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
              <Sparkles /> Run Real Chest X-Ray AI Analysis
            </Button>
          </PanelBody>
        </Panel>

        {/* Right: Results, Explain Simply & PDF */}
        <Panel>
          <PanelHeader
            icon={<FileSpreadsheet />}
            title="2. Model Scores, Heatmap & Simple Explanation"
            description="Generated live by PyTorch DenseNet-121 trained on PneumoniaMNIST."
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
                title="Upload a chest X-ray to start"
                description="Choose an X-ray image or .dcm slice on the left and click Run Real Chest X-Ray AI Analysis."
              />
            )}

            {result && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm">DenseNet-121 Research Output</span>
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

                {result.qualityWarnings.map((w) => (
                  <p key={w} className="rounded-xl border border-warning/30 bg-warning/10 p-3 text-warning">{w}</p>
                ))}

                <div className="rounded-xl border border-border p-3 space-y-1 text-muted-foreground">
                  <p><strong className="text-foreground">Model:</strong> <Mono>{result.modelId} ({result.modelVersion})</Mono></p>
                  <p><strong className="text-foreground">Input:</strong> <Mono>{result.inputRef}</Mono></p>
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
                  <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 text-xs leading-relaxed whitespace-pre-wrap">
                    <p className="mb-1 flex items-center gap-1.5 font-semibold text-primary"><BrainCircuit className="size-4" /> Simple Explanation for You</p>
                    {aiExplain}
                  </div>
                )}
              </div>
            )}
          </PanelBody>
        </Panel>
      </div>
    </div>
  )
}
