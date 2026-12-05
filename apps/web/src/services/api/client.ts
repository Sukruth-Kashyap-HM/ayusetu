import { getApiBaseUrl } from '@/lib/env'

/** Normalised error shape for every API failure. */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly requestId?: string
  readonly retryable: boolean

  constructor(opts: { message: string; status: number; code: string; requestId?: string; retryable?: boolean }) {
    super(opts.message)
    this.name = 'ApiError'
    this.status = opts.status
    this.code = opts.code
    this.requestId = opts.requestId
    this.retryable = opts.retryable ?? (opts.status >= 500 || opts.status === 0 || opts.status === 429)
  }
}

export class ServiceNotConfiguredError extends ApiError {
  constructor(service: string) {
    super({ message: `${service} is not configured for this environment.`, status: 0, code: 'not_configured', retryable: false })
    this.name = 'ServiceNotConfiguredError'
  }
}

type TokenProvider = () => Promise<string | null>
let tokenProvider: TokenProvider = async () => null

/** Registered by the auth layer (Firebase ID token). Never stores tokens in localStorage. */
export function setTokenProvider(fn: TokenProvider): void {
  tokenProvider = fn
}

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown
  signal?: AbortSignal
  timeoutMs?: number
  idempotencyKey?: string
}

function requestId(): string {
  return crypto.randomUUID()
}

export async function apiRequest<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const apiBase = getApiBaseUrl()
  if (!apiBase) throw new ServiceNotConfiguredError('AYUSETHU API (VITE_API_BASE_URL)')

  const { body, timeoutMs = 20_000, idempotencyKey, signal, headers, ...rest } = opts
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(new DOMException('Request timed out', 'TimeoutError')), timeoutMs)
  const onAbort = () => controller.abort(signal?.reason)
  signal?.addEventListener('abort', onAbort, { once: true })

  const rid = requestId()
  const token = await tokenProvider()
  const isBinary = body instanceof Blob || body instanceof ArrayBuffer || body instanceof FormData

  try {
    const res = await fetch(`${apiBase}${path}`, {
      ...rest,
      signal: controller.signal,
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        ...(isBinary || body === undefined ? {} : { 'Content-Type': 'application/json' }),
        'X-Request-ID': rid,
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : isBinary ? (body as BodyInit) : JSON.stringify(body),
    })

    if (!res.ok) {
      let detail = res.statusText
      let code = `http_${res.status}`
      try {
        const j = (await res.json()) as { detail?: string; code?: string; message?: string }
        detail = j.detail ?? j.message ?? detail
        code = j.code ?? code
      } catch {
        /* non-JSON error body */
      }
      if (res.status === 401) {
        detail = 'Session expired or demo mode active — please Sign Out and Sign In again to run live AI models.'
      }
      throw new ApiError({ message: detail || 'Request failed', status: res.status, code, requestId: res.headers.get('X-Request-ID') ?? rid })
    }
    if (res.status === 204) return undefined as T
    return (await res.json()) as T
  } catch (err) {
    if (err instanceof ApiError) throw err
    if (err instanceof DOMException && (err.name === 'AbortError' || err.name === 'TimeoutError')) {
      throw new ApiError({ message: err.name === 'TimeoutError' ? 'The request timed out.' : 'The request was cancelled.', status: 0, code: err.name, requestId: rid })
    }
    throw new ApiError({ message: navigator.onLine ? 'Network error while contacting the server.' : 'You are offline.', status: 0, code: 'network', requestId: rid })
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
}

export async function apiDownloadBlob(path: string): Promise<{ blob: Blob; filename: string }> {
  const apiBase = getApiBaseUrl()
  if (!apiBase) throw new ServiceNotConfiguredError('AYUSETHU API (VITE_API_BASE_URL)')
  const token = await tokenProvider()
  const res = await fetch(`${apiBase}${path}`, {
    method: 'GET',
    credentials: 'include',
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  })
  if (!res.ok) {
    throw new ApiError({
      message: res.status === 401 ? 'Session expired — please Sign In again.' : `Download failed (${res.status})`,
      status: res.status,
      code: `http_${res.status}`,
    })
  }
  const cd = res.headers.get('Content-Disposition') ?? ''
  const match = cd.match(/filename="([^"]+)"/)
  const filename = match?.[1] ?? 'document.bin'
  return { blob: await res.blob(), filename }
}

export function describeError(err: unknown): string {
  if (err instanceof ApiError) return err.message
  if (err instanceof Error) return err.message
  return 'Something went wrong.'
}
