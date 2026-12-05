import { env } from '@/lib/env'
import { useSessionStore } from '@/stores/session'
import type { Sourced } from '@/types/domain'

/** True when the UI should read labelled fixtures instead of the API. */
export function isDemoData(): boolean {
  return env.demoMode || useSessionStore.getState().isDemo
}

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => {
      clearTimeout(t)
      reject(new DOMException('Aborted', 'AbortError'))
    })
  })
}

/**
 * Explicit source selection. In demo mode, return fixtures tagged 'demo'.
 * Otherwise call the real API and propagate its errors — there is no
 * silent fallback to fixtures when the service fails.
 */
export async function fromSource<T>(live: (signal?: AbortSignal) => Promise<T>, demo: () => T, signal?: AbortSignal): Promise<Sourced<T>> {
  if (isDemoData()) {
    await delay(40, signal)
    return { data: structuredClone(demo()), source: 'demo' }
  }
  return { data: await live(signal), source: 'api' }
}
