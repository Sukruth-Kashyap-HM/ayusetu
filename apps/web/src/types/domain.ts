/**
 * RAD-RELAY domain contracts.
 * Aligned with the dossier's API catalogue (§13), database design (§12),
 * transfer state machine (§5/§6) and required AI result fields (§8).
 * These types describe what the future FastAPI backend returns; they
 * contain no demo data themselves.
 */

export type ISODate = string
export type UUID = string

/* ---------------- Identity ---------------- */
export type Role = 'patient' | 'clinician' | 'chw' | 'facility_operator' | 'facility_admin' | 'ai_reviewer' | 'caregiver'

export interface FacilityScope {
  facilityId: UUID
  facilityName: string
  roles: Role[]
}

export interface SessionUser {
  id: UUID
  displayName: string
  email: string
  emailVerified: boolean
  /** Roles granted by the backend — never trusted from self-selection. */
  roles: Role[]
  /** Role the user asked for at signup; pending backend authorisation. */
  requestedRole?: Role
  facilities: FacilityScope[]
  mfaEnrolled: boolean
  language?: string
}

/** POST /api/v1/auth/session */
export interface AuthSessionResponse {
  user: SessionUser
  expiresAt: ISODate
}

/* ---------------- Imaging / DICOM ---------------- */
export type Modality = 'CT' | 'MR' | 'CR' | 'DX' | 'US' | 'PT' | 'OT'

export interface DicomInstance {
  id: UUID
  sopInstanceUid: string
  byteSize: number
  sha256?: string
}

export interface DicomSeries {
  id: UUID
  seriesInstanceUid: string
  modality: Modality
  description: string
  instanceCount: number
  instances?: DicomInstance[]
}

export type StudyCompleteness = 'complete' | 'incomplete' | 'validating' | 'warnings'

export interface Study {
  id: UUID
  facilityId: UUID
  patientRef: string
  studyInstanceUid: string
  modalitySummary: Modality[]
  bodyPart?: string
  studyDate: ISODate
  description: string
  seriesCount: number
  instanceCount: number
  totalBytes: number
  status: StudyCompleteness
  validationWarnings: string[]
  series?: DicomSeries[]
}

/* ---------------- Transfer (state machine §5) ---------------- */
export const TRANSFER_STATES = [
  'CREATED',
  'MANIFEST',
  'QUEUED_OFFLINE',
  'TRANSFERRING',
  'PAUSED',
  'RESUMING',
  'VERIFYING',
  'RECEIVED',
  'ACKNOWLEDGED',
] as const
export type TransferHappyState = (typeof TRANSFER_STATES)[number]
export type TransferFailureState = 'RETRYABLE_ERROR' | 'INTEGRITY_FAILED' | 'CANCELLED'
export type TransferState = TransferHappyState | TransferFailureState

export type ReviewStatus = 'not_started' | 'in_review' | 'reviewed' | 'needs_more_info'

export interface TransferChunk {
  objectId: UUID
  index: number
  byteStart: number
  byteEnd: number
  expectedSha256: string
  accepted: boolean
}

export interface TransferManifest {
  transferId: UUID
  studyId: UUID
  chunkSize: number
  objects: { objectId: UUID; byteSize: number; sha256: string; chunkCount: number }[]
}

export interface Transfer {
  id: UUID
  studyId: UUID
  studyDescription: string
  sourceFacility: string
  destination: string
  recipientName: string
  status: TransferState
  totalBytes: number
  verifiedBytes: number
  transferredBytes: number
  throughputBps?: number
  missingChunks: number
  totalChunks: number
  retryCount: number
  expectedSha256?: string
  computedSha256?: string
  integrity: 'pending' | 'verified' | 'failed'
  receiptAcknowledgedAt?: ISODate
  receiptAcknowledgedBy?: string
  reviewStatus: ReviewStatus
  path: 'relay' | 'webrtc' | 'turn'
  createdAt: ISODate
  updatedAt: ISODate
}

