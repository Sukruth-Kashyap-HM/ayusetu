/**
 * Typed FastAPI client contracts covering AYUSETHU §8 / §13 endpoints.
 */
import { apiRequest } from './client'
import type {
  AIResult,
  AITask,
  AuditEvent,
  AuthSessionResponse,
  FacilityScope,
  FollowUp,
  MedicalRecord,
  Scheme,
  SessionUser,
  ShareGrant,
  Study,
  Transfer,
  TransferManifest,
  UUID,
} from '@/types/domain'

type Sig = { signal?: AbortSignal }

export interface HealthMeasurement {
  id: string
  kind: 'blood_pressure' | 'glucose' | 'weight' | 'heart_rate' | 'spo2'
  valuePrimary: number
  valueSecondary?: number | null
  unit: string
  source: 'user_reported' | 'imported' | 'clinician_verified'
  notes: string
  recordedAt: string
}

export interface PersistentHealthFact {
  id: string
  factType: 'condition' | 'allergy' | 'medication' | 'measurement' | 'history'
  label: string
  value: string
  unit?: string | null
  source: string
  verificationStatus: string
  userConsented: boolean
  updatedAt: string
}

export interface SpecialistItem {
  id: string
  displayName: string
  specialisation: string
  languages: string
  consultationType: string
  verificationStatus: string
}

