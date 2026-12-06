/**
 * Typed FastAPI client contracts covering AYUSETHU §8 / §13 endpoints.
 */
import { apiDownloadBlob, apiRequest } from './client'
import type {
  AIResult,
  AITask,
  AuditEvent,
  AuthSessionResponse,
  FacilityScope,
  FollowUp,
  HealthGoal,
  MedicalRecord,
  MedicationRecord,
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

export interface GrievanceDraft {
  id: string
  grievanceType: string
  category: string
  description: string
  location: string
  officialReference: string
  status: string
  createdAt: string
}

export interface SpecialistItem {
  id: string
  displayName: string
  registrationNumber?: string
  specialisation: string
  languages: string
  consultationType: string
  verificationStatus: string
  source?: string
  officialUrl?: string
  isPublicDesk?: boolean
  lastVerifiedAt?: string
}

export interface HospitalItem {
  id: string
  name: string
  city: string
  state: string
  specialities: string[]
  officialUrl: string
  verifiedContactNote: string
  sourceName: string
  lastChecked: string
}

export interface ActiveSessionItem {
  id: string
  userAgent: string
  ipAddress: string
  createdAt: string
  expiresAt: string
  current: boolean
}

export interface NetworkInfoResponse {
  appEnv: string
  bindHost: string
  apiPort: number
  lanIps: string[]
  primaryLanIp?: string | null
  suggestedApiUrl: string
  suggestedWsUrl: string
  suggestedWebUrl: string
  lanCorsEnabled: boolean
  httpsRequiredForRemoteCamera: boolean
  cameraNote: string
}

export const api = {
  system: {
    health: (o?: Sig) => apiRequest<{ status: string; app: string; env: string; host: string; port: number }>('/health', o),
    ready: (o?: Sig) => apiRequest<Record<string, unknown>>('/ready', o),
    networkInfo: (o?: Sig) => apiRequest<NetworkInfoResponse>('/api/v1/system/network-info', o),
    translate: (body: { target_lang: 'hi' | 'kn'; texts: string[] }) =>
      apiRequest<{ targetLang: 'hi' | 'kn'; translations: Record<string, string> }>('/api/v1/system/translate', { method: 'POST', body }),
  },
  auth: {
    signup: (body: {
      full_name: string
      email: string
      password: string
      requested_role: string
      accept_terms: boolean
      accept_privacy: boolean
      ai_consent: boolean
      turnstile_token?: string
    }) => apiRequest<{ accessToken: string; expiresAt: string; user: SessionUser }>('/api/v1/auth/signup', { method: 'POST', body }),
    login: (body: { email: string; password: string; totp_code?: string; turnstile_token?: string }) =>
      apiRequest<{ accessToken: string; expiresAt: string; user: SessionUser }>('/api/v1/auth/login', { method: 'POST', body }),
    logout: () => apiRequest<{ revoked: boolean }>('/api/v1/auth/logout', { method: 'POST' }),
    session: (o?: Sig) => apiRequest<AuthSessionResponse>('/api/v1/auth/session', { method: 'POST', ...o }),
    updateProfile: (body: { display_name?: string; language?: string; phone_number?: string }) =>
      apiRequest<SessionUser>('/api/v1/auth/profile', { method: 'PATCH', body }),
    sessions: (o?: Sig) => apiRequest<ActiveSessionItem[]>('/api/v1/auth/sessions', o),
    revokeSession: (sid: string) => apiRequest<{ revoked: boolean }>(`/api/v1/auth/sessions/${encodeURIComponent(sid)}`, { method: 'DELETE' }),
    requestOtp: (body: { email: string; purpose: string; channel?: 'email' | 'sms' }) =>
      apiRequest<{ requested: boolean; smtpConfigured: boolean; smsConfigured?: boolean; delivered?: boolean; detail?: string; cooldownSeconds?: number }>(
        '/api/v1/auth/otp/request',
        { method: 'POST', body },
      ),
    verifyOtp: (body: { email: string; purpose: string; code: string }) =>
      apiRequest<{ verified: boolean; user: SessionUser }>('/api/v1/auth/otp/verify', { method: 'POST', body }),
    mfaEnroll: () =>
      apiRequest<{ provisioningUri: string; secretBase32: string; backupCodes: string[]; note: string }>('/api/v1/auth/mfa/totp/enroll', {
        method: 'POST',
      }),
    mfaVerify: (code: string) =>
      apiRequest<{ mfaEnrolled: boolean; user: SessionUser }>('/api/v1/auth/mfa/totp/verify', { method: 'POST', body: { code } }),
    mfaVerifyBackup: (code: string) =>
      apiRequest<{ verified: boolean; remainingBackupCodes: number }>('/api/v1/auth/mfa/backup-codes/verify', { method: 'POST', body: { code } }),
    mfaDisable: (password: string) =>
      apiRequest<{ mfaEnrolled: boolean; user: SessionUser }>('/api/v1/auth/mfa/totp', { method: 'DELETE', body: { password } }),
    clerkExchange: (body: { clerk_user_id: string; full_name?: string; email?: string; session_token?: string }) =>
      apiRequest<{ accessToken: string; expiresAt: string; user: SessionUser }>('/api/v1/auth/clerk-exchange', { method: 'POST', body }),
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
    updateConsent: (body: { scope: 'ai_processing' | 'voice' | 'terms' | 'privacy'; granted: boolean }) =>
      apiRequest<{ scope: string; granted: boolean }>('/api/v1/consents', { method: 'POST', body }),
  },
  facilities: {
    list: (o?: Sig) => apiRequest<FacilityScope[]>('/api/v1/facilities', o),
  },
  studies: {
    list: (o?: Sig) => apiRequest<Study[]>('/api/v1/studies', o),
    import: (form: FormData, o?: Sig) => apiRequest<Study>('/api/v1/studies/import', { method: 'POST', body: form, timeoutMs: 120_000, ...o }),
    get: (id: UUID, o?: Sig) => apiRequest<Study>(`/api/v1/studies/${encodeURIComponent(id)}`, o),
    previewDicom: (file: File, o?: Sig) => {
      const form = new FormData()
      form.append('file', file)
      return apiRequest<{
        filename: string
        pngBase64: string
        width: number
        height: number
        modality: string
        studyDescription: string
        seriesDescription: string
        bodyPart: string
        studyInstanceUid: string
        patientRef: string
      }>('/api/v1/studies/preview-dicom', { method: 'POST', body: form, timeoutMs: 60_000, ...o })
    },
  },
  cxr: {
    analyse: (file: File, studyRef?: string, o?: Sig) => {
      const form = new FormData()
      form.append('file', file)
      if (studyRef) form.append('study_ref', studyRef)
      return apiRequest<AIResult & { outputArtifacts?: { kind: string; mimeType: string; dataBase64: string }[] }>('/api/v1/cxr/analyse', {
        method: 'POST',
        body: form,
        timeoutMs: 60_000,
        ...o,
      })
    },
  },
  radiology: {
    analyse: (file: File, modality: 'cxr' | 'ct' | 'mri' | 'skin' | 'ultrasound', studyRef?: string, o?: Sig) => {
      const form = new FormData()
      form.append('file', file)
      form.append('modality', modality)
      if (studyRef) form.append('study_ref', studyRef)
      return apiRequest<
        AIResult & {
          modality?: string
          radiomicsConsensus?: {
            mlPrediction?: { modelId: string; label: string; probability: number }
            annPrediction?: { modelId: string; label: string; probability: number }
          } | null
        }
      >('/api/v1/radiology/analyse', {
        method: 'POST',
        body: form,
        timeoutMs: 60_000,
        ...o,
      })
    },
  },
  transfers: {
    iceConfig: (o?: Sig) =>
      apiRequest<{ iceServers: unknown[]; turnConfigured: boolean; canonicalRelayFallback: boolean; note: string }>('/api/v1/transfers/ice-config', o),
    list: (o?: Sig) => apiRequest<Transfer[]>('/api/v1/transfers', o),
    create: (
      body: {
        study_id?: UUID
        study_description: string
        source_facility?: string
        destination: string
        recipient_name: string
        total_bytes: number
        chunk_size?: number
        expected_sha256: string
        consent: true
        path?: 'relay' | 'webrtc_p2p' | 'turn_relay'
      },
      o?: Sig,
    ) => apiRequest<TransferManifest & Transfer>('/api/v1/transfers', { method: 'POST', body, idempotencyKey: crypto.randomUUID(), ...o }),
    get: (id: UUID, o?: Sig) => apiRequest<Transfer>(`/api/v1/transfers/${encodeURIComponent(id)}`, o),
    putChunk: (id: UUID, objectId: UUID, n: number, chunk: Blob, sha256: string, idempotencyKey: string, o?: Sig) =>
      apiRequest<{ accepted: boolean; duplicate: boolean; chunkIndex: number }>(
        `/api/v1/transfers/${encodeURIComponent(id)}/objects/${encodeURIComponent(objectId)}/chunks/${n}`,
        {
          method: 'PUT',
          body: chunk,
          idempotencyKey,
          headers: { 'X-Chunk-SHA256': sha256, 'Content-Type': 'application/octet-stream' },
          ...o,
        },
      ),
    resume: (id: UUID, o?: Sig) => apiRequest<{ missingChunks: number[]; acceptedCount: number; totalChunks: number }>(`/api/v1/transfers/${encodeURIComponent(id)}/resume`, { method: 'POST', ...o }),
    cancel: (id: UUID, reason?: string) => apiRequest<Transfer>(`/api/v1/transfers/${encodeURIComponent(id)}/cancel`, { method: 'POST', body: { reason } }),
    verify: (id: UUID, o?: Sig) => apiRequest<{ integrity: 'verified' | 'failed'; computedSha256: string }>(`/api/v1/transfers/${encodeURIComponent(id)}/verify`, { method: 'POST', ...o }),
    acknowledge: (id: UUID, body: { note?: string; review_status?: string }, o?: Sig) =>
      apiRequest<Transfer>(`/api/v1/transfers/${encodeURIComponent(id)}/acknowledge`, { method: 'POST', body, ...o }),
    createPair: (id: UUID, ttlSeconds = 300) =>
      apiRequest<{ token: string; transferId: string; expiresAt: string; status: string }>(`/api/v1/transfers/${encodeURIComponent(id)}/pair?ttl_seconds=${ttlSeconds}`, {
        method: 'POST',
      }),
    confirmPair: (token: string) =>
      apiRequest<{ confirmed: boolean; transferId: string; confirmedBy: string; transfer: Transfer | null }>(
        `/api/v1/transfers/pair/${encodeURIComponent(token)}/confirm`,
        { method: 'POST' },
      ),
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
    listModels: (o?: Sig) =>
      apiRequest<
        {
          modelId: string
          paradigm?: string
          version: string
          task: string
          status: string
          description: string
          metrics?: Record<string, unknown> | null
        }[]
      >('/api/v1/models', o),
    providersHealth: (o?: Sig) => apiRequest<Record<string, unknown>>('/api/v1/ai/providers/health', o),
    createJob: (body: { task: AITask; inputRef: string; modelId?: string }, o?: Sig) =>
      apiRequest<{ jobId: UUID }>('/api/v1/ai/jobs', { method: 'POST', body: { task: body.task, input_ref: body.inputRef, model_id: body.modelId }, ...o }),
    getJob: (id: UUID, o?: Sig) => apiRequest<AIResult>(`/api/v1/ai/jobs/${encodeURIComponent(id)}`, o),
    extractPrescription: (form: FormData, o?: Sig) =>
      apiRequest<{ status: string; provider: string; model?: string; extracted?: unknown; reason?: string; disclaimer: string }>(
        '/api/v1/ai/prescription-extract',
        { method: 'POST', body: form, timeoutMs: 45_000, ...o },
      ),
    generatePdf: (body: { title?: string; input_ref: string; model_id?: string; model_version?: string; task_name?: string; findings?: string[]; quality_warnings?: string[] }) =>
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
    chat: (body: { session_id?: string; message: string; document_ids: string[]; ai_consent_confirmed: boolean; prefer_provider?: 'groq' | 'gemini'; language?: 'en' | 'hi' | 'kn' }, o?: Sig) =>
      apiRequest<{
        sessionId: string
        reply: string
        sources: { id: string; title: string }[]
        suggestedFact?: { factType: string; label: string; value: string } | null
        ephemeral: boolean
        provider?: string
        model?: string
      }>('/api/v1/assistant/chat', { method: 'POST', body, ...o }),
    clear: (sessionId: string) => apiRequest<{ cleared: boolean }>(`/api/v1/assistant/chat/${encodeURIComponent(sessionId)}`, { method: 'DELETE' }),
  },
  audit: {
    events: (params: { cursor?: string; limit?: number } = {}, o?: Sig) =>
      apiRequest<{ items: AuditEvent[]; nextCursor?: string }>(`/api/v1/audit/events?${new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]))}`, o),
  },
  records: {
    list: (o?: Sig) => apiRequest<MedicalRecord[]>('/api/v1/records', o),
    upload: (form: FormData) => apiRequest<MedicalRecord>('/api/v1/records/upload', { method: 'POST', body: form, timeoutMs: 60_000 }),
    patch: (id: string, body: { title?: string; folder?: string; extracted_fields?: { key: string; value: string; corrected?: boolean }[] }) =>
      apiRequest<MedicalRecord>(`/api/v1/records/${encodeURIComponent(id)}`, { method: 'PATCH', body }),
    delete: (id: string) => apiRequest<{ deleted: boolean }>(`/api/v1/records/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    downloadBlob: (id: string) => apiDownloadBlob(`/api/v1/records/${encodeURIComponent(id)}/download`),
    emailTransfer: (id: string, body: { recipient_email: string; note?: string }) =>
      apiRequest<{ sent: boolean; reason: string; recipient: string; filename: string }>(`/api/v1/records/${encodeURIComponent(id)}/email-transfer`, { method: 'POST', body }),
  },
  shares: {
    list: (o?: Sig) => apiRequest<ShareGrant[]>('/api/v1/shares', o),
    create: (body: { document_id: string; recipient_email: string; recipient_role: string; purpose: string; expires_hours: number }, o?: Sig) =>
      apiRequest<ShareGrant>('/api/v1/shares', { method: 'POST', body, ...o }),
    revoke: (id: string) => apiRequest<{ revoked: boolean }>(`/api/v1/shares/${encodeURIComponent(id)}/revoke`, { method: 'POST' }),
  },
  specialists: {
    list: (params: { specialisation?: string; language?: string; q?: string } = {}, o?: Sig) =>
      apiRequest<SpecialistItem[]>(
        `/api/v1/specialists?${new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][])}`,
        o,
      ),
    onboard: (body: { registration_number: string; specialisation: string; languages: string; consultation_type: string }) =>
      apiRequest<{ id: string; verificationStatus: string }>('/api/v1/specialists/onboard', { method: 'POST', body }),
    favorites: (o?: Sig) => apiRequest<string[]>('/api/v1/specialists/favorites', o),
    favorite: (id: string) => apiRequest<{ favorited: boolean }>(`/api/v1/specialists/${encodeURIComponent(id)}/favorite`, { method: 'POST' }),
    unfavorite: (id: string) => apiRequest<{ favorited: boolean }>(`/api/v1/specialists/${encodeURIComponent(id)}/favorite`, { method: 'DELETE' }),
  },
  hospitals: {
    list: (params: { state?: string; city?: string; speciality?: string; q?: string } = {}, o?: Sig) =>
      apiRequest<HospitalItem[]>(
        `/api/v1/hospitals?${new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][])}`,
        o,
      ),
  },
  schemes: {
    list: (params: { state?: string; q?: string } = {}, o?: Sig) =>
      apiRequest<Scheme[]>(`/api/v1/schemes?${new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][])}`, o),
  },
  appointments: {
    create: (body: { specialist_id?: string; title: string; scheduled_for: string; notes?: string }) =>
      apiRequest<{ id: string; title: string; scheduledFor: string; status: string }>('/api/v1/appointments', { method: 'POST', body }),
    updateStatus: (id: string, status: string) =>
      apiRequest<{ id: string; status: string }>(`/api/v1/appointments/${encodeURIComponent(id)}`, { method: 'PATCH', body: { status } }),
  },
  followups: {
    list: (o?: Sig) => apiRequest<FollowUp[]>('/api/v1/followups', o),
    create: (body: { title: string; kind: string; facility?: string; due_at: string }, o?: Sig) => apiRequest<FollowUp>('/api/v1/followups', { method: 'POST', body, ...o }),
    updateStatus: (id: string, status: string) =>
      apiRequest<FollowUp>(`/api/v1/followups/${encodeURIComponent(id)}`, { method: 'PATCH', body: { status } }),
    remove: (id: string) => apiRequest<{ deleted: boolean }>(`/api/v1/followups/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  },
  goals: {
    list: (o?: Sig) => apiRequest<HealthGoal[]>('/api/v1/goals', o),
    create: (body: { label: string; progress: number; target: number; unit: string }) =>
      apiRequest<HealthGoal>('/api/v1/goals', { method: 'POST', body }),
    update: (id: string, progress: number) => apiRequest<HealthGoal>(`/api/v1/goals/${encodeURIComponent(id)}`, { method: 'PATCH', body: { progress } }),
    remove: (id: string) => apiRequest<{ deleted: boolean }>(`/api/v1/goals/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  },
  medications: {
    list: (o?: Sig) => apiRequest<MedicationRecord[]>('/api/v1/medications', o),
    create: (body: { name: string; schedule: string; prescribed_by?: string }) =>
      apiRequest<MedicationRecord>('/api/v1/medications', { method: 'POST', body }),
    remove: (id: string) => apiRequest<{ deleted: boolean }>(`/api/v1/medications/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  },
  notifications: {
    markRead: (id: string) => apiRequest<{ ok: boolean }>(`/api/v1/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' }),
    markAllRead: () => apiRequest<{ ok: boolean }>('/api/v1/notifications/read-all', { method: 'POST' }),
  },
  grievances: {
    list: (o?: Sig) => apiRequest<GrievanceDraft[]>('/api/v1/grievances', o),
    create: (body: { grievance_type: string; category: string; description: string; location?: string; official_reference?: string }) =>
      apiRequest<GrievanceDraft>('/api/v1/grievances', { method: 'POST', body }),
  },
  privacy: {
    exportData: () => apiRequest<Record<string, unknown>>('/api/v1/privacy/export'),
    deleteAccount: (body: { password: string; confirm_phrase: 'DELETE MY ACCOUNT' }) =>
      apiRequest<{ deleted: boolean; status: string }>('/api/v1/privacy/delete-account', { method: 'POST', body }),
  },
}
