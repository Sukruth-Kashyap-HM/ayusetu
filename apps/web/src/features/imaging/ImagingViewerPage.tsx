import * as React from 'react'
import { Link } from 'react-router'
import {
  Box,
  Columns2,
  Contrast,
  Layers,
  Move,
  Radio,
  RotateCw,
  Ruler,
  Search,
  StickyNote,
} from 'lucide-react'
import { Panel, PanelBody, PanelHeader, Mono } from '@/components/ui/panel'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/input'
import { PageHeader, SourceBadge, UnavailableState } from '@/components/feedback/states'
import { useStudies } from '@/services/queries'
import { env } from '@/lib/env'
import { formatBytes, formatDate } from '@/lib/utils'
import { toast } from 'sonner'

const VIEWER_TOOLS = [
  { label: 'Zoom', icon: Search },
  { label: 'Pan', icon: Move },
  { label: 'Window / Level', icon: Contrast },
  { label: 'Rotate', icon: RotateCw },
  { label: 'Measure', icon: Ruler },
  { label: 'Multi-panel', icon: Columns2 },
  { label: 'MPR', icon: Layers },
  { label: '3D Volume', icon: Box },
] as const

export function ImagingViewerPage() {
  const studiesQuery = useStudies()
  const studies = studiesQuery.data?.data ?? []
  const [selectedStudyId, setSelectedStudyId] = React.useState('')
  const [selectedSeriesId, setSelectedSeriesId] = React.useState('')
  const [notes, setNotes] = React.useState('')

  React.useEffect(() => {
    if (!selectedStudyId && studies[0]) {
      setSelectedStudyId(studies[0].id)
      setSelectedSeriesId(studies[0].series?.[0]?.id ?? '')
    }
  }, [studies, selectedStudyId])

  const activeStudy = studies.find((s) => s.id === selectedStudyId)
  const ohifConfigured = Boolean(env.ohifViewerUrl)

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Standards-Aligned Workstation Boundary"
        title="Medical Imaging Viewer (OHIF / Cornerstone3D)"
        description="Integration boundary for DICOMweb QIDO-RS and WADO-RS rendering. Preserves original DICOM study/series/instance context without a fake clinical renderer."
        badge={<SourceBadge source={studiesQuery.data?.source} />}
        actions={
          <Button size="sm" asChild>
            <Link to="/app/carelink">
              <Radio /> Transfer study
            </Link>
          </Button>
        }
      />

      {/* Viewer toolbar (disabled until Cornerstone3D / OHIF is mounted) */}
      <Panel>
        <PanelBody className="flex flex-wrap items-center justify-between gap-2 py-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {VIEWER_TOOLS.map((tool) => {
              const Icon = tool.icon
              return (
                <Button
                  key={tool.label}
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={!ohifConfigured}
                  title={ohifConfigured ? tool.label : `${tool.label} requires OHIF / Cornerstone3D engine`}
                >
                  <Icon />
                  <span className="hidden sm:inline">{tool.label}</span>
                </Button>
              )
            })}
          </div>
          <Badge tone={ohifConfigured ? 'success' : 'warning'}>
            {ohifConfigured ? 'OHIF URL configured' : 'Engine not connected'}
          </Badge>
        </PanelBody>
      </Panel>

      <div className="grid gap-5 lg:grid-cols-[260px_1fr_300px]">
        {/* Study & Series Tree */}
        <Panel>
          <PanelHeader title="Study & Series Tree" />
          <PanelBody className="space-y-3">
            {studies.map((st) => (
              <div key={st.id} className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedStudyId(st.id)
                    setSelectedSeriesId(st.series?.[0]?.id ?? '')
                  }}
                  className={`w-full rounded-xl border p-2.5 text-left text-xs transition ${
                    selectedStudyId === st.id ? 'border-primary bg-primary/10' : 'border-border hover:border-border-strong'
                  }`}
                >
                  <p className="font-semibold">{st.description}</p>
                  <p className="text-muted-foreground">{st.modalitySummary.join('/')} · {st.instanceCount} inst.</p>
                </button>
                {selectedStudyId === st.id && st.series && (
                  <div className="ml-3 space-y-1 border-l border-border pl-2.5">
                    {st.series.map((ser) => (
                      <button
                        key={ser.id}
                        type="button"
                        onClick={() => setSelectedSeriesId(ser.id)}
                        className={`block w-full rounded-lg px-2 py-1.5 text-left text-[11px] ${
                          selectedSeriesId === ser.id ? 'bg-muted font-semibold text-primary' : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {ser.description} ({ser.instanceCount})
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </PanelBody>
        </Panel>

        {/* OHIF / Cornerstone3D Canvas Boundary */}
        <Panel className="min-h-[420px]">
          <PanelBody className="flex h-full flex-col justify-center">
            {ohifConfigured && activeStudy ? (
              <iframe
                title="OHIF DICOMweb Viewer"
                src={`${env.ohifViewerUrl}?StudyInstanceUIDs=${encodeURIComponent(activeStudy.studyInstanceUid)}`}
                className="h-[460px] w-full rounded-xl border border-border bg-black"
              />
            ) : (
              <UnavailableState
                title="OHIF / Cornerstone3D viewer not connected"
                description={
                  <div className="space-y-2 text-xs">
                    <p>
                      Set <Mono>VITE_OHIF_VIEWER_URL</Mono> and connect Orthanc DICOMweb (<Mono>QIDO-RS</Mono> / <Mono>WADO-RS</Mono>) to render pixels, MPR, and 3D volume views.
                    </p>
                    <p className="text-muted-foreground">
                      Per architecture rules, RAD-RELAY does not build a fake clinical canvas renderer.
                    </p>
                  </div>
                }
              />
            )}
          </PanelBody>
        </Panel>

        {/* DICOM Metadata & Specialist Notes */}
        <div className="space-y-4">
          <Panel>
            <PanelHeader title="DICOM Metadata" />
            <PanelBody className="space-y-2 text-xs">
              {activeStudy ? (
                <>
                  <p><span className="text-muted-foreground">Patient Ref:</span> <Mono>{activeStudy.patientRef}</Mono></p>
                  <p><span className="text-muted-foreground">Modality:</span> {activeStudy.modalitySummary.join(', ')}</p>
                  <p><span className="text-muted-foreground">Body Part:</span> {activeStudy.bodyPart ?? '—'}</p>
                  <p><span className="text-muted-foreground">Study Date:</span> {formatDate(activeStudy.studyDate)}</p>
                  <p><span className="text-muted-foreground">Size:</span> {formatBytes(activeStudy.totalBytes)}</p>
                  <p className="break-all"><span className="text-muted-foreground">Study UID:</span> <Mono>{activeStudy.studyInstanceUid}</Mono></p>
                  <Badge tone={activeStudy.status === 'complete' ? 'success' : 'warning'}>{activeStudy.status}</Badge>
                </>
              ) : (
                <p className="text-muted-foreground">Select a study.</p>
              )}
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader icon={<StickyNote />} title="Specialist Notes" />
            <PanelBody className="space-y-3">
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Record review observations or handoff notes…"
              />
              <Button
                type="button"
                size="sm"
                className="w-full"
                disabled={!notes.trim()}
                onClick={() => {
                  toast.info('Specialist note staged locally (backend /api/v1/studies/{id}/notes required to persist).')
                }}
              >
                Save handoff note
              </Button>
            </PanelBody>
          </Panel>
        </div>
      </div>
    </div>
  )
}
