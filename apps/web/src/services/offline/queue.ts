import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { useConnectivityStore } from '@/stores/connectivity'
import type { Transfer } from '@/types/domain'

export interface QueuedTransfer extends Transfer {
  /** Local chunk indices already confirmed or staged. */
  acceptedChunkIndices: number[]
  /** Demo/local file metadata references (never raw PHI in localStorage). */
  localObjectName?: string
  isDemoSimulation?: boolean
}

interface RadRelayOfflineDB extends DBSchema {
  transfers: {
    key: string
    value: QueuedTransfer
    indexes: { 'by-status': string }
  }
}

const DB_NAME = 'rad-relay-offline'
const DB_VERSION = 1

let dbPromise: Promise<IDBPDatabase<RadRelayOfflineDB>> | null = null

function getDb(): Promise<IDBPDatabase<RadRelayOfflineDB>> {
  if (!dbPromise) {
    dbPromise = openDB<RadRelayOfflineDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('transfers')) {
          const store = db.createObjectStore('transfers', { keyPath: 'id' })
          store.createIndex('by-status', 'status')
        }
      },
    })
  }
  return dbPromise
}

async function syncQueuedCount(): Promise<void> {
  try {
    const db = await getDb()
    const all = await db.getAll('transfers')
    const active = all.filter((t) => t.status !== 'ACKNOWLEDGED' && t.status !== 'CANCELLED')
    useConnectivityStore.getState().setQueued(active.length)
  } catch {
    /* IndexedDB unavailable (e.g. private mode or test env) */
  }
}

export async function listQueuedTransfers(): Promise<QueuedTransfer[]> {
  const db = await getDb()
  const list = await db.getAll('transfers')
  await syncQueuedCount()
  return list.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
}

export async function putQueuedTransfer(item: QueuedTransfer): Promise<void> {
  const db = await getDb()
  await db.put('transfers', item)
  await syncQueuedCount()
}

export async function updateQueuedTransfer(id: string, patch: Partial<QueuedTransfer>): Promise<QueuedTransfer | undefined> {
  const db = await getDb()
  const existing = await db.get('transfers', id)
  if (!existing) return undefined
  const updated: QueuedTransfer = { ...existing, ...patch, updatedAt: new Date().toISOString() }
  await db.put('transfers', updated)
  await syncQueuedCount()
  return updated
}

export async function removeQueuedTransfer(id: string): Promise<void> {
  const db = await getDb()
  await db.delete('transfers', id)
  await syncQueuedCount()
}

export async function clearOfflineQueue(): Promise<void> {
  const db = await getDb()
  await db.clear('transfers')
  await syncQueuedCount()
}
