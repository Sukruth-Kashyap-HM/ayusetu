/**
 * Typed, validated access to public build-time configuration.
 * Only non-secret values may ever be placed in VITE_* variables.
 */
import { z } from 'zod'

const schema = z.object({
  VITE_API_BASE_URL: z.string().url().optional().or(z.literal('')),
  VITE_DEMO_MODE: z.enum(['true', 'false']).optional(),
  VITE_FIREBASE_API_KEY: z.string().optional(),
  VITE_FIREBASE_AUTH_DOMAIN: z.string().optional(),
  VITE_FIREBASE_PROJECT_ID: z.string().optional(),
  VITE_FIREBASE_APP_ID: z.string().optional(),
  VITE_OHIF_VIEWER_URL: z.string().url().optional().or(z.literal('')),
  VITE_SIGNALING_URL: z.string().optional(),
})

const parsed = schema.safeParse(import.meta.env)
const raw = parsed.success ? parsed.data : {}

export const env = {
  apiBaseUrl: (raw.VITE_API_BASE_URL || '').replace(/\/$/, ''),
  /** Demo mode is opt-out: on by default while no API is configured. */
  demoMode: raw.VITE_DEMO_MODE ? raw.VITE_DEMO_MODE === 'true' : !raw.VITE_API_BASE_URL,
  firebase: {
    apiKey: raw.VITE_FIREBASE_API_KEY ?? '',
    authDomain: raw.VITE_FIREBASE_AUTH_DOMAIN ?? '',
    projectId: raw.VITE_FIREBASE_PROJECT_ID ?? '',
    appId: raw.VITE_FIREBASE_APP_ID ?? '',
  },
  ohifViewerUrl: raw.VITE_OHIF_VIEWER_URL ?? '',
  signalingUrl: raw.VITE_SIGNALING_URL ?? '',
} as const

export const isFirebaseConfigured = Boolean(env.firebase.apiKey && env.firebase.authDomain && env.firebase.projectId)
export const isApiConfigured = Boolean(env.apiBaseUrl)
