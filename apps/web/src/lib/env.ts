/**
 * Typed, validated access to public build-time & runtime LAN-aware configuration.
 * Only non-secret values may ever be placed in VITE_* variables.
 */
import { z } from 'zod'

const API_OVERRIDE_KEY = 'ayusethu_api_override'

const schema = z.object({
  VITE_APP_ENV: z.string().optional(),
  VITE_API_BASE_URL: z.string().url().optional().or(z.literal('')),
  VITE_WS_BASE_URL: z.string().optional().or(z.literal('')),
  VITE_DEMO_MODE: z.enum(['true', 'false']).optional(),
  VITE_FIREBASE_API_KEY: z.string().optional(),
  VITE_FIREBASE_AUTH_DOMAIN: z.string().optional(),
  VITE_FIREBASE_PROJECT_ID: z.string().optional(),
  VITE_FIREBASE_APP_ID: z.string().optional(),
  VITE_CLERK_PUBLISHABLE_KEY: z.string().optional(),
  VITE_TURNSTILE_SITE_KEY: z.string().optional(),
  VITE_OHIF_VIEWER_URL: z.string().url().optional().or(z.literal('')),
  VITE_SIGNALING_URL: z.string().optional(),
})

const parsed = schema.safeParse(import.meta.env)
const raw = parsed.success ? parsed.data : {}

function isLoopbackOrPrivateLanHost(host: string): boolean {
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1') return true
  if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.)/.test(host)) return true
  return false
}

function resolveRuntimeApiBaseUrl(): string {
  try {
    const override = window.sessionStorage.getItem(API_OVERRIDE_KEY)?.trim()
    if (override) return override.replace(/\/$/, '')
  } catch {
    /* ignore storage unavailable */
  }
  const configured = (raw.VITE_API_BASE_URL || '').replace(/\/$/, '')
  if (!configured) return ''

  // In development on laptop or phone over Wi-Fi LAN, align local/RFC1918 API host with
  // the browser's active hostname so stale DHCP IPs or 127.0.0.1 never fail on remote devices.
  try {
    if (typeof window !== 'undefined' && window.location.hostname) {
      const u = new URL(configured)
      const browserHost = window.location.hostname
      if (isLoopbackOrPrivateLanHost(u.hostname) && isLoopbackOrPrivateLanHost(browserHost)) {
        u.hostname = browserHost
        if (window.location.protocol === 'https:' && u.protocol === 'http:') {
          u.protocol = 'https:'
        }
        return u.toString().replace(/\/$/, '')
      }
    }
  } catch {
    /* keep configured URL */
  }
  return configured
}

export function getApiBaseUrl(): string {
  return resolveRuntimeApiBaseUrl()
}

export function getWsBaseUrl(): string {
  const configuredWs = (raw.VITE_WS_BASE_URL || '').replace(/\/$/, '')
  const apiBase = getApiBaseUrl()
  if (configuredWs) {
    try {
      const u = new URL(configuredWs)
      if (typeof window !== 'undefined' && window.location.hostname) {
        const browserHost = window.location.hostname
        if (isLoopbackOrPrivateLanHost(u.hostname) && isLoopbackOrPrivateLanHost(browserHost)) {
          u.hostname = browserHost
          u.protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
        }
      }
      return u.toString().replace(/\/$/, '')
    } catch {
      /* fallback below */
    }
  }
  if (!apiBase) return ''
  return apiBase.replace(/^https:/, 'wss:').replace(/^http:/, 'ws:')
}

export function setApiBaseUrlOverride(url: string | null): void {
  try {
    if (!url || !url.trim()) {
      window.sessionStorage.removeItem(API_OVERRIDE_KEY)
    } else {
      window.sessionStorage.setItem(API_OVERRIDE_KEY, url.trim().replace(/\/$/, ''))
    }
  } catch {
    /* ignore */
  }
}

export const env = {
  appEnv: raw.VITE_APP_ENV ?? 'development',
  get apiBaseUrl(): string {
    return getApiBaseUrl()
  },
  get wsBaseUrl(): string {
    return getWsBaseUrl()
  },
  /** Demo mode is opt-out: on only when explicitly true or no API is configured. */
  demoMode: raw.VITE_DEMO_MODE ? raw.VITE_DEMO_MODE === 'true' : !raw.VITE_API_BASE_URL,
  firebase: {
    apiKey: raw.VITE_FIREBASE_API_KEY ?? '',
    authDomain: raw.VITE_FIREBASE_AUTH_DOMAIN ?? '',
    projectId: raw.VITE_FIREBASE_PROJECT_ID ?? '',
    appId: raw.VITE_FIREBASE_APP_ID ?? '',
  },
  clerkPublishableKey: raw.VITE_CLERK_PUBLISHABLE_KEY ?? '',
  turnstileSiteKey: raw.VITE_TURNSTILE_SITE_KEY ?? '',
  ohifViewerUrl: raw.VITE_OHIF_VIEWER_URL ?? '',
  signalingUrl: raw.VITE_SIGNALING_URL ?? '',
} as const

export const isClerkConfigured = Boolean(env.clerkPublishableKey)
export const isTurnstileConfigured = Boolean(env.turnstileSiteKey)
export const isFirebaseConfigured = Boolean(env.firebase.apiKey && env.firebase.authDomain && env.firebase.projectId)
export const isApiConfigured = Boolean(raw.VITE_API_BASE_URL)
