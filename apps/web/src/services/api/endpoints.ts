/**
 * Typed contracts for the FastAPI catalogue in dossier §13.
 * These call the real backend only. Demo fixtures live in src/mocks and
 * are selected explicitly by services/data-source.ts — never as a silent
 * fallback after a real request fails.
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
  ShareGrant,
  Study,
  Transfer,
  TransferManifest,
  UUID,
} from '@/types/domain'

type Sig = { signal?: AbortSignal }

export const api = {
  auth: {
    session: (o?: Sig) => apiRequest<AuthSessionResponse>('/api/v1/auth/session', { method: 'POST', ...o }),
  },
  facilities: {
    list: (o?: Sig) => apiRequest<FacilityScope[]>('/api/v1/facilities', o),
  },
  studies: {
    import: (form: FormData, o?: Sig) => apiRequest<Study>('/api/v1/studies/import', { method: 'POST', body: form, timeoutMs: 120_000, ...o }),
    get: (id: UUID, o?: Sig) => apiRequest<Study>(`/api/v1/studies/${encodeURIComponent(id)}`, o),
  },
  transfers: {
    create: (body: { studyId: UUID; destinationId: UUID; consent: true }, o?: Sig) =>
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
    resume: (id: UUID, o?: Sig) => apiRequest<{ missingChunks: { objectId: UUID; index: number }[] }>(`/api/v1/transfers/${encodeURIComponent(id)}/resume`, { method: 'POST', ...o }),
    verify: (id: UUID, o?: Sig) => apiRequest<{ integrity: 'verified' | 'failed'; computedSha256: string }>(`/api/v1/transfers/${encodeURIComponent(id)}/verify`, { method: 'POST', ...o }),
    acknowledge: (id: UUID, body: { note?: string }, o?: Sig) => apiRequest<Transfer>(`/api/v1/transfers/${encodeURIComponent(id)}/acknowledge`, { method: 'POST', body, ...o }),
  },
  ai: {
    createJob: (body: { task: AITask; inputRef: string; modelId?: string }, o?: Sig) => apiRequest<{ jobId: UUID }>('/api/v1/ai/jobs', { method: 'POST', body, ...o }),
    getJob: (id: UUID, o?: Sig) => apiRequest<AIResult>(`/api/v1/ai/jobs/${encodeURIComponent(id)}`, o),
  },
  wound: {
    analyse: (body: { photoRef: string; location?: string; scaleReference: boolean }, o?: Sig) =>
      apiRequest<AIResult>('/api/v1/wound/analyse', { method: 'POST', body, timeoutMs: 60_000, ...o }),
  },
  audit: {
    events: (params: { cursor?: string; limit?: number } = {}, o?: Sig) =>
      apiRequest<{ items: AuditEvent[]; nextCursor?: string }>(`/api/v1/audit/events?${new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]))}`, o),
  },
  records: {
    list: (o?: Sig) => apiRequest<MedicalRecord[]>('/api/v1/records', o),
  },
  shares: {
    create: (body: Omit<ShareGrant, 'id' | 'createdAt' | 'revokedAt'>, o?: Sig) => apiRequest<ShareGrant>('/api/v1/shares', { method: 'POST', body, ...o }),
  },
  schemes: {
    list: (params: { state?: string; q?: string } = {}, o?: Sig) =>
      apiRequest<Scheme[]>(`/api/v1/schemes?${new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][])}`, o),
  },
  followups: {
    create: (body: Omit<FollowUp, 'id' | 'status'>, o?: Sig) => apiRequest<FollowUp>('/api/v1/followups', { method: 'POST', body, ...o }),
  },
}
