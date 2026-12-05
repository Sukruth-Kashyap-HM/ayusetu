import { useQuery } from '@tanstack/react-query'
import { api, type ActiveSessionItem, type HealthMeasurement, type HospitalItem, type PersistentHealthFact, type SpecialistItem } from './api/endpoints'
import { apiRequest } from './api/client'
import { fromSource } from './data-source'
import * as fx from '@/mocks/fixtures'
import type { AppNotification, AuditEvent, GrievanceDraft, WoundEntry } from '@/types/domain'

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
  measurements: ['measurements'] as const,
  healthFacts: ['health-facts'] as const,
  specialists: (q = '', specialisation = '', language = '') => ['specialists', q, specialisation, language] as const,
  favoriteSpecialists: ['specialists-favorites'] as const,
  hospitals: (q = '', state = '') => ['hospitals', q, state] as const,
  appointments: ['appointments'] as const,
  sessions: ['sessions'] as const,
}

export const useMeasurements = () =>
  useQuery({ queryKey: qk.measurements, queryFn: ({ signal }) => fromSource((s) => api.health.listMeasurements({ signal: s }), () => [] as HealthMeasurement[], signal) })

export const useHealthFacts = () =>
  useQuery({ queryKey: qk.healthFacts, queryFn: ({ signal }) => fromSource((s) => api.health.listFacts({ signal: s }), () => [] as PersistentHealthFact[], signal) })

export const useSpecialists = (params: { q?: string; specialisation?: string; language?: string } = {}) =>
  useQuery({
    queryKey: qk.specialists(params.q, params.specialisation, params.language),
    queryFn: ({ signal }) => fromSource((s) => api.specialists.list(params, { signal: s }), () => [] as SpecialistItem[], signal),
  })

export const useFavoriteSpecialists = () =>
  useQuery({ queryKey: qk.favoriteSpecialists, queryFn: ({ signal }) => fromSource((s) => api.specialists.favorites({ signal: s }), () => [] as string[], signal) })

export const useHospitals = (params: { q?: string; state?: string } = {}) =>
  useQuery({
    queryKey: qk.hospitals(params.q, params.state),
    queryFn: ({ signal }) => fromSource((s) => api.hospitals.list(params, { signal: s }), () => [] as HospitalItem[], signal),
  })

export const useSessions = () =>
  useQuery({ queryKey: qk.sessions, queryFn: ({ signal }) => fromSource((s) => api.auth.sessions({ signal: s }), () => [] as ActiveSessionItem[], signal) })

export const useAppointments = () =>
  useQuery({
    queryKey: qk.appointments,
    queryFn: ({ signal }) =>
      fromSource(
        (s) => apiRequest<{ id: string; title: string; scheduledFor: string; status: string; notes: string }[]>('/api/v1/appointments', { signal: s }),
        () => [],
        signal,
      ),
  })

export const useStudies = () =>
  useQuery({ queryKey: qk.studies, queryFn: ({ signal }) => fromSource((s) => api.studies.list({ signal: s }), () => fx.demoStudies, signal) })

export const useTransfers = () =>
  useQuery({ queryKey: qk.transfers, queryFn: ({ signal }) => fromSource((s) => api.transfers.list({ signal: s }), () => fx.demoTransfers, signal) })

export const useRecords = () => useQuery({ queryKey: qk.records, queryFn: ({ signal }) => fromSource((s) => api.records.list({ signal: s }), () => fx.demoRecords, signal) })

export const useShares = () =>
  useQuery({ queryKey: qk.shares, queryFn: ({ signal }) => fromSource((s) => api.shares.list({ signal: s }), () => fx.demoShares, signal) })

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
  useQuery({ queryKey: qk.followups, queryFn: ({ signal }) => fromSource((s) => api.followups.list({ signal: s }), () => fx.demoFollowUps, signal) })

export const useNotifications = () =>
  useQuery({ queryKey: qk.notifications, queryFn: ({ signal }) => fromSource((s) => apiRequest<AppNotification[]>('/api/v1/notifications', { signal: s }), () => fx.demoNotifications, signal) })

export const useAudit = () =>
  useQuery({
    queryKey: qk.audit,
    queryFn: ({ signal }) => fromSource(async (s) => (await api.audit.events({ limit: 50 }, { signal: s })).items as AuditEvent[], () => fx.demoAudit, signal),
  })

export const useGoals = () =>
  useQuery({ queryKey: qk.goals, queryFn: ({ signal }) => fromSource((s) => api.goals.list({ signal: s }), () => fx.demoGoals, signal) })

export const useMedications = () =>
  useQuery({ queryKey: qk.medications, queryFn: ({ signal }) => fromSource((s) => api.medications.list({ signal: s }), () => fx.demoMedications, signal) })

export const useWounds = () =>
  useQuery({ queryKey: qk.wounds, queryFn: ({ signal }) => fromSource(async () => [] as WoundEntry[], () => fx.demoWounds, signal) })

export const useGrievances = () =>
  useQuery({ queryKey: qk.grievances, queryFn: ({ signal }) => fromSource((s) => apiRequest<GrievanceDraft[]>('/api/v1/grievances', { signal: s }), () => fx.demoGrievances, signal) })
