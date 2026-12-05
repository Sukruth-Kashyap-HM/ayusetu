/**
 * TanStack Query hooks. Each hook selects demo fixtures or the live API
 * explicitly via fromSource(). Endpoints marked PROPOSED are not in the
 * dossier's §13 catalogue yet and are listed in docs/API_INTEGRATION.md.
 */
import { useQuery } from '@tanstack/react-query'
import { api } from './api/endpoints'
import { apiRequest } from './api/client'
import { fromSource } from './data-source'
import * as fx from '@/mocks/fixtures'
import type { AppNotification, AuditEvent, FollowUp, GrievanceDraft, HealthGoal, MedicationRecord, ShareGrant, Study, Transfer, WoundEntry } from '@/types/domain'

export const qk = {
  studies: ['studies'] as const,
  transfers: ['transfers'] as const,
  transfer: (id: string) => ['transfers', id] as const,
  records: ['records'] as const,
  shares: ['shares'] as const,
  schemes: (state?: string) => ['schemes', state ?? 'all'] as const,
  followups: ['followups'] as const,
  notifications: ['notifications'] as const,
  audit: ['audit'] as const,
  goals: ['goals'] as const,
  medications: ['medications'] as const,
  wounds: ['wounds'] as const,
  grievances: ['grievances'] as const,
}

export const useStudies = () =>
  useQuery({ queryKey: qk.studies, queryFn: ({ signal }) => fromSource((s) => apiRequest<Study[]>('/api/v1/studies', { signal: s }) /* PROPOSED list */, () => fx.demoStudies, signal) })

export const useTransfers = () =>
  useQuery({ queryKey: qk.transfers, queryFn: ({ signal }) => fromSource((s) => apiRequest<Transfer[]>('/api/v1/transfers', { signal: s }) /* PROPOSED list */, () => fx.demoTransfers, signal) })

export const useRecords = () => useQuery({ queryKey: qk.records, queryFn: ({ signal }) => fromSource((s) => api.records.list({ signal: s }), () => fx.demoRecords, signal) })

export const useShares = () =>
  useQuery({ queryKey: qk.shares, queryFn: ({ signal }) => fromSource((s) => apiRequest<ShareGrant[]>('/api/v1/shares', { signal: s }) /* PROPOSED list */, () => fx.demoShares, signal) })

export const useSchemes = (state?: string) =>
  useQuery({
    queryKey: qk.schemes(state),
    queryFn: ({ signal }) =>
      fromSource(
        (s) => api.schemes.list({ state }, { signal: s }),
        () => fx.schemeCatalogue.filter((x) => !state || x.level === 'central' || x.state === state),
        signal,
      ),
  })

export const useFollowUps = () =>
  useQuery({ queryKey: qk.followups, queryFn: ({ signal }) => fromSource((s) => apiRequest<FollowUp[]>('/api/v1/followups', { signal: s }) /* PROPOSED list */, () => fx.demoFollowUps, signal) })

export const useNotifications = () =>
  useQuery({ queryKey: qk.notifications, queryFn: ({ signal }) => fromSource((s) => apiRequest<AppNotification[]>('/api/v1/notifications', { signal: s }) /* PROPOSED */, () => fx.demoNotifications, signal) })

export const useAudit = () =>
  useQuery({
    queryKey: qk.audit,
    queryFn: ({ signal }) => fromSource(async (s) => (await api.audit.events({ limit: 50 }, { signal: s })).items as AuditEvent[], () => fx.demoAudit, signal),
  })

export const useGoals = () =>
  useQuery({ queryKey: qk.goals, queryFn: ({ signal }) => fromSource((s) => apiRequest<HealthGoal[]>('/api/v1/goals', { signal: s }) /* PROPOSED */, () => fx.demoGoals, signal) })

export const useMedications = () =>
  useQuery({ queryKey: qk.medications, queryFn: ({ signal }) => fromSource((s) => apiRequest<MedicationRecord[]>('/api/v1/medications', { signal: s }) /* PROPOSED */, () => fx.demoMedications, signal) })

export const useWounds = () =>
  useQuery({ queryKey: qk.wounds, queryFn: ({ signal }) => fromSource((s) => apiRequest<WoundEntry[]>('/api/v1/wound/entries', { signal: s }) /* PROPOSED */, () => fx.demoWounds, signal) })

export const useGrievances = () =>
  useQuery({ queryKey: qk.grievances, queryFn: ({ signal }) => fromSource((s) => apiRequest<GrievanceDraft[]>('/api/v1/grievances', { signal: s }) /* PROPOSED */, () => fx.demoGrievances, signal) })