/* ---------------- AI (§7, §8) ---------------- */
export type AITask = 'wound_segmentation' | 'cxr_classification' | 'image_quality' | 'modality_routing' | 'document_ocr' | 'grounded_summary'
export type AIJobStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'unsupported' | 'model_unavailable'

export interface AIFinding {
  label: string
  /** Only present where the model supports calibrated output. */
  confidence?: number
  probability?: number
  uncertainty?: string
}

export interface AIArtifact {
  kind: 'mask' | 'heatmap' | 'report' | 'overlay' | 'segmentation_mask_png' | 'gradcam_heatmap_png'
  url?: string
  mimeType?: string
  dataBase64?: string
}

export interface AIResult {
  jobId: UUID
  modelId: string
  modelVersion: string
  taskName: AITask
  inputRef: string
  preprocessingVersion: string
  timestamp: ISODate
  status: AIJobStatus
  findings: AIFinding[]
  outputArtifacts: AIArtifact[]
  qualityWarnings: string[]
  /** e.g. "AI-assisted research output - requires qualified professional review" */
  disclaimer: string
  measurements?: { visibleAreaCm2?: number; scaleReferenceDetected?: boolean; maskCoveragePercent?: number | null }
}

/* ---------------- WoundLens ---------------- */
export interface WoundEntry {
  id: UUID
  capturedAt: ISODate
  location: string
  imageUrl: string
  scaleReference: boolean
  quality: 'good' | 'retake_suggested' | 'unknown'
  analysis?: AIResult
  sharedWith?: string[]
}

/* ---------------- HealthBridge ---------------- */
export type RecordCategory = 'report' | 'prescription' | 'discharge_summary' | 'imaging' | 'image' | 'lab' | 'other'

export interface MedicalRecord {
  id: UUID
  title: string
  category: RecordCategory
  folder: string
  facility?: string
  recordDate: ISODate
  uploadedAt: ISODate
  mimeType: string
  byteSize: number
  sha256?: string
  ocrStatus: 'not_requested' | 'pending' | 'extracted' | 'failed'
  extractedFields?: { key: string; value: string; corrected?: boolean }[]
  tags: string[]
}

export interface ShareGrant {
  id: UUID
  recordIds: UUID[]
  recipient: string
  recipientRole: Role
  purpose: string
  createdAt: ISODate
  expiresAt: ISODate
  revokedAt?: ISODate
}

/* ---------------- SchemeBridge ---------------- */
export interface Scheme {
  id: string
  name: string
  level: 'central' | 'state'
  state?: string
  summary: string
  benefits: string[]
  potentialEligibility: string[]
  documents: string[]
  officialUrl: string
  sourceName: string
  lastVerified: ISODate | null
}

/* ---------------- CommunityCare ---------------- */
export interface FollowUp {
  id: UUID
  title: string
  dueAt: ISODate
  kind: 'appointment' | 'reminder' | 'referral' | 'medication'
  status: 'upcoming' | 'done' | 'missed'
  facility?: string
  notes?: string
}

export interface GrievanceDraft {
  id: UUID
  type: 'hospital' | 'hygiene'
  category: string
  description: string
  location?: string
  createdAt: ISODate
  officialReference?: string
  status: 'draft' | 'filed_externally' | 'acknowledged' | 'resolved'
}

/* ---------------- Audit & notifications ---------------- */
export interface AuditEvent {
  id: UUID
  actor: string
  action: string
  resourceType: string
  resourceId: string
  facility?: string
  eventTime: ISODate
  outcome: 'success' | 'denied' | 'failure'
  requestId?: string
}

export interface AppNotification {
  id: UUID
  title: string
  body: string
  kind: 'transfer' | 'ai' | 'record' | 'reminder' | 'security' | 'scheme'
  createdAt: ISODate
  read: boolean
}

export interface HealthGoal {
  id: UUID
  label: string
  target: number
  progress: number
  unit: string
}

export interface MedicationRecord {
  id: UUID
  name: string
  dosage: string
  schedule: string
  prescribedBy?: string
  nextReminder?: ISODate
}

/** Every payload produced from fixtures is wrapped so the UI can label it. */
export interface Sourced<T> {
  data: T
  source: 'api' | 'demo'
}