export const api = {
  auth: {
    signup: (body: {
      full_name: string
      email: string
      password: string
      requested_role: string
      accept_terms: boolean
      accept_privacy: boolean
      ai_consent: boolean
    }) => apiRequest<{ accessToken: string; expiresAt: string; user: SessionUser }>('/api/v1/auth/signup', { method: 'POST', body }),
    login: (body: { email: string; password: string }) =>
      apiRequest<{ accessToken: string; expiresAt: string; user: SessionUser }>('/api/v1/auth/login', { method: 'POST', body }),
    logout: () => apiRequest<{ revoked: boolean }>('/api/v1/auth/logout', { method: 'POST' }),
    session: (o?: Sig) => apiRequest<AuthSessionResponse>('/api/v1/auth/session', { method: 'POST', ...o }),
    requestOtp: (body: { email: string; purpose: string }) =>
      apiRequest<{ requested: boolean; smtpConfigured: boolean; delivered?: boolean; detail?: string }>('/api/v1/auth/otp/request', { method: 'POST', body }),
    verifyOtp: (body: { email: string; purpose: string; code: string }) =>
      apiRequest<{ verified: boolean; user: SessionUser }>('/api/v1/auth/otp/verify', { method: 'POST', body }),
  },
  health: {
    listMeasurements: (o?: Sig) => apiRequest<HealthMeasurement[]>('/api/v1/measurements', o),
    createMeasurement: (body: {
      kind: HealthMeasurement['kind']
      value_primary: number
      value_secondary?: number | null
      unit: string
      source: HealthMeasurement['source']
      notes?: string
    }) => apiRequest<HealthMeasurement>('/api/v1/measurements', { method: 'POST', body }),
    listFacts: (o?: Sig) => apiRequest<PersistentHealthFact[]>('/api/v1/health-facts', o),
    createFact: (body: { fact_type: string; label: string; value: string; unit?: string; user_consented: true }) =>
      apiRequest<PersistentHealthFact>('/api/v1/health-facts', { method: 'POST', body }),
    deleteFact: (id: string) => apiRequest<{ deleted: boolean }>(`/api/v1/health-facts/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  },
  facilities: {
    list: (o?: Sig) => apiRequest<FacilityScope[]>('/api/v1/facilities', o),
  },
  studies: {
    list: (o?: Sig) => apiRequest<Study[]>('/api/v1/studies', o),
    import: (form: FormData, o?: Sig) => apiRequest<Study>('/api/v1/studies/import', { method: 'POST', body: form, timeoutMs: 120_000, ...o }),
    get: (id: UUID, o?: Sig) => apiRequest<Study>(`/api/v1/studies/${encodeURIComponent(id)}`, o),
  },
  transfers: {
    list: (o?: Sig) => apiRequest<Transfer[]>('/api/v1/transfers', o),
    create: (body: { studyId?: UUID; study_description?: string; destination?: string; recipient_name?: string; total_bytes?: number; expected_sha256?: string; consent: true }, o?: Sig) =>
      apiRequest<TransferManifest>('/api/v1/transfers', { method: 'POST', body, idempotencyKey: crypto.randomUUID(), ...o }),
    get: (id: UUID, o?: Sig) => apiRequest<Transfer>(`/api/v1/transfers/${encodeURIComponent(id)}`, o),
    putChunk: (id: UUID, objectId: UUID, n: number, chunk: Blob, sha256: string, idempotencyKey: string, o?: Sig) =>
      apiRequest<{ accepted: boolean }>(`/api/v1/transfers/${encodeURIComponent(id)}/objects/${encodeURIComponent(objectId)}/chunks/${n}`, {
        method: 'PUT',
        body: chunk,
        idempotencyKey,
        headers: { 'X-Chunk-SHA256': sha256, 'Content-Type': 'application/octet-stream' },
        ...o,
      }),
    resume: (id: UUID, o?: Sig) => apiRequest<{ missingChunks: number[] }>(`/api/v1/transfers/${encodeURIComponent(id)}/resume`, { method: 'POST', ...o }),
    verify: (id: UUID, o?: Sig) => apiRequest<{ integrity: 'verified' | 'failed'; computedSha256: string }>(`/api/v1/transfers/${encodeURIComponent(id)}/verify`, { method: 'POST', ...o }),
    acknowledge: (id: UUID, body: { note?: string }, o?: Sig) => apiRequest<Transfer>(`/api/v1/transfers/${encodeURIComponent(id)}/acknowledge`, { method: 'POST', body, ...o }),
  },
  camera: {
    createPair: (target_module = 'woundlens') =>
      apiRequest<{ token: string; targetModule: string; expiresAt: string; status: string }>('/api/v1/camera/pair', { method: 'POST', body: { target_module } }),
    getPair: (token: string) =>
      apiRequest<{ token: string; targetModule: string; status: string; documentId?: string | null; expiresAt: string }>(`/api/v1/camera/pair/${encodeURIComponent(token)}`),
    uploadPair: (token: string, form: FormData) =>
      apiRequest<{ uploaded: boolean; documentId: string; sha256: string }>(`/api/v1/camera/pair/${encodeURIComponent(token)}/upload`, { method: 'POST', body: form }),
    revokePair: (token: string) => apiRequest<{ revoked: boolean }>(`/api/v1/camera/pair/${encodeURIComponent(token)}`, { method: 'DELETE' }),
  },
  ai: {
    createJob: (body: { task: AITask; inputRef: string; modelId?: string }, o?: Sig) =>
      apiRequest<{ jobId: UUID }>('/api/v1/ai/jobs', { method: 'POST', body: { task: body.task, input_ref: body.inputRef, model_id: body.modelId }, ...o }),
    getJob: (id: UUID, o?: Sig) => apiRequest<AIResult>(`/api/v1/ai/jobs/${encodeURIComponent(id)}`, o),
    generatePdf: (body: { title?: string; input_ref: string; findings?: string[]; quality_warnings?: string[] }) =>
      apiRequest<{ documentId: string; pdfBase64: string; byteSize: number }>('/api/v1/reports/pdf', { method: 'POST', body }),
  },
  wound: {
    analyse: (body: { photoRef: string; location?: string; scaleReference: boolean; file?: File }, o?: Sig) => {
      const form = new FormData()
      form.append('photo_ref', body.photoRef)
      form.append('location', body.location ?? '')
      form.append('scale_reference', String(body.scaleReference))
      if (body.file) form.append('file', body.file)
      return apiRequest<AIResult>('/api/v1/wound/analyse', { method: 'POST', body: form, timeoutMs: 60_000, ...o })
    },
  },
  assistant: {
    chat: (body: { session_id?: string; message: string; document_ids: string[]; ai_consent_confirmed: boolean }, o?: Sig) =>
      apiRequest<{ sessionId: string; reply: string; sources: { id: string; title: string }[]; suggestedFact?: { factType: string; label: string; value: string } | null; ephemeral: boolean }>(
        '/api/v1/assistant/chat',
        { method: 'POST', body, ...o },
      ),
    clear: (sessionId: string) => apiRequest<{ cleared: boolean }>(`/api/v1/assistant/chat/${encodeURIComponent(sessionId)}`, { method: 'DELETE' }),
  },
  audit: {
    events: (params: { cursor?: string; limit?: number } = {}, o?: Sig) =>
      apiRequest<{ items: AuditEvent[]; nextCursor?: string }>(`/api/v1/audit/events?${new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]))}`, o),
  },
  records: {
    list: (o?: Sig) => apiRequest<MedicalRecord[]>('/api/v1/records', o),
    upload: (form: FormData) => apiRequest<MedicalRecord>('/api/v1/records/upload', { method: 'POST', body: form }),
  },
  shares: {
    list: (o?: Sig) => apiRequest<ShareGrant[]>('/api/v1/shares', o),
    create: (body: { document_id: string; recipient_email: string; recipient_role: string; purpose: string; expires_hours: number }, o?: Sig) =>
      apiRequest<ShareGrant>('/api/v1/shares', { method: 'POST', body, ...o }),
    revoke: (id: string) => apiRequest<{ revoked: boolean }>(`/api/v1/shares/${encodeURIComponent(id)}/revoke`, { method: 'POST' }),
  },
  specialists: {
    list: (o?: Sig) => apiRequest<SpecialistItem[]>('/api/v1/specialists', o),
    onboard: (body: { registration_number: string; specialisation: string; languages: string; consultation_type: string }) =>
      apiRequest<{ id: string; verificationStatus: string }>('/api/v1/specialists/onboard', { method: 'POST', body }),
  },
  schemes: {
    list: (params: { state?: string; q?: string } = {}, o?: Sig) =>
      apiRequest<Scheme[]>(`/api/v1/schemes?${new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][])}`, o),
  },
  followups: {
    list: (o?: Sig) => apiRequest<FollowUp[]>('/api/v1/followups', o),
    create: (body: { title: string; kind: string; facility?: string; due_at: string }, o?: Sig) => apiRequest<FollowUp>('/api/v1/followups', { method: 'POST', body, ...o }),
  },
  privacy: {
    exportData: () => apiRequest<Record<string, unknown>>('/api/v1/privacy/export'),
    deleteAccount: (body: { password: string; confirm_phrase: 'DELETE MY ACCOUNT' }) =>
      apiRequest<{ deleted: boolean; status: string }>('/api/v1/privacy/delete-account', { method: 'POST', body }),
  },
}
